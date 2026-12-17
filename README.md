# Gloaro Platform Console

Dedicated Vite React application for Gloaro Super Admin. Local platform pages and compatible shared UI, API and auth modules live under src/erp. The backend stays in School ERP.

The School ERP `/app` platform routes remain available until an approved cutover.

## Run

From this folder:

```text
npm ci
npm run dev
```

The dev server listens on port 5174.

Use a temporary Windows mapping for npm on a UNC share. See PROJECT_SEPARATION_REPORT.md for startup and verification.

The backend must be running, and the console origin must be allowed by `CORS_ORIGINS` when that allow-list is in use.

## Sign-in

The console calls the existing `POST /api/v1/auth/login` and MFA endpoints. Only users whose role is `super-admin` may enter. Platform staff roles are profiles on `super-admin` users and keep their existing platform permissions.

School Super Admin, School Admin, teacher, parent, and student accounts are rejected at this login boundary. Server routes under `/api/v1/platform/*` still require `super-admin`.

Session storage uses the `gloaro.platform` prefix so this console does not share the School ERP browser session keys.

## Build

```text
npm run build
```

Run npm test for the platform suite.

## Routes

Authenticated screens stay under `/app/...` so existing platform page links continue to work inside this console.
