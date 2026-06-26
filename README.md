# Creator Outreach Assistant

An intelligent assistant to **find YouTube creators** and reach out — ethically — **only to those who have published a public contact email**. It searches the YouTube Data API, stores a local contact database, generates a unique, personalized email with AI for each creator, and sends it from your own Gmail account with built-in rate limiting and "never contact twice" protection.

> This tool uses **public data only**. It never attempts to retrieve private information, and it only contacts channels whose owners chose to publish a contact email in their public channel description.

---

## Features

- **Search** YouTube channels by keyword, with filters for language, country, min/max subscribers, last-activity date, and "only channels with a public email".
- **Public email discovery** — extracts contact emails (including common obfuscations like `name (at) domain (dot) com`) from public channel descriptions only.
- **Local contact database** (SQLite) storing channel name, ID, URL, public email, date found, contact status, last-emailed date and notes.
- **Never re-contacts** a channel already marked as contacted.
- **AI-generated emails** — each message is tailored to the creator using public channel info; no two emails are identical. Fully editable before sending.
- **Gmail sending** via Google OAuth — sign in with Google and send from your own account, with full logging, error detection and automatic retries on transient failures.
- **Automation agent** — discovers new channels, checks for a public email, drafts a message, and either waits for your approval or sends automatically (your choice).
- **Safety first** — daily send cap, minimum delay between emails, blacklist, and on-screen warnings when you approach Gmail limits.
- **Modern UI** — dashboard, search, contacts, email preview, history, settings and statistics, with a clean design and **dark mode**.

---

## Tech stack

| Layer    | Technology |
|----------|------------|
| Backend  | Node.js, TypeScript, Express, better-sqlite3, googleapis, OpenAI SDK, Zod |
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Recharts |
| Storage  | Local SQLite database (no external DB required) |

The project is an npm-workspaces monorepo: `server/` (API) and `client/` (web UI).

---

## Prerequisites

- **Node.js 18+** (Node 20/22 recommended)
- A **Google Cloud** project (free) for the YouTube and Gmail APIs
- An **OpenAI-compatible API key** for email generation (OpenAI, Azure OpenAI, OpenRouter, Groq, or a local model with an OpenAI-compatible endpoint)

---

## Quick start

```bash
# 1. Install all dependencies (installs both server and client workspaces)
npm install

# 2. Create your environment file from the template
cp .env.example server/.env
#    (then edit server/.env — see "Getting your API keys" below)

# 3. Start both the API and the web UI in development
npm run dev
```

- Web UI: **http://localhost:5173**
- API: **http://localhost:4000**

You can also paste your keys later directly in the in-app **Settings** page instead of editing `.env` — the only values that *must* live in `.env` are the Google OAuth client credentials.

### Production build

```bash
npm run build          # builds server (tsc) and client (vite)
npm start              # runs the compiled API (serve the client build separately or via a static host)
```

---

## Getting your API keys

All Google services live in one **Google Cloud project**. Create one at the [Google Cloud Console](https://console.cloud.google.com/) (free), then:

### 1. YouTube Data API v3 key

1. In the Cloud Console, open **APIs & Services → Library**.
2. Search for **"YouTube Data API v3"** and click **Enable**.
3. Go to **APIs & Services → Credentials → Create credentials → API key**.
4. Copy the key into `YOUTUBE_API_KEY` in `server/.env` (or paste it in **Settings → API keys**).

### 2. Gmail API + OAuth client (to send email)

1. In the Cloud Console, open **APIs & Services → Library**, search for **"Gmail API"** and click **Enable**.
2. Configure the **OAuth consent screen** (**APIs & Services → OAuth consent screen**):
   - User type: **External** is fine for personal use.
   - Add your Google account under **Test users** so you can sign in while the app is unpublished.
   - Add the scopes `.../auth/gmail.send` and `.../auth/userinfo.email` (the app requests these automatically).
3. Create an **OAuth client ID** (**Credentials → Create credentials → OAuth client ID**):
   - Application type: **Web application**.
   - Under **Authorized redirect URIs**, add exactly:
     `http://localhost:4000/api/auth/google/callback`
4. Copy the **Client ID** and **Client secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `server/.env`.
5. Restart the server, then click **Connect Google account** in **Settings**.

> If your redirect URI ever changes (different port/host), update both `GOOGLE_REDIRECT_URI` in `.env` **and** the Authorized redirect URI in the Cloud Console — they must match.

### 3. AI provider key (email generation)

1. Get an API key from your provider, e.g. [OpenAI API keys](https://platform.openai.com/api-keys).
2. Put it in `AI_API_KEY` in `server/.env` (or **Settings → API keys**).
3. Optionally change `AI_BASE_URL` (default `https://api.openai.com/v1`) and `AI_MODEL` (default `gpt-4o-mini`) to use another OpenAI-compatible provider/model.

---

## Configuration reference (`server/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | no | API port (default `4000`). |
| `CORS_ORIGIN` | no | Allowed frontend origin(s) (default `http://localhost:5173`). |
| `DATABASE_PATH` | no | Path to the SQLite file (default `./data/outreach.db`). |
| `YOUTUBE_API_KEY` | yes* | YouTube Data API v3 key. |
| `GOOGLE_CLIENT_ID` | yes | OAuth client ID (Gmail send). |
| `GOOGLE_CLIENT_SECRET` | yes | OAuth client secret. |
| `GOOGLE_REDIRECT_URI` | no | Must match the Cloud Console redirect URI. |
| `AI_API_KEY` | yes* | OpenAI-compatible API key. |
| `AI_BASE_URL` | no | OpenAI-compatible base URL. |
| `AI_MODEL` | no | Model name (default `gpt-4o-mini`). |
| `MAX_DAILY_EMAILS` | no | Daily send cap (default `40`). |
| `MIN_SECONDS_BETWEEN_EMAILS` | no | Minimum delay between sends (default `45`). |

\* Can alternatively be set at runtime from the **Settings** page; the values stored there override the `.env` defaults.

---

## How it works

1. **Search** — the app queries the YouTube Data API for channels matching your keyword, then fetches each channel's public statistics, country and description. It extracts a public email from the description if one exists, and applies your subscriber/country/activity filters locally.
2. **Store** — channels you act on are saved as contacts in the local database.
3. **Generate** — for a contact with a public email, the AI writes a unique, personalized email referencing only public channel info. You can edit it freely.
4. **Send** — the email goes out from your connected Gmail account. Every attempt is logged; transient errors are retried with backoff. The channel is then marked `contacted` and will never be auto-contacted again.
5. **Automate** — the agent repeats steps 1–4 across many channels, either queuing drafts for your approval or sending automatically, always within your daily limit and delay.

---

## Safety & responsible use

- Only channels with a **publicly published** email are ever contacted.
- A channel marked **contacted** is never automatically emailed again.
- A **daily cap** and a **minimum delay** between sends keep you within Gmail's sending limits and reduce spam risk; the UI warns you as you approach the cap.
- A **blacklist** lets you permanently exclude channels.

You are responsible for complying with the YouTube API Terms of Service, the Gmail Program Policies, and anti-spam laws (such as the CAN-SPAM Act and GDPR) in your jurisdiction. Always provide a genuine reason to contact, honor opt-outs, and never send unsolicited bulk mail.

---

## Project structure

```
youtube-outreach/
├── package.json            # npm workspaces + dev/build scripts
├── .env.example            # copy to server/.env
├── server/                 # Express + TypeScript API
│   └── src/
│       ├── index.ts        # app entrypoint
│       ├── config/         # environment config
│       ├── db/             # SQLite connection + schema
│       ├── routes/         # REST endpoints
│       ├── services/       # YouTube, AI, Gmail, contacts, automation, ...
│       └── utils/          # email extraction, helpers
└── client/                 # React + Vite + Tailwind UI
    └── src/
        ├── pages/          # Dashboard, Search, Contacts, Automation, History, Settings
        ├── components/     # Layout, EmailComposer, Toast, icons, ...
        └── lib/            # API client, theme, formatting
```

---

## Available scripts (root)

| Command | Description |
|---------|-------------|
| `npm install` | Install all workspace dependencies. |
| `npm run dev` | Run API and UI together (hot reload). |
| `npm run build` | Type-check and build both workspaces. |
| `npm run typecheck` | Type-check both workspaces without emitting. |
| `npm start` | Run the compiled API. |

---

## Troubleshooting

- **"YouTube API key is not configured"** — add the key in Settings or `.env`, then retry.
- **"redirect_uri_mismatch" from Google** — the redirect URI in the Cloud Console must exactly equal `GOOGLE_REDIRECT_URI`.
- **OAuth "access blocked / app not verified"** — add your Google account as a **Test user** on the OAuth consent screen while the app is in testing.
- **Quota exceeded** — the YouTube Data API has a daily quota; searches that enrich many channels consume more units. Narrow your queries or wait for the quota to reset.

---

## Deploy to the cloud (one click)

You can deploy this app to **Railway** so it runs 24/7 in the cloud and you can access it from any device (including your phone).

### Steps:

1. Click the button below:

   [![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/template/github/Leonardo-creator12321/youtube-agent-ai)

   Or go to [railway.app](https://railway.app), click **New Project → Deploy from GitHub repo**, and select `youtube-agent-ai`.

2. Railway will ask you to set **environment variables**. Paste these:

   | Variable | Value |
   |----------|-------|
   | `YOUTUBE_API_KEY` | Your YouTube Data API key |
   | `AI_API_KEY` | Your OpenAI API key |
   | `AI_BASE_URL` | `https://api.openai.com/v1` |
   | `AI_MODEL` | `gpt-4o-mini` |
   | `GOOGLE_CLIENT_ID` | Your OAuth Client ID |
   | `GOOGLE_CLIENT_SECRET` | Your OAuth Client Secret |
   | `GOOGLE_REDIRECT_URI` | `https://YOUR-APP.up.railway.app/api/auth/google/callback` |
   | `CORS_ORIGIN` | `https://YOUR-APP.up.railway.app` |
   | `DATABASE_PATH` | `./data/outreach.db` |

   > Replace `YOUR-APP.up.railway.app` with the URL Railway gives you after deploy.

3. Wait ~2 minutes. Railway builds and starts the app.

4. Open the public URL it gives you — your app is live!

5. Go to **Settings** inside the app and click **Connect Google account** to link your Gmail.

### Important note for Google OAuth on Railway:

After you deploy and know your Railway URL (e.g. `https://youtube-agent-ai-production.up.railway.app`), go to the [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and add this as an **Authorized redirect URI**:

```
https://youtube-agent-ai-production.up.railway.app/api/auth/google/callback
```

Then update the `GOOGLE_REDIRECT_URI` variable in Railway to match.
