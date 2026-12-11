# Retail POS & Inventory

React and TypeScript frontend demos for a subscription retail platform with separate businesses and multiple shops per business. The project root is also the Vite application root. No backend or real payment processing is connected.

## Run locally

Use Node.js 22.18+ on the 22.x line or Node.js 24+, and pnpm 11.5.0 (recorded in package.json).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Use the URL printed by Vite, normally http://localhost:5173. On PowerShell, use `pnpm.cmd` if script execution policy blocks `pnpm.ps1`.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm test` | Run shift, inventory, connected-workflow and rendered-component checks |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Check TypeScript project references |
| `pnpm build` | Typecheck and build the production bundle in dist/ |
| `pnpm preview` | Serve the production bundle locally |

Production hosting must serve index.html as the SPA fallback for client routes.

## Role-specific demos

Use the role buttons on the login screen (password: `password123`) or **Explore Demo Roles** in the sidebar/user menu. The preview screen switches between the sample Apex staff accounts without losing saved demo transactions, checkout baskets or pending approvals. Owner login keeps its simulated MFA challenge; the preview buttons are an explicit demo shortcut.

| Demo account | Assigned shops | Experience |
| --- | --- | --- |
| cashier@retailpos.gh | Osu | Checkout, own shifts and receipts, receipt reprints, refund/discount/basket-clear approval requests |
| stockkeeper@retailpos.gh | Osu and East Legon | Stock receiving, counts and opening drafts, transfers, adjustment requests; read-only catalogue |
| manager@retailpos.gh | Osu | Assigned-shop reporting, refunds, stock approvals and request review; read-only catalogue; till sync monitoring |
| owner@retailpos.gh | Osu and East Legon | Retail operations plus catalogue pricing/imports, shops, staff, billing, settings and till enrolment/revocation |

Protected pages use a shared route/capability map, not just hidden navigation. Direct forbidden URLs show an access-denied screen. Unauthenticated visits return to login. Shop query parameters and the active shop are checked against assigned branches. Cashier data is limited to that user's receipts and shifts; stockkeepers do not receive sales or financial-report records. Business-wide product and price changes are owner-only.

**Approval journeys:**

1. As cashier, select items on one of your synced receipts and request a refund. Preview the manager, open **Approvals & Requests**, and approve or reject with a note. Return to the cashier and process the approved refund from that queue. Cash refunds need the cashier's open shift in the original shop.
2. Cashier discounts outside the configured allowance and bulk clearing an unpaid basket require approval when configured. The request snapshots the product quantities, prices and discount. The matching action consumes the approval once; changed details require a new approval. Baskets remain private to each cashier and shop while navigating or previewing another role.
3. Stockkeepers receive deliveries directly but request signed stock adjustments. Managers approve and post those adjustments together; stale stock revisions block posting. Submitted opening entries and counts also appear in the queue with links to their review screens. An owner must review East Legon entries because the manager demo is assigned only to Osu.

Requests record requester, shop, reason, reviewer, review time, decision and usage. A user cannot approve their own request. These are frontend demo controls; the backend will need to enforce the same policies.

## Shared records

Catalogue, checkout, inventory, stock counts, transfers, sales history, dashboard and reports share business-scoped records through `src/features/demo/context/DemoProvider.tsx`. The provider filters shop-owned data to assigned branches. All writes use the latest business state; a failed operation leaves its related records unchanged.

- Creating a product makes it visible at checkout and creates zero-stock records for each shop. Enter opening stock or receive goods before selling. Catalogue quantities are read-only and reflect the active shop. Product names, SKUs, prices, status and reorder thresholds are shared.
- Open a cashier shift with an opening float before checkout. Completing a sale records its immutable line/price/category snapshots, deducts the selected shop's stock, appends ledger movements and updates the active shift together.
- Cash refunds need an open paying shift in the original shop. Sellable returns restore stock; damaged returns do not. Refund amounts allocate the actual charged total, including discount and tax, with rounding carried through partial refunds. Closed original shifts remain unchanged.
- Transfer drafts leave stock unchanged. Dispatch deducts the source shop and holds units in transit. Receipt credits only accepted units to the destination. Shortfalls remain recorded until an authorised write-off; a write-off adds no stock. Duplicate dispatch and receipt actions are blocked.
- Opening-stock and stock-count entries follow Draft → In Review → Approved → Posted. Posted entries update balances and movements together. Sales, returns, transfers, receipts and adjustments invalidate affected count snapshots and require a recount and new approval.
- Dashboard charts, activity tables, alerts, sales summaries and category reports derive from these records. Shop and date filters use the business time zone. Refunds affect reports on their posting date. Dashboard and report CSV exports contain the filtered records.
- The Apex sample's opening ledger is reconstructed from its sample receipts and returns so the movements reconcile to the seeded current balances. Sample dates are relative to the current business date. Other businesses start with uninitialized example products and no sales or transfers.

Connected operational records are saved in one versioned browser localStorage snapshot (`retail-pos.demo.v1`). Receipts, stock, shifts, baskets, approvals, tills, outbox events and simulated server outcomes survive navigation, sign-out/sign-in and refresh. Checkout publishes success only after the snapshot is saved. Storage failure blocks recording; malformed snapshots are preserved and block writes. A stale tab cannot overwrite another tab’s saved snapshot: refresh it before continuing. Browser storage can still be cleared by the user/browser and is not a production ledger.

## Try a complete journey

1. Sign in, select a business and shop, and add a product in Product Catalogue.
2. Enter and approve its opening stock, or receive goods in Stock Balances.
3. Open a shift in Make a Sale (POS), sell the product, and inspect its receipt.
4. Compare its new balance in Inventory and the transaction totals in Dashboard and Reports.
5. Refund a sellable item and check the returned stock and shift cash.
6. Create a transfer between two assigned shops, dispatch it, receive it, and compare both balances.
7. Close the cashier shift with counted cash and review the closing summary.

For a stale-count demonstration, approve a stock count, then sell, receive or transfer one of its products before posting. Posting is blocked until the affected lines are refreshed and recounted.

## Offline and sync demo

1. As cashier, open a shift online in **Make a Sale (POS)**. This caches catalogue/stock/tax and issues an 8-hour permit for that cashier and till.
2. In **Offline & sync**, click **Go offline**, take a **Cash** sale, and inspect its saved receipt and queued event. Card and Mobile Money checkout are blocked offline. Refresh: the sale, basket, queue and receipt sequence remain.
3. Choose the next upload result before reconnecting. **Success** confirms queued events. **Server failure** keeps them for manual retry or automatic retry after 10 seconds. **Lost acknowledgement** commits the simulated server result but leaves the local queue pending; retry replays the same IDs without posting stock or cash again.
4. Choose **Review required** before reconnecting to send the next queued sale for review. Preview the assigned manager, open **Offline & Sync**, select the till, enter a reason, and either accept the recorded sale or keep it under investigation. Retrying never clears review. Stock/cash remain recorded; refunds wait for confirmation.
5. Go offline and **Simulate expired authorisation**. New checkout is blocked and the basket stays saved. Existing receipts can still upload after reconnecting, and shifts can close with provisional summaries. Reconnect and **Renew authorisation online** to enable new offline sales.
6. Toggle automatic reconnect/retry off to inspect a queue manually. Connectivity progresses through reconnecting and syncing before acknowledging events. The header and Till Devices screen use these same records.

A changed cached price/retired product or negative stock can also require review. A closed shift remains provisional until its opening, sales and closing events are confirmed. Simulation controls intentionally remain available as demo tools; they do not call production endpoints. Browser storage and role previews are not security boundaries. Real server enforcement, signed permits, offline staff login, clock validation, pull/cursor recovery, SQLite and installation caching remain backend/till work.

Update [ENDPOINT.md](ENDPOINT.md) whenever a new demo workflow or contract requirement is implemented.

## Source map

| Location | Responsibility |
| --- | --- |
| src/app/router.tsx | Routes and provider composition |
| src/features/demo | Shared business state, seed generation, connected operations and reporting selectors |
| src/features/catalogue | Product forms, catalogue and fixed sample import preview |
| src/features/sales | POS, receipts, refunds, sales history and cashier shifts |
| src/features/inventory | Balances, ledger, opening stock, counts and transfers |
| src/features/dashboard and src/features/home | Dashboard filters, metrics, charts and activity |
| src/features/reports | Sales, category and cashier-shift reporting |
| src/features/auth | Simulated authentication, onboarding, MFA and business selection |
| src/features/settings | Business, checkout, receipt, inventory and appearance preferences |
| src/features/branches, staff, subscriptions, tills | Other demo modules |
| Retail_POS_and_Inventory_Specification.md | Planned product and backend/till architecture |

See [inventory workflow details](src/features/inventory/README.md).

## Current limits and verification

Authentication, backend permissions, real device/cloud sync, subscription collection, real payment processing and the separate persistent Electron/SQLite offline till are still future work. Offline connectivity, permits and server acknowledgements are browser simulations; the app is not a PWA and cold-loading it without the dev server is not supported. The catalogue import is a fixed sample preview, not a file parser. Branch/staff/subscription administration retain their own demo implementations; tills now use the connected retail transaction store.

Automated checks cover quantity and money validation, approvals, stale counts, atomic sales and refunds, transfer conservation, tenant/branch boundaries, date filtering, ledger/report reconciliation and the connected screens' rendered content. Browser visual verification remains pending because the browser access host is unavailable. The production build currently emits a bundle-size advisory.
