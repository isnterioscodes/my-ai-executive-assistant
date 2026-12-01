# My AI Executive Assistant — Cloudflare Workers edition

A React + Vite demonstration application configured to deploy as a Cloudflare Worker with Static Assets.

## Deploy from GitHub using Cloudflare Workers Builds

1. Upload the contents of this project folder to a GitHub repository (the `package.json`, `index.html`, `src/`, `vite.config.js`, and `wrangler.jsonc` must be at the repository root).
2. In Cloudflare, open **Workers & Pages** → **Create** → **Worker** → **Import a repository** (wording may vary by dashboard rollout).
3. Select the GitHub repository and configure the build:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: `/` (repository root)
4. Ensure Cloudflare is authorized to access the repository, then deploy.

## Worker configuration

- `wrangler.jsonc` serves the Vite `dist/` output as Worker Static Assets.
- `/api/health` is a small live Worker endpoint for checking that the Worker is running.
- Other `/api/*` routes currently return a demo 404 response.
- The React app is served for normal browser routes using SPA fallback.

## Local development (optional)

Requires Node.js and npm:

```bash
npm install
npm run dev
```

## Notes

The application uses demonstration data and browser local storage. Gmail, Google Calendar, AI services, authentication, and a production database are not connected yet.
