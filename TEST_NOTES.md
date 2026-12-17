# Test notes

Checked on December 16, 2026, and updated on December 17, 2026. Local machine: Windows, Node v24.22.1.
Nothing here was filled in from memory; the docs pages are linked next to each claim.

## 1. Model and free-tier limits

**Model used:** `gemini-flash-lite-latest` (the `MODEL` constant at the top of `server.js`).

**Why this model:** The app was first built on `gemini-4-hydrogen` (Google's default general-purpose model at the time), but on December 17, 2026 that model was overloaded: from this machine, `generateContent` calls to it returned 503 "This model is currently experiencing high demand" or hung past a 90 second timeout. `gemini-3.5-flash` and `gemini-flash-latest` also returned 503 at the same time, while `gemini-flash-lite-latest` answered in about 1.5 seconds with the same key. That made `gemini-flash-lite-latest` the reliable choice for a live workshop demo.

**Free tier:** The pricing page (https://ai.google.dev/gemini-api/docs/pricing) lists Free Tier pricing per model; the Flash Lite models are the low-cost tier, and the quota actually seen from this key came from AI Studio (see the blanks below). Check the pricing page for the current free-tier terms of whichever model the `MODEL` constant points at.

**Free-tier rate limits (requests per minute and per day):** Google's rate-limits page (https://ai.google.dev/gemini-api/docs/rate-limits) no longer prints a fixed RPM/RPD table for standard text models. The page only has per-model tables for speech, image, video, music and decisions models. For text models it says:

- "Rate limits depend on a variety of factors (such as your usage tier) and can be viewed in Google AI Studio. As your tier and account status change over time, your rate limits will automatically update."
- "Rate limits are applied per project, not per API key. Requests per day (RPD) quotas reset at midnight Pacific time."
- "Each model variation has an associated rate limit (requests per minute, RPM). For details on those rate limits, see the AI Studio Rate Limit page." (https://aistudio.google.com/rate-limit)

So the numbers for this project come from AI Studio, not from a published constant:

- Requests per minute (RPM), free tier, from https://aistudio.google.com/rate-limit: ____________________ (blank: not visible without signing in with the key's Google account)
- Requests per day (RPD), free tier, same page: ____________________ (blank for the same reason)
- Source page for the two blanks: https://ai.google.dev/gemini-api/docs/rate-limits and https://aistudio.google.com/rate-limit

## 2. Average response time over 5 normal requests

Measured on December 17, 2026 with `node test-burst.js --timing` against the local server (`gemini-flash-lite-latest`, real key):

- Request 1: 5.33s
- Request 2: 2.27s
- Request 3: 1.81s
- Request 4: 1.97s
- Request 5: 5.56s
- Average: 3.39s (measured on December 17, 2026)

## 3. Burst test

Script: `test-burst.js` with no arguments. It fires 15 requests at the same moment at `http://localhost:3000/api/quiz` (override with `BASE_URL`), waits for all of them, then prints:

- how many succeeded,
- how many came back HTTP 429 (rate limited),
- how many failed some other way,
- the fastest and slowest reply time,
- one example error response body.

**Before you run it:** it sends 15 real requests to Gemini, so it spends 15 requests of your daily quota, on top of the 5 from the timing run. Run it after the timing test, not before, and do not run it in a loop.

What the script is looking at: each request that gets a 429 from Google is retried once by the server after a 2 second pause (the server also retries once on 503, "model busy"), so a burst of 15 can take a few seconds longer than the first wave of answers. If the retry also gets a 429, the server returns HTTP 429 to the page with this body:

```json
{"error":"The AI service is getting too many requests right now. Wait a few seconds and try again."}
```

**Results with a real key** (run on December 17, 2026): all 15 requests finished in 6.15s.

- Succeeded: 1
- Rate limited (HTTP 429): 14
- Other errors: 0
- Fastest reply: 2.40s, slowest reply: 6.09s
- Example error response: `{"error":"The AI service is getting too many requests right now. Wait a few seconds and try again."}`
- Run date: December 17, 2026

**Local dry run (no real key, no quota used):** I ran the script against the local server with a dummy key in the environment to check the plumbing. All 15 requests reached the server and came back in 1.22s total; 15 failed with HTTP 502 because Google rejected the dummy key. Example body:

```json
{"error":"The AI service rejected the request. Check that GEMINI_API_KEY in .env is a valid Gemini API key."}
```

That confirms the script and the error path work, but it says nothing about real rate limiting. I also ran the server against a temporary mock of the Gemini endpoint to check the retry logic: a 429 followed by a 200 came back to the page as HTTP 200 after about 2.9 seconds, and two 429s in a row came back as HTTP 429 with the message above.

## 4. Does the key work from this network?

- **Key valid from this network:** yes. On December 17, 2026, the real key in `.env` returned HTTP 200 for `GET /v1beta/models/gemini-4-hydrogen`, and all 5 timing requests and the burst test reached Gemini successfully (request 1 of the timing run succeeded in 5.33s).
- **Network reaches Google from this machine:** yes. On December 16, 2026, an unauthenticated request from here to `https://generativelanguage.googleapis.com/v1beta/models` got an HTTP 403 straight from Google, and a POST with a dummy key got Google's JSON error "API key not valid. Please pass a valid API key." So DNS, TLS and outbound HTTPS to the Gemini API work on this network. If the same request fails on another network (campus Wi-Fi, for example), a proxy or firewall is blocking `generativelanguage.googleapis.com`.

## Time to get a key (fresh account)

Time to get a key (fresh account): ____________ (not measured: the key already existed in `.env` when these tests were run)
