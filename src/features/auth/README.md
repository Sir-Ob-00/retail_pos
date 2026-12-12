# auth

Authentication, CSRF bootstrap, single-flight HttpOnly cookie refresh rotation, 6-digit email-OTP verification for login/sign-up/password-reset, email-change confirmation (`/verify-email#token=...`), tenant switching, profile management, and inactivity session locking.

## Backend integration

All auth requests flow through [`api/authApi.ts`](./api/authApi.ts) using the shared [`httpClient.ts`](../../shared/api/httpClient.ts) and unwrap the `{ data, meta }` response envelope.

- Set `VITE_API_BASE_URL` in `.env` (or use `/api/v1` during `pnpm dev` to route through the Vite proxy in `vite.config.ts` so `rp_csrf` and `rp_refresh` HttpOnly cookies remain first-party).
- Access tokens are kept strictly in memory and restored across reloads via `GET /auth/csrf` + single-flight `POST /auth/refresh`.
