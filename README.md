# Retail POS & Inventory

React web frontend for a subscription platform serving multiple retail businesses. The existing repository directory is also the Vite project root. Run all commands here; no nested frontend directory is needed.

## Prerequisites and setup

Use Node.js 22.18+ on the 22.x line, or Node.js 24+, and pnpm 11.5.0 (recorded in package.json). Node.js 22.18.0 satisfies the installed Vite 8.4.0 requirement of `^20.19.0 || >=22.12.0`.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite, normally http://localhost:5173. Stop the server with Ctrl+C before starting another instance. If PowerShell blocks pnpm.ps1, use `pnpm.cmd` instead.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start Vite development server |
| `pnpm build` | Typecheck and produce the production bundle in dist/ |
| `pnpm preview` | Serve the built production bundle locally |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Check app source and vite.config.ts through both TypeScript project references |

## Folder map

```text
public/README.md
src/
  app/router.tsx
  layouts/README.md
  features/
    home/pages/HomePage.tsx
    auth/README.md
    platform/README.md
    businesses/README.md
    branches/README.md
    staff/README.md
    subscriptions/README.md
    catalogue/README.md
    inventory/README.md
    sales/README.md
    tills/README.md
    reports/README.md
  shared/
    ui/README.md
    api/README.md
    lib/README.md
  styles/index.css
  main.tsx
eslint.config.js
index.html
package.json
pnpm-lock.yaml
tsconfig.json
tsconfig.app.json
tsconfig.node.json
vite.config.ts
README.md
```

## Modules

| Directory | Purpose |
| --- | --- |
| public | Static public assets |
| app | Application routing; only `/` is implemented |
| layouts | Future public, platform, owner and branch staff page shells |
| features/home | Responsive starter page |
| features/auth | Authentication and sessions |
| features/platform | Administration of the multi-business platform |
| features/businesses | Business profiles, settings and owner context |
| features/branches | Shops and branch settings; creation subject to subscription limits |
| features/staff | Staff roles and branch access |
| features/subscriptions | Plans, billing and entitlements |
| features/catalogue | Products, categories, SKUs and pricing |
| features/inventory | Branch stock, movements, adjustments and transfers |
| features/sales | Branch sales history and details |
| features/tills | Till device registration and sync status |
| features/reports | Branch reports and owner reports consolidated across shops |
| shared/ui | Reusable UI components |
| shared/api | Future backend API transport and request helpers |
| shared/lib | Shared non-UI utilities |
| styles | Tailwind import and global styles |

Each placeholder directory contains its own README. Only the home route has working UI. The browser title and heading are **Retail POS & Inventory**, with the sentence **Manage sales, stock and shop operations in one place.**

Authentication, dashboards, backend integration, subscriptions and business modules remain future work. Each shop has its own stock, sales, staff access and tills. Backend implementation must enforce tenant isolation, branch permissions and plan limits. Offline checkout belongs to the separate Windows Electron, React and SQLite till app; the web tills module covers device registration and sync status.

## Toolchain

Uses React, React DOM, React Router, TypeScript, Vite and Tailwind CSS. The React and Tailwind plugins are registered together in vite.config.ts. ESLint includes TypeScript, React Hooks and React Refresh rules. The existing scaffold uses TypeScript 6.0.3 for compatibility with typescript-eslint (the current generator originally supplied TypeScript 7 and Oxlint). Dependencies are locked in pnpm-lock.yaml.

Production hosting should serve index.html as the SPA fallback when future client routes are introduced.

## Verification

The scaffold passes `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck` and `pnpm build`. All 29 requested files and their directories were checked. The existing development server returned HTTP 200 and served the correct title, placeholder module and generated responsive Tailwind utilities. A second `pnpm dev` correctly refuses to start while that server is running; use the existing instance or stop it with Ctrl+C first.

Visual browser verification was not completed: browser automation was unavailable and permission to inspect Chrome through computer use was denied. Mobile and desktop rendering still need a visual browser check.
