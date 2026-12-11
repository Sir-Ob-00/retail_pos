# auth

Authentication, session lifecycle, email-OTP password recovery, tenant switching, profile management, and inactivity session locking. Login and sign-up complete directly without an OTP step; 6-digit email OTP verification is used exclusively for password reset.

## Backend integration

All auth requests flow through [`api/authApi.ts`](./api/authApi.ts) using the shared [`httpClient.ts`](../../shared/api/httpClient.ts).

- Set `VITE_API_BASE_URL` to point to your backend API (defaults to `/api/v1`).
- Adjust route paths in `AUTH_ENDPOINTS` inside [`api/authApi.ts`](./api/authApi.ts) if your backend uses custom paths.
