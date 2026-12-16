// Test helper for notes-to-quiz. It talks to your local server, which means it
// spends your Gemini quota. Keep that in mind before running it.
//
//   node test-burst.js            fire 15 requests at the same time
//   node test-burst.js --timing   send 5 requests one at a time and get the average
//
// The server must be running first: node --env-file=.env server.js
// To point at a different address, set BASE_URL (default http://localhost:3000).

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

const SAMPLE_NOTES = `
Photosynthesis is the process green plants use to turn light energy into chemical energy.
It happens mostly in the leaves, inside tiny structures called chloroplasts.
Chlorophyll, the green pigment in chloroplasts, absorbs light, mainly red and blue light.
The process has two stages. The light-dependent reactions happen in the thylakoid membranes:
water is split, oxygen is released, and energy is stored in ATP and NADPH.
The Calvin cycle happens in the stroma and does not need light directly.
There, carbon dioxide is fixed into sugar using the energy from ATP and NADPH.
The overall equation is 6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2.
`;

function ask(notes) {
  const started = Date.now();
  return fetch(`${BASE_URL}/api/quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes }),
  })
    .then(async (res) => {
      const text = await res.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      return { status: res.status, ok: res.ok, body, ms: Date.now() - started };
    })
    .catch((err) => ({ status: 0, ok: false, body: { error: err.message }, ms: Date.now() - started }));
}

function seconds(ms) {
  return (ms / 1000).toFixed(2) + 's';
}

async function runBurst() {
  const total = 15;
  console.log(`Sending ${total} requests to ${BASE_URL}/api/quiz at the same time...`);
  const started = Date.now();
  const results = await Promise.all(Array.from({ length: total }, () => ask(SAMPLE_NOTES)));
  const elapsed = Date.now() - started;

  const ok = results.filter((r) => r.ok);
  const limited = results.filter((r) => r.status === 429);
  const other = results.filter((r) => !r.ok && r.status !== 429);
  const times = results.map((r) => r.ms);

  console.log(`\nAll ${total} requests finished in ${seconds(elapsed)}.`);
  console.log(`Succeeded:     ${ok.length}`);
  console.log(`Rate limited:  ${limited.length} (HTTP 429)`);
  console.log(`Other errors:  ${other.length}`);
  console.log(`Fastest reply: ${seconds(Math.min(...times))}, slowest reply: ${seconds(Math.max(...times))}`);

  const example = limited[0] || other[0];
  if (example) {
    console.log(`\nExample error response (HTTP ${example.status}):`);
    console.log(typeof example.body === 'string' ? example.body : JSON.stringify(example.body));
  } else {
    console.log('\nNo errors came back. Every request succeeded, so no rate limit was hit this time.');
  }
}

async function runTiming() {
  const total = 5;
  console.log(`Sending ${total} requests one at a time to ${BASE_URL}/api/quiz...\n`);
  const times = [];
  let failures = 0;

  for (let i = 1; i <= total; i++) {
    const result = await ask(SAMPLE_NOTES);
    if (result.ok) {
      times.push(result.ms);
      console.log(`Request ${i}: ${seconds(result.ms)}`);
    } else {
      failures++;
      const message = typeof result.body === 'string' ? result.body : JSON.stringify(result.body);
      console.log(`Request ${i}: failed with HTTP ${result.status} - ${message}`);
    }
  }

  console.log('');
  if (times.length > 0) {
    const average = times.reduce((sum, ms) => sum + ms, 0) / times.length;
    console.log(`Average over ${times.length} successful request(s): ${seconds(average)}`);
  } else {
    console.log('No request succeeded, so there is no average to report.');
  }
  if (failures > 0) console.log(`Failed requests: ${failures} of ${total}`);
}

const mode = process.argv.includes('--timing') ? 'timing' : 'burst';
if (mode === 'timing') runTiming();
else runBurst();
