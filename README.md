# StudyAI Backend API

Express + TypeScript Multi-API backend for StudyAI (`/api/ai/*` and `/api/ai/rag/*`), ready for local development and Vercel Serverless deployment (`api/index.ts`).

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Runs on `http://localhost:5000` (health check: `GET /api/ai/health`).

## Vercel Deployment

- Entrypoint: `api/index.ts` (rewritten from `/*` via `vercel.json`)
- Configure AI provider keys and `FRONTEND_URL` in Vercel Environment Variables.
