# CollabDocs — Real-Time Google Docs Boilerplate for Railway

A full-stack collaborative rich-text editor ready for one-click deployment on **Railway** using **React**, **Redis**, and **PostgreSQL**.

## Recommended Tech Stack & Why It Fits
- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS
- **Rich-Text Editor:** **TipTap** (ProseMirror-based, extensible, clean toolbar & page-layout support)
- **Conflict-Free Real-Time Sync (CRDT):** **Yjs** + **Hocuspocus** (handles concurrent edits, offline merges, and live multiplayer cursors without race conditions)
- **Backend Server:** Node.js + Express + `express-ws` (serves both the REST API, WebSocket sync endpoint, and static React bundle from a single Railway service)
- **Redis (`ioredis` + `@hocuspocus/extension-redis`):** Synchronizes Yjs updates across multiple horizontally scaled Railway replicas and caches recent document lists
- **PostgreSQL (`pg` + `@hocuspocus/extension-database`):** Stores document metadata and binary `BYTEA` CRDT state snapshots durably

---

## Deploying to Railway

1. **Create a New Project on Railway:**
   - Go to [railway.com](https://railway.com) and create a **New Project**.
   - Add a **PostgreSQL** database service (`+ New` -> `Database` -> `Add PostgreSQL`).
   - Add a **Redis** database service (`+ New` -> `Database` -> `Add Redis`).
2. **Deploy the Application Service:**
   - Upload this repository to GitHub and select **Deploy from GitHub repo** (or use `railway up` via the Railway CLI).
   - In your App Service **Variables** tab, reference the managed database URLs:
     - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
     - `REDIS_URL=${{Redis.REDIS_URL}}`
     - `NODE_ENV=production`
3. **Generate Public Domain:**
   - Open **Settings -> Networking -> Generate Domain**. Railway automatically routes HTTP and WebSocket (`wss://`) traffic to the exposed `PORT`.

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables and point to local Postgres & Redis
cp .env.example .env

# 3. Start both Express/Hocuspocus backend (port 3000) and Vite frontend (port 5173)
npm run dev
```
