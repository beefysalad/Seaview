# Seaview Hotel Chatbot

A PDF-grounded hotel assistant. Guests chat with an AI that answers **only** from an
uploaded hotel guide. When the guide does not support an answer, the bot says so and
offers a contact form. An admin page uploads the guide and shows live usage statistics.

- **Regular User** (`/chat`): ask questions, see answers with PDF page citations, leave contact details when the bot cannot answer.
- **Admin** (`/admin`): upload one PDF (replaces the previous one), watch live stats, review unanswered questions and the contact details left for them.
- No authentication, by design (demo of both roles). Protect a public deployment with gateway rate limits before exposing it.

> **Contact requests are saved, not emailed.** The form stores Name, Phone and Email and
> shows them in the admin table. No email is sent. The `deliveryStatus` columns are reserved for that.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, shadcn/base-ui, framer-motion, Poppins |
| Backend | Next.js route handlers on Node.js, Zod validation |
| Orchestration | n8n (four workflows: PDF ingestion, grounded chat, maintenance, error handler) |
| Database | PostgreSQL 16 + pgvector, Prisma 7 |
| AI | OpenAI Responses API (`gpt-4.1-mini` by default) and `text-embedding-3-small` (1536 dims) |
| PDF | `pdf-parse` |
| Tests / CI | Vitest, GitHub Actions |

## Architecture

```
Browser ──► Next.js (UI + API) ──► n8n webhook ──► Next.js internal endpoints ──► Postgres/pgvector
                                                                          └──────► OpenAI
Admin ◄── SSE snapshots every ~2 s ◄── Next.js ◄── Postgres
```

n8n decides **when** each step runs. The logic (parsing, retrieval, prompting,
validation) lives in typed Node.js services under `src/lib`, so it can be unit tested.
The internal endpoints (`/api/internal/*`) require a shared-secret header and are not
callable from the browser.

### How the chatbot processes the PDF

Orchestration is split into four n8n workflows (see "n8n orchestration" below).

Upload pipeline:

1. `POST /api/admin/knowledge` validates one PDF (10 MB, 100 pages, `%PDF-` header) and stores its bytes in Postgres.
2. The app calls the n8n webhook, which calls `extract`, then `embed` repeatedly until it reports `remaining: 0`, then `activate`.
3. **Extract**: text is split per page into 1,200-character passages with 200-character overlap, keeping page numbers (max 256 passages). Scanned/image-only PDFs are rejected with a clear message (no OCR).
4. **Embed**: each passage is embedded with `text-embedding-3-small` and stored in a `vector(1536)` column.
5. **Activate**: in one transaction the new version becomes active, and only if every passage has an embedding. A failed upload leaves the previous document active. Only one upload may process at a time, and late callbacks cannot reactivate an old or failed version.

Question pipeline:

1. `POST /api/chat` validates `{sessionId, requestId, message}`, pins the active document version and saves the question. Retries reuse the request ID (idempotent); one question per session may be in flight.
2. **Retrieve**: the question (plus short excerpts of the last two questions, for follow-ups) is embedded and the 8 nearest passages with cosine similarity ≥ 0.2 are fetched from the pinned version.
3. **Answer**: the model returns structured output: answerable, answer, topic, and the IDs of the supporting passages. The server, not the model, copies the exact passage text into the citations.
4. **Verify**: citations are checked deterministically (known chunk, quote ≥ 12 characters, quote actually present in the passage), then a second model call must confirm every claim is supported. If either check fails, the reply is `I'm sorry, I don't have that information right now.` and the contact form appears.
5. The outcome, topic, evidence and assistant message are committed together. Operational failures are stored as `FAILED` (retryable) and never counted as "unanswered".

Anti-hallucination layers: answer-only-from-passages prompt, untrusted-data framing for
questions/history/PDF text, server-side exact-quote validation, a separate verifier, and
a refusal path for off-topic questions. These reduce, but cannot mathematically
eliminate, unsupported answers. Keep testing against the real hotel PDF.

### Admin dashboard and data flow

`/admin` reads real database data: total sessions, questions per topic, answered vs
unanswered, contact requests, a 7-day trend and the latest 100 unanswered questions with
their saved contact details. `GET /api/admin/stats/stream` sends a `snapshot` server-sent
event about every two seconds from a single consistent (repeatable-read) query, so
every open admin tab sees the same committed data and updates right after a chat.
Streams rotate every 55 seconds and `EventSource` reconnects. Daily buckets use
**Asia/Manila (UTC+8)**. A dropped stream keeps the last data, marks it stale and offers Reconnect.

## Quick start

Requirements: Node 22, Docker, an OpenAI API key.

```sh
npm install --legacy-peer-deps      # see "Dependency note" below
docker compose up -d                # Postgres + pgvector on :5433, n8n on :5678
cp .env.example .env.local          # then set OPENAI_API_KEY
npm run db:deploy                   # apply migrations
npm run workflow:setup              # install + publish all four workflows in n8n
npm run dev                         # http://localhost:3000
```

Then open `/admin`, upload a PDF (a fictional sample is in `test-data/seaview-hotel-test-guide.pdf`), and ask questions at `/chat`.

The setup scripts generate the shared secrets in `.env.local`, create the n8n header
credentials and restart n8n (briefly interrupting it). The n8n container reaches the app
at `N8N_APP_BASE_URL` (default `http://host.docker.internal:3000`); change it before
running setup anywhere else.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `OPENAI_API_KEY` | Embeddings and chat models (server only; never `NEXT_PUBLIC_`) |
| `CHAT_MODEL` | Answer/verifier model, default `gpt-4.1-mini` (must support Responses API + structured outputs) |
| `INGESTION_SECRET`, `CHAT_WORKFLOW_SECRET` | Generated by the setup scripts; shared with n8n |
| `N8N_INGEST_WEBHOOK_URL`, `N8N_CHAT_WEBHOOK_URL` | n8n production webhooks |
| `N8N_APP_BASE_URL` | How n8n reaches this app at workflow install time |

## n8n orchestration

| Workflow (id) | Trigger | Does |
| --- | --- | --- |
| Seaview Hotel - PDF ingestion (`hotelPdfIngest`) | `POST hotel-pdf-ingest` (header auth, responds when the last node finishes) | extract, embed in a loop, activate |
| Seaview Hotel - Grounded chat (`hotelChatAnswer`) | `POST hotel-grounded-chat` (header auth, responds 200 immediately) | retrieve, draft, verify and save |
| Seaview Hotel - Maintenance (`hotelMaintenance`) | Schedule: every 5 min and every 15 min | `POST /api/internal/maintenance/sweep`; `GET /api/health` and report if unhealthy |
| Seaview Hotel - Error handler (`hotelErrorHandler`) | Error Trigger | `POST /api/internal/workflow-error` with workflow, node, message, execution id |

The first three set `settings.errorWorkflow` to `hotelErrorHandler`.

**Ingestion**: `PDF ingestion` > `Extract PDF and chunk` > `Extract ok?` > `Generate embeddings` > `Embed ok?` > `More batches?` (`remaining > 0` loops back to embed through `Loop limit ok?`, capped at 200 loops, otherwise continues) > `Activate ready document` > `Activate ok?` > `Ingestion succeeded` (`{ok:true}`).
Any `ok:false`, any node error after retries, or the loop cap goes to `Collect error` > `Mark upload failed` (internal stage `fail`) > `Return failure` (`{ok:false,error}`).

**Chat (asynchronous)**: the app saves the question, POSTs the webhook and gets an immediate 200. The browser polls the app for the question status. n8n runs `Retrieve` > `Draft` > `Verify and save`. The app returns 503 for transient upstream errors (n8n retries) and `200 {ok:false}` for permanent ones (the app has already marked the question failed, so the workflow just stops). If retries run out, `Mark question failed` calls stage `fail` with `questionId` and `attempt`.

| Step | Per-attempt timeout | Retries (wait 2 s) | Workflow limit |
| --- | --- | --- | --- |
| Extract | 120 s | 3 tries | ingestion `executionTimeout` 900 s |
| Embed (per batch) | 60 s | 3 tries | up to 200 loops, bounded by the 900 s limit |
| Activate | 30 s | 3 tries | |
| Retrieve | 30 s | 2 tries | chat `executionTimeout` 170 s |
| Draft answer | 60 s | 2 tries | the app's `CHAT_TIMEOUT_MS` is 180 s, so n8n gives up first |
| Verify and save | 45 s | 2 tries | |

Timeouts are per-attempt bounds, not a sum: a normal run finishes in seconds to a couple of minutes, and the workflow limit stops pathological cases.

**Why executions are not saved**: the webhook trigger output includes request headers, i.e. the shared secret (`X-Ingestion-Secret` / `X-Chat-Secret`). Persisting executions would write that secret into n8n's database, so all workflows use `saveDataSuccessExecution` and `saveDataErrorExecution` set to `none`. Failures are recorded by the app instead (failed uploads/questions and `/api/internal/workflow-error`).

**Install / re-install**: `npm run workflow:setup` (also `chat:setup`) generates secrets, creates the two header-auth credentials, imports the workflows by id (error handler first, so re-running overwrites them), publishes each one and restarts n8n once. The app URL is substituted for `__APP_BASE_URL__` at install time from `N8N_APP_BASE_URL`; n8n `$env` and Variables are not used. The legacy `hotelGroundedChat` workflow is archived if present, and the old combined workflow under `hotelPdfIngest` is replaced by the ingestion-only definition. Re-run the command after changing any file in `workflows/`.

**Planned follow-up**: staff email/Slack notification for errors is not built yet; the error handler has a note where it will be added.

## Testing

```sh
npm test                 # Vitest unit tests (no database or network needed)
npx tsc --noEmit         # types
npm run lint
npm run db:check         # schema, constraints, pgvector (needs Postgres)
npm run dashboard:check  # stats aggregation and time-zone boundaries (needs Postgres)
npm run ingestion:check  # real PDF parsing with test embeddings (needs Postgres)
npm run chat:check       # persistence, retries, timeouts, citation rules (needs Postgres)
npm run chat:check-citations
```

Add `-- --live` to `ingestion:check`, `chat:check` or `dashboard:check` to exercise the
running app, n8n and real OpenAI (costs API usage). Run those against a development
database only: they temporarily switch the active document, then clean up and restore it.

`npm run chat:check-citations -- --live` checks the uploaded Seaview test guide
through the running app and n8n, including check-in, prices, breakfast and an unknown
service. It leaves the active PDF unchanged and removes its own test conversations.

Unit tests (`tests/`) cover PDF validation and chunking, citation validation (stitched,
invented and too-short quotes), prompt-injection fixtures, topic classification and log
redaction. CI (`.github/workflows/ci.yml`) runs types, lint and unit tests on every push and PR.

## Observability

- Structured JSON logs (`src/lib/observability/log.ts`), one line per event, with emails, phone numbers and secret-like keys redacted. Question text is never logged.
- Each model call logs latency, token usage and `promptVersion`; each finished question logs `chat.outcome` with a reason (`model_unanswerable`, `citation_invalid`, `verifier_rejected`), which gives you a refusal rate.
- Prompts live in `src/lib/chat/prompts.ts` with a `PROMPT_VERSION`; bump it whenever a prompt changes.
- `GET /api/health` reports database and pgvector status (503 when degraded) for container or load-balancer probes.

## Project layout

```
src/app/            pages (/, /chat, /admin) and API routes
src/components/     landing/, chat/, admin/ UI components
src/lib/chat/       question flow, prompts, model calls, contracts
src/lib/knowledge/  PDF validation, chunking, embeddings, versions
src/lib/admin/      dashboard statistics queries
src/lib/observability/  logger and redaction
prisma/             schema and migrations
workflows/          four n8n workflow definitions (no secrets)
scripts/            setup and verification scripts
tests/              unit tests
test-data/          fictional sample guide and test questions
```

## Extending

- **Email on contact request**: add an n8n workflow triggered after `POST /api/chat/contact`, fill `conversationSummary` and update `deliveryStatus`.
- **Another model provider**: `src/lib/chat/model.ts` is the only file that calls the chat model; swap it behind the `Generate` and `Verify` types.
- **Schema change**: edit `prisma/schema.prisma`, run `npm run db:migrate -- --name <name>`, then `npm run db:generate`.

## Production notes and known limits

- Chat is asynchronous: the app gets an immediate 200 from n8n and the client polls, so no long-lived request is needed. n8n gives up after 170 s, just before the app's 180 s timeout.
- Sessions are anonymous bearer IDs, so a client can mint new ones. Add per-IP rate limits and upload quotas at the gateway.
- Original PDFs and old versions are retained; set a retention policy for long-term use. Chat history is stored in the database. Treat guest text as potentially personal data.
- n8n execution-payload saving is disabled for every workflow so secret headers are not stored (see "n8n orchestration").
- A 3-minute timeout, 5-attempt retry limit and 20 questions per minute per session bound routine misuse.

## Dependency note

Vitest 4 declares a newer `@types/node` peer than the project's v20, so install with
`npm install --legacy-peer-deps` (CI does the same). The Prisma client in `src/generated`
is created by `postinstall`.
