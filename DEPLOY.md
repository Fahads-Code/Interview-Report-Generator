# Vercel Deployment (Live Setup)

## Live Backend
- **Production URL:** `https://jobpilot-backend-zeta.vercel.app`
- **Vercel Project:** `jobpilot-backend` (Root Directory: `backend`, Framework: Other)
- **Database:** MongoDB Atlas `web-ai-database`
- **Allowed CORS origins:** `https://jobpilot.draxvane.com`, `https://draxvane.com`, `*.vercel.app`, `CORS_ORIGIN` env var

## Frontend build (upload `dist`)
```bash
cd frontend
npm install
npm run build
```
`frontend/dist` upload karein. `frontend/src/config/api.js` mein default backend URL
`https://jobpilot-backend-zeta.vercel.app/api` set hai, isliye koi extra env var zaroori nahi.
Agar kabhi backend URL badle to `VITE_API_URL` set karke build karein.

## Local development
```bash
cd backend && npm start          # http://localhost:3000
cd frontend && npm run dev       # /api proxy -> localhost:3000
```

## Backend par naye env vars (sirf zaroorat par)
`vercel env add <NAME> production,preview --project jobpilot-backend`
Vars: `MONGO_URI` (password `#` = `%23`), `SECRET_KEY`, `GROK_GENAI_API_KEY`, `GOOGLE_GENAI_API_KEY`, `CORS_ORIGIN`.
