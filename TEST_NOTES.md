# Test notes

Checked on December 16, 2026. Local machine: Windows, Node v24.22.1.
Nothing here was filled in from memory; the docs pages are linked next to each claim.

## 1. Model and free-tier limits

**Model used:** `gemini-4-hydrogen` (the `MODEL` constant at the top of `server.js`).

**Why this model:** Google's "Latest Gemini models" page (https://ai.google.dev/gemini-api/docs/latest-model) lists it as the "Default general-purpose" model for text, code and reasoning, and opens with: "Start with `gemini-4-hydrogen` for fast, dependable coding, agentic workflows, and multimodal knowledge work." The same page says the general-purpose models support structured outputs. Its model page (https://ai.google.dev/gemini-api/docs/models/gemini-4-hydrogen) lists structured outputs as supported.

**Free tier:** The pricing page (https://ai.google.dev/gemini-api/docs/pricing) and the model page's Pricing section (https://ai.google.dev/gemini-api/docs/models/gemini-4-hydrogen#pricing) show, for the Free Tier: input "Free of charge", output (including thinking tokens) "Free of charge", context caching "Free of charge", Grounding with Google Search "Not available", "Used to improve our products: Yes". So the standard text requests this app makes are free on the free tier.

**Free-tier rate limits (requests per minute and per day):** Google's rate-limits page (https://ai.google.dev/gemini-api/docs/rate-limits) no longer prints a fixed RPM/RPD table for standard text models like `gemini-4-hydrogen`. The page only has per-model tables for speech, image, video, music and decisions models. For text models it says:

- "Rate limits depend on a variety of factors (such as your usage tier) and can be viewed in Google AI Studio. As your tier and account status change over time, your rate limits will automatically update."
- "Rate limits are applied per project, not per API key. Requests per day (RPD) quotas reset at midnight Pacific time."
- "Each model variation has an associated rate limit (requests per minute, RPM). For details on those rate limits, see the AI Studio Rate Limit page." (https://aistudio.google.com/rate-limit)

So the numbers for this project come from AI Studio, not from a published constant:

- Requests per minute (RPM), free tier, from https://aistudio.google.com/rate-limit: ____________________ (blank: not visible without signing in with the key's Google account)
- Requests per day (RPD), free tier, same page: ____________________ (blank for the same reason)
- Source page for the two blanks: https://ai.google.dev/gemini-api/docs/rate-limits and https://aistudio.google.com/rate-limit

## 2. Average response time over 5 normal requests

Not measured yet. There is no key in this folder, and I did not create one.

To fill this in:

1. Start the server: `node --env-file=.env server.js`
2. In a second terminal: `node test-burst.js --timing`

That sends 5 requests one at a time and prints each time and the average. Record it here:

- Average: ____________ (measured on ____________)

## 3. Burst test

Script: `test-burst.js` with no arguments. It fires 15 requests at the same moment at `http://localhost:3000/api/quiz` (override with `BASE_URL`), waits for all of them, then prints:

- how many succeeded,
- how many came back HTTP 429 (rate limited),
- how many failed some other way,
- the fastest and slowest reply time,
- one example error response body.

**Before you run it:** it sends 15 real requests to Gemini, so it spends 15 requests of your daily quota, on top of the 5 from the timing run. Run it after the timing test, not before, and do not run it in a loop.

What the script is looking at: each request that gets a 429 from Google is retried once by the server after a 2 second pause, so a burst of 15 can take a few seconds longer than the first wave of answers. If the retry also gets a 429, the server returns HTTP 429 to the page with this body:

```json
{"error":"The AI service is getting too many requests right now. Wait a few seconds and try again."}
```

**Results with a real key:** not run yet (no key here). Fill in from the script output:

- Succeeded: ____________
- Rate limited (HTTP 429): ____________
- Other errors: ____________
- Example error response: ______________________________
- Run date: ____________

**Local dry run (no real key, no quota used):** I ran the script against the local server with a dummy key in the environment to check the plumbing. All 15 requests reached the server and came back in 1.22s total; 15 failed with HTTP 502 because Google rejected the dummy key. Example body:

```json
{"error":"The AI service rejected the request. Check that GEMINI_API_KEY in .env is a valid Gemini API key."}
```

That confirms the script and the error path work, but it says nothing about real rate limiting. I also ran the server against a temporary mock of the Gemini endpoint to check the retry logic: a 429 followed by a 200 came back to the page as HTTP 200 after about 2.9 seconds, and two 429s in a row came back as HTTP 429 with the message above.

## 4. Does the key work from this network?

- **Key valid from this network:** not tested, because there is no key in this folder yet. Once you paste your key, `node test-burst.js --timing` answers this: if request 1 succeeds, the key works from this network.
- **Network reaches Google from this machine:** yes. On December 16, 2026, an unauthenticated request from here to `https://generativelanguage.googleapis.com/v1beta/models` got an HTTP 403 straight from Google, and a POST with a dummy key got Google's JSON error "API key not valid. Please pass a valid API key." So DNS, TLS and outbound HTTPS to the Gemini API work on this network. If the same request fails on another network (campus Wi-Fi, for example), a proxy or firewall is blocking `generativelanguage.googleapis.com`.

## Time to get a key (fresh account)

Time to get a key (fresh account): ____________
