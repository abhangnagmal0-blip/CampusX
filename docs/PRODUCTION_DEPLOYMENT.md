# CampusX Production Deployment Architecture

## Target Topology
- **Database:** Supabase Managed PostgreSQL (`campusx_app` role, `?sslmode=require`)
- **Backend API:** Render Web Service (`backend/`, Node.js + Express 5 + background `emailWorker`)
- **Frontend UI:** Render Static Site (`frontend/`, `vite build` → `dist/`)
- **Email:** Brevo SMTP (`smtp-relay.brevo.com:587`) primary, Resend (`api.resend.com` / `smtp.resend.com:465`) fallback
- **Private Storage:** Cloudflare R2 / AWS S3 / Supabase Storage S3-compatible private bucket (`STORAGE_DRIVER=s3`)
- **Optional Cache:** Upstash Redis (`REDIS_URL`)

## Same-Origin Cookie Rewrite (Render)
`backend/src/modules/auth/auth.controller.ts` sets `cx_refresh` with `sameSite: 'lax'` and `path: '/api/v1/auth'`.
On the Render Frontend Static Site, configure **Redirects / Rewrites** in exact order:
1. `/api/*` → `https://<backend-service>.onrender.com/api/*` (**Rewrite**)
2. `/*` → `/index.html` (**Rewrite**)

This keeps frontend and `/api/*` on the same origin, avoiding cross-site cookie blocks in Safari and mobile browsers.

## Environment Checklist
- Generate distinct 48-byte secrets for `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, `FILE_SIGNING_SECRET`.
- Set `CLIENT_ORIGIN` to the exact HTTPS frontend URL.
- Never commit `.env` files, `uploads/`, or SMTP/S3 keys.
