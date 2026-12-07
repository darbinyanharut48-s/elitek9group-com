# DogBot local preview

The existing voice widget now supports text, browser speech recognition and optional browser speech synthesis. The only AI provider is Google Gemini; there is no OpenAI dependency or automatic paid fallback.

## Zero-cost setup

1. Create a key in https://aistudio.google.com/apikey in a project explicitly showing **Free tier**. Do not attach billing. Availability and quotas depend on Google and the account.
2. Copy `.env.example` to `.env.local` if the latter does not exist. Fill in `GEMINI_API_KEY` locally; never commit or send it in chat. Set `DOGBOT_FREE_TIER_CONFIRMED=true` after verifying the project tier. This flag is an operator acknowledgement, not an API verification of billing.
3. Run `python scripts/build-dogbot-knowledge.py`, then `node scripts/preview-dogbot.js` (Node 22+). Open http://localhost:8126. The preview reads the three supported settings on each request, so adding a key does not need a restart.

The API handler is pinned to `gemini-3.5-flash-lite`, currently listed with free input/output and available in the confirmed Google AI Studio project. It rejects any other `GEMINI_MODEL` value. No Search grounding, paid speech, hosted vector store or provider fallback is used. Free-tier quota exhaustion yields trainer contacts; it does not upgrade an account or switch providers. Never enable billing if zero AI spend is a requirement. Free quotas and provider terms may change.

## Knowledge and answers

`scripts/build-dogbot-knowledge.py` reads the local public HTML and writes `lib/dogbot-knowledge.json` with source hashes, core facts and articles. Re-run it after changes to programs, hours, prices, dog statuses or articles, and before deployment. Current core information is always included; up to two relevant articles are selected by words in the question/history. English article matching is strongest; the model can translate core information. This deliberately avoids another hosted database and its costs.

Referral Program details are excluded until that pending page is approved for publication. Conversations are kept only in the current page's memory, with up to six recent messages sent for context. No server transcript store or question analytics are added. Google receives the question/history and selected public content. Free-tier Google terms permit using content to improve products; the widget discloses this and discourages personal information. Browser speech recognition may use the browser vendor's service.

Supported answers must cite existing source IDs with exact supporting quotes. The server checks quote existence and source paths, but this cannot prove semantic correctness. Unknown questions, purchase pricing and unsupported answers lead to the trainers. No booking, reservation or account action is performed. DogBot uses published statuses, not a live availability system.

## Checks

Run `node --test tests/dogbot.test.js` and `node --check voice-ai.js`. Unit tests mock the provider; they never spend quota. Check real provider responses separately after configuring a Free-tier key: programs, payment plans, hours, Tune-Up eligibility/prices, available/SOLD dogs, unknown questions, follow-ups and attempted prompt overrides.

## Deployment (not performed)

The Vercel-style endpoint is `api/dogbot.js`. Set the three environment variables in the hosting dashboard (not static files), keep the Google project on Free tier and rebuild knowledge before deploying. Localhost preview is not a deployment authorization.

The in-memory eight-requests-per-minute guard is per server instance, not a durable global limiter. Google's project quota is the hard free-tier limit. A public launch should also use the host's available abuse controls. No success with live AI should be claimed until a real-key smoke test passes. Voice availability depends on browser/language support; text remains usable without a microphone.

References: https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite ; https://ai.google.dev/gemini-api/docs/structured-output ; https://ai.google.dev/gemini-api/docs/rate-limits
