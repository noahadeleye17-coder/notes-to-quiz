const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// The model lives in this one constant. gemini-flash-lite-latest always points
// at Google's newest fast, low-cost Flash Lite model (free of charge on the free tier).
const MODEL = 'gemini-flash-lite-latest';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const PORT = Number(process.env.PORT) || 3000;
const MAX_NOTES = 8000;
const MAX_BODY_BYTES = 64 * 1024; // notes (8000 chars) plus room for the JSON wrapper
const PAGE = path.join(__dirname, 'public', 'index.html');

// The shape we ask Gemini for. Structured output makes the model stick to it,
// so the server never has to guess what the reply looks like.
const QUIZ_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'A short plain-English summary of the notes, 2 to 4 sentences.',
    },
    questions: {
      type: 'array',
      description: 'Exactly 5 multiple-choice questions about the notes.',
      minItems: 5,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'The question text.' },
          options: {
            type: 'array',
            description: 'Exactly 4 answer choices.',
            minItems: 4,
            maxItems: 4,
            items: { type: 'string' },
          },
          correctIndex: {
            type: 'integer',
            description: 'Position of the correct option in options, from 0 to 3.',
            minimum: 0,
            maximum: 3,
          },
          explanation: {
            type: 'string',
            description: 'One sentence explaining why the correct answer is right.',
          },
        },
        required: ['question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['summary', 'questions'],
};

function buildPrompt(notes) {
  return [
    'You are helping a student study from their lecture notes.',
    'Read the notes below, then write a short summary and 5 multiple-choice questions.',
    'Rules:',
    '- The summary is 2 to 4 sentences in plain English.',
    '- Each question has exactly 4 options and only one correct answer.',
    '- correctIndex is the position (0 to 3) of the correct option.',
    '- Each explanation is one sentence on why the correct answer is right.',
    '- Every question must be answerable from the notes alone.',
    '',
    'Lecture notes:',
    notes,
  ].join('\n');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Sends the notes to Gemini. On a 429 (rate limit) or 503 (model busy), wait two
// seconds and try once more before giving up.
async function askGemini(notes) {
  const request = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // The key stays on the server. Anything sent to the browser can be read
      // by anyone using the page, so it must never leave this machine.
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: buildPrompt(notes) }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: QUIZ_SCHEMA,
        // Low thinking keeps the demo quick; the task does not need deep reasoning.
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    }),
    signal: AbortSignal.timeout(90000),
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await fetch(API_URL, request);
    if ((response.status === 429 || response.status === 503) && attempt === 1) {
      await response.text(); // drain the body so the connection can be reused
      await sleep(2000);
      continue;
    }
    return response;
  }
}

// Checks that the model's JSON really has the shape the page expects.
function readQuiz(text) {
  if (typeof text !== 'string' || !text.trim()) return null;

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }

  if (!data || typeof data.summary !== 'string' || !data.summary.trim()) return null;
  if (!Array.isArray(data.questions)) return null;
  if (data.questions.length !== 5) return null;

  for (const q of data.questions) {
    if (!q || typeof q.question !== 'string' || !q.question.trim()) return null;
    if (!Array.isArray(q.options) || q.options.length !== 4) return null;
    if (!q.options.every((option) => typeof option === 'string' && option.trim() !== '')) return null;
    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return null;
    if (typeof q.explanation !== 'string') return null;
  }

  return { summary: data.summary, questions: data.questions };
}

// Turns the Gemini HTTP response into either a quiz or a friendly error.
async function generateQuiz(notes) {
  const response = await askGemini(notes);

  if (!response.ok) {
    const raw = await response.text();
    console.error(`Gemini replied ${response.status}: ${raw.slice(0, 400)}`);

    if (response.status === 429) {
      return {
        status: 429,
        error: 'The AI service is getting too many requests right now. Wait a few seconds and try again.',
      };
    }
    if ([400, 401, 403].includes(response.status)) {
      return {
        status: 502,
        error: 'The AI service rejected the request. Check that GEMINI_API_KEY in .env is a valid Gemini API key.',
      };
    }
    return { status: 502, error: 'The AI service had a problem. Please try again in a moment.' };
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    return { status: 502, error: 'The AI service sent an unreadable reply. Please try again.' };
  }

  // Skip thought parts. They are off by default, but if one shows up it would
  // sit in front of the JSON and break the parse.
  const rawParts = payload?.candidates?.[0]?.content?.parts;
  const parts = Array.isArray(rawParts) ? rawParts : [];
  const text = parts
    .filter((part) => !part.thought)
    .map((part) => part.text || '')
    .join('');
  const quiz = readQuiz(text);
  if (!quiz) {
    console.error('Could not use Gemini reply:', JSON.stringify(payload).slice(0, 500));
    return { status: 502, error: 'The AI sent back an answer we could not read. Please try again.' };
  }
  return { status: 200, quiz };
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

// Reads the request body but stops storing once it passes the limit, so a huge
// upload cannot make the server hold it all in memory.
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooBig = false;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        tooBig = true;
        return; // let the rest of the upload drain, but do not keep it
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) reject(new Error('Body is too large'));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

async function handleQuiz(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Use POST for this endpoint.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return sendJson(res, 500, {
      error: 'The server has no GEMINI_API_KEY. Add it to .env and restart the server.',
    });
  }

  let raw;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch (err) {
    if (err.message !== 'Body is too large') return; // the client went away mid-upload
    return sendJson(res, 413, { error: 'That request is too big. Keep your notes under 8000 characters.' });
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: 'The request body must be JSON like {"notes": "..."}.' });
  }

  const notes = typeof body?.notes === 'string' ? body.notes : '';
  if (notes.trim() === '') {
    return sendJson(res, 400, { error: 'Please paste some notes first.' });
  }
  if (notes.length > MAX_NOTES) {
    return sendJson(res, 400, {
      error: `These notes are ${notes.length} characters long. The limit is ${MAX_NOTES}.`,
    });
  }

  let result;
  try {
    result = await generateQuiz(notes.trim());
  } catch (err) {
    console.error('Could not reach Gemini:', err.message);
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut
        ? 'The AI service took too long to answer. Please try again.'
        : 'Could not reach the AI service. Check the server internet connection and try again.',
    });
  }

  if (result.error) return sendJson(res, result.status, { error: result.error });
  return sendJson(res, 200, result.quiz);
}

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/quiz') {
    await handleQuiz(req, res);
    return;
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    fs.readFile(PAGE, (err, html) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Could not load public/index.html');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(html);
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    console.error('Unexpected server error:', err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Something went wrong on the server. Please try again.' });
    else res.end();
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the other program or start with a different PORT.`);
  } else {
    console.error('Server error:', err.message);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`notes-to-quiz is running at http://localhost:${PORT}`);
  console.log(`Model: ${MODEL}`);
  if (!process.env.GEMINI_API_KEY) {
    console.log('Heads up: GEMINI_API_KEY is not set. Add it to .env and restart.');
  }
});
