# notes-to-quiz

Paste lecture notes, get a short summary and 5 multiple-choice questions. Click an answer to see if it was right and why. Built as a small demo for a GDGoC workshop.

No npm packages. It runs on Node's built-in `http` module and built-in `fetch`, and the page is one plain HTML file.

## What you need

- Node 20.6 or newer. The code itself only needs Node 18 features, but the `--env-file` flag in the run command arrived in Node 20.6.
- A Gemini API key from Google AI Studio: https://aistudio.google.com/apikey (the free tier is enough).

## Run it

1. Copy the example env file:

   ```powershell
   Copy-Item .env.example .env
   ```

   On macOS or Linux use `cp .env.example .env`.

2. Open `.env` and paste your key right after the equals sign:

   ```
   GEMINI_API_KEY=your-key-here
   ```

3. Start the server:

   ```powershell
   node --env-file=.env server.js
   ```

4. Open http://localhost:3000 in your browser.

There is no install step. `.env` is ignored by git, so your key stays on your machine.

## How it works

1. The page sends `{ "notes": "..." }` to `POST /api/quiz`.
2. The server checks the notes (not empty, 8000 characters at most) and calls the Gemini API with structured output, so the reply always comes back as JSON in the shape the page expects.
3. The server checks that JSON once more and sends `{ summary, questions }` to the page.
4. Each question is `{ question, options, correctIndex, explanation }` with 4 options.

The model name is in one constant at the top of `server.js` (`MODEL`). It is set to `gemini-flash-lite-latest`, the alias for Google's newest fast Flash Lite model. See `TEST_NOTES.md` for why it was picked and the test results.

If Gemini answers with 429 (rate limit) or 503 (model busy), the server waits 2 seconds and tries once more. If that also fails, the page shows a friendly message asking you to wait a bit or try again in a moment.

The API key is only read on the server and sent to Google in a request header. It is never put in the page, the JSON responses or the logs.

## Files

- `server.js` - the whole server: static page, validation, Gemini call, error handling.
- `public/index.html` - the page: HTML, CSS and JS in one file.
- `.env.example` - template for your `.env`.
- `test-burst.js` - sends 15 requests at once to see what rate limiting looks like, or 5 requests one by one to time them. It uses your quota, so read `TEST_NOTES.md` before running it.
- `TEST_NOTES.md` - model choice, free-tier limits, timing and burst test notes.

## If something goes wrong

- **"The server has no GEMINI_API_KEY"** - `.env` is missing, or you started the server without `--env-file=.env`.
- **"The AI service rejected the request"** - the key in `.env` is wrong or was copied with extra spaces. Check the server terminal for the status code from Google.
- **"The AI service is getting too many requests"** - you hit the free-tier rate limit. Wait a minute and try again.
- **"Could not reach the AI service"** - the machine running the server has no internet access, or a firewall blocks `generativelanguage.googleapis.com`.
- **"Port 3000 is already in use"** - another program has the port. Stop it, or pick another port: in PowerShell run `$env:PORT=3001; node --env-file=.env server.js`, then open http://localhost:3001. On macOS or Linux use `PORT=3001 node --env-file=.env server.js`.
