# AnimatePro Frontend (Next.js 14 + Tailwind)

Talks to the AnimatePro Express backend at `/api/v1`.

## Run
```bash
cp .env.example .env.local     # set NEXT_PUBLIC_API_URL
npm install
npm run dev                    # http://localhost:3000
npm run build && npm start     # production
```
Backend: set `CORS_ORIGIN` to this site's origin (e.g. `http://localhost:3000` or your deployed URL).

## Deploy
Vercel/Netlify: import the repo, set `NEXT_PUBLIC_API_URL`. Docker: `docker build -t animatepro-web . && docker run -p 3000:3000 animatepro-web`.

## Routes
/ , /pricing, /login, /signup, /forgot-password, /reset-password, /verify-email,
/dashboard, /projects, /templates, /assets, /notifications, /settings (profile, MFA, notification prefs),
/organization (general, members, SSO, SCIM, API keys, webhooks + deliveries), /billing, /admin, /editor/[id].

## Editor
Left library (templates, rigged characters, text, shapes, audio, uploads, elements, projects), SVG canvas (move/resize/rotate, grid, zoom),
timeline (scrub, drag/multi-select/copy/paste keyframes, loop, speed, scenes), Properties / Animate / Effects / AI Animate / Comments panels,
undo/redo, shortcuts (press ?), preview, export, versions, save-as-template.

## Known backend gaps (not frontend bugs)
- Uploaded files are saved to disk but the backend does not serve them statically, so uploaded images show placeholders until you serve `uploads/` and set `NEXT_PUBLIC_ASSET_BASE_URL`.
- AI Animate and export are stubs in the reference backend (mock keyframes, fake output URL).
- Undo/redo is client-side per session and re-syncs through the same API calls.
- Admin screens need `is_platform_admin` or the `ADMIN_BOOTSTRAP_TOKEN`.
