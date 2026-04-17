# TwinMind Live — Real-Time AI Meeting Assistant

A browser-based web app that listens to live audio, transcribes it in real time, surfaces contextual suggestions, and provides a chat interface for deeper exploration — all powered by Groq.

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), paste your Groq API key, and click **Continue**.

## Stack

- **Next.js 16** (App Router) — single project for frontend + API routes
- **TypeScript** — end to end
- **Tailwind CSS v4** — utility-first styling
- **Groq API** — Whisper Large V3 (transcription) + GPT-OSS 120B (suggestions + chat)

No database. No auth system. No external state store.

## Architecture

```
Browser                            Next.js API Routes
───────                            ──────────────────
Setup Page ─── POST /api/session ──▶ Validate key with Groq
                                   ──▶ In-memory Map<sessionId, apiKey>
                                           │
Main App                                   │
  ├─ Mic → MediaRecorder                   │
  │    └─ blob ~30s ── POST /api/transcribe ──▶ Groq Whisper (with retry)
  │                           │
  ├─ Transcript (React state) │
  │    └─ isMeaningfulChunk? ──── POST /api/suggestions ──▶ Groq GPT-OSS 120B
  │                           │
  └─ Chat (React state)       │
       └─ message ── POST /api/chat ──▶ Groq GPT-OSS 120B (streamed)
```

### API Key Flow

1. User pastes Groq API key on the setup screen
2. Backend validates the key against Groq's `/v1/models` endpoint (lightweight, no tokens used)
3. If valid: generates a UUID session ID, stores `sessionId → apiKey` in an in-memory `Map`
4. Session ID is set as an `httpOnly` cookie
5. All subsequent API calls read the cookie, look up the key server-side
6. **The API key never appears in frontend code or network requests to Groq**
7. On page reload, the session page validates the session before rendering — if the session is invalid (e.g., server restarted), user is redirected back to the setup page

### State Management

All application state lives in React `useState`:
- Transcript entries
- Suggestion batches
- Chat messages
- Settings (prompts + context window sizes)

Backend is stateless except for the session-to-key mapping. Page refresh = fresh session (by design).

## Prompt Engineering Strategy

All prompts live in `src/lib/prompts.ts`. This is the most important file in the codebase.

### Suggestions Prompt

**Goal:** Generate exactly 3 diverse, useful suggestions every ~30 seconds.

**Key decisions:**

- **5 suggestion types:** question, talking_point, answer, fact_check, clarification. The prompt encourages variety across types but prioritizes usefulness over strict diversity — the model picks the 3 types most relevant to what's happening right now.
- **Recency-first reasoning:** The prompt instructs the model that the most recent 1–2 lines of transcript must dominate its reasoning. This ensures suggestions are about *right now*, not 5 minutes ago.
- **Context-aware type selection:** If a question was just asked, one suggestion must be an "answer." If a factual claim was made, the model considers a "fact_check."
- **Standalone preview value:** Each suggestion's preview is designed to deliver value even without clicking — the user benefits just from reading the card.
- **Dedup via previous suggestions:** The last 6 suggestion titles are sent with a "do NOT repeat" instruction, preventing repetition across batches.
- **Concrete details:** The prompt asks for tradeoffs, examples, or metrics where possible, avoiding vague or generic suggestions.

### Detail Prompt (on suggestion click)

- Structured format: direct answer → why it matters → how to use this
- 100–180 words max — optimized for quick reading during a live meeting
- Type-specific behavior (questions get answered, fact-checks get evidence, talking points get supporting arguments)

### Chat Prompt

- Concise and grounded in the transcript
- Start with the key takeaway, then brief reasoning
- 3–5 sentences preferred, never tables or report-style formatting
- Includes "what to say next" suggestions when appropriate

### Context Window Strategy

| Use case | Context size | Rationale |
|----------|-------------|-----------|
| Suggestions | Last ~2000 chars | Recency matters most. ~1-2 min of speech. Fast. |
| Detail (click) | Last ~6000 chars | User wants depth — more context = better answer. |
| Chat (typed) | Last ~4000 chars + history | Balance between context and token efficiency. |

All context sizes are configurable at runtime via the Settings panel.

**Why not send the full transcript?** Token waste. Suggestions need to be about what's happening right now. Sending a 30-minute transcript dilutes relevance and increases latency.

## Reliability & Error Handling

- **Transcription retry:** Groq socket errors (rate limiting, connection drops) are retried 3 times with exponential backoff (500ms → 1s → 2s). This handles concurrent request contention between transcription and suggestion calls.
- **Chunk filtering:** A lightweight `isMeaningfulChunk()` function filters out filler ("ok", "thank you"), noise, and very short fragments before triggering suggestions. Filler chunks are still appended to the transcript but don't waste an API call on suggestions.
- **Tiny blob skip:** Audio blobs under 1KB (silence from Stop clicks) are dropped before sending to Whisper, preventing unnecessary errors.
- **Suggestions JSON parsing:** The model occasionally returns truncated or malformed JSON. The parser extracts JSON arrays from surrounding text, handles markdown fencing, and accepts more than 3 suggestions (taking the first 3).
- **Session validation:** On page load, the session page checks if the backend session is still valid. If the server restarted or the session expired, the user is redirected to re-enter their API key.
- **API key validation:** The setup page validates the Groq API key against Groq's models endpoint before creating a session, giving immediate feedback if the key is invalid.

## Features

- **Mic + Transcript:** Start/stop recording. Audio chunked every ~30s, sent to Whisper with retry. Transcript auto-scrolls.
- **Live Suggestions:** 3 suggestions per refresh, auto-refreshing every ~30s while recording. Manual refresh button. Color-coded by type (purple=question, green=talking point, blue=answer, amber=fact check, cyan=clarification). New batches appear on top.
- **Chat Panel:** Click a suggestion to expand it, or type free-form questions. Responses streamed via SSE.
- **Export:** Download full session (transcript + all suggestion batches + chat history) as timestamped JSON.
- **Settings:** Editable prompts, context window sizes, and API key status indicator. Reset to defaults.

## Project Structure

```
src/
├── app/
│   ├── page.tsx                  # Setup page (API key input + validation)
│   ├── session/page.tsx          # Main 3-column app + settings panel
│   ├── layout.tsx
│   ├── globals.css
│   └── api/
│       ├── session/
│       │   ├── route.ts          # Creates session, validates Groq key
│       │   └── validate/route.ts # Checks if session is still valid
│       ├── transcribe/route.ts   # Proxies audio to Groq Whisper
│       ├── suggestions/route.ts  # Generates 3 suggestions
│       └── chat/route.ts         # Streamed chat responses
├── components/
│   ├── TranscriptPanel.tsx       # Left column (dark theme)
│   ├── SuggestionsPanel.tsx      # Middle column (light theme, colored cards)
│   ├── ChatPanel.tsx             # Right column (dark theme)
│   └── ExportButton.tsx
├── hooks/
│   ├── useAudioRecorder.ts       # Mic capture + 30s chunking
│   └── useAutoRefresh.ts         # Timer for auto-refresh
└── lib/
    ├── sessionStore.ts           # In-memory session map (24h TTL)
    ├── groq.ts                   # Groq API client (transcription with retry, chat)
    ├── apiKey.ts                 # Session cookie → API key resolver
    └── prompts.ts                # All prompt templates + default settings
```

## Tradeoffs

| Decision | Why |
|----------|-----|
| No streaming for suggestions | 3 short suggestions render fast enough. Streaming adds complexity for no gain. |
| Streaming for chat | Chat answers can be long. Streaming gives perceived speed during a live meeting. |
| In-memory session store | No persistence needed. Server restart = key lost. Acceptable for this scope. |
| No WebSockets | 30s polling is simple and sufficient. WebSockets add infra complexity for no real benefit. |
| Retry with backoff for transcription | Groq rate-limits concurrent requests. Retry is simpler than request queuing. |
| Client-side chunk filtering | Avoids wasting API calls on filler. Simpler than server-side NLP. |
| Separate setup page for API key | Cleaner UX than mixing key input with prompt editing. Key entry is a one-time action. |
| Dark UI for transcript + chat, light for suggestions | Suggestions need color-coded cards with clear contrast. Transcript and chat benefit from a focused, low-distraction dark theme. |

## Deployment

Deploy to Vercel:

```bash
npm run build   # verify build passes
vercel deploy    # or connect GitHub repo to Vercel
```

No environment variables needed — the API key is provided by the user at runtime.
