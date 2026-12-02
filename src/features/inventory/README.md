# Inventory demo

## Screens

- `/inventory`: stock balances, receiving, manual adjustments, alerts and movement history.
- `/inventory/opening-stock`: initial stock entry for products with no prior stock activity.
- `/inventory/counts`: physical counts against a snapshot of existing balances.
- `/inventory/transfers`: shared-stock transfers, with dispatch, accepted receipt quantities and authorised shortfall write-offs.

Opening-stock and count entries follow **Draft → In Review → Approved → Posted**. Select a shop and products, enter a reference, then enter every selected quantity. Zero is a valid explicit quantity; a blank means the product has not been counted. Stock counts with differences require an explanation. Submitting and approving do not change stock. Posting updates all affected balances and appends linked movements together. Balanced count lines need no movement; zero opening entries still establish stock history.

Stockkeepers can prepare, submit, return and cancel entries. Owners, branch managers and platform operators can also approve and post within their assigned shops. Approved entries must return to draft before editing. Posted entries are read-only and cannot be posted again. The activity history records who created, submitted, approved, posted, refreshed or cancelled an entry.

If a sale, refund, transfer, receipt or adjustment changes a selected balance revision, review, approval and posting are blocked. **Refresh affected lines & recount** captures the latest expected balance, clears the affected entered quantities, and removes the old approval. Enter fresh counts and go through review again. If another entry, receipt or transfer already established opening stock, cancel the conflicting opening entry and start one for the remaining eligible products.

`InventoryProvider` reads the shared business state from `DemoProvider`, alongside catalogue, checkout, sales, transfers, dashboard and reports. New products create zero-stock records in each shop. Stock is changed through opening entries, receipts, counts, sales, refunds and transfers. The Apex demo's initial ledger is reconstructed from its receipts and returns so movements reconcile to current balances. Other businesses start with uninitialized sample products. Connected changes, stock and queued sales are saved in browser storage across navigation, business switching and refresh. Offline sales update local stock once and may need manager sync review. Count-cutoff reconciliation with late-arriving remote sales remains future work.

## Verification

```sh
node --test src/features/inventory/context/stockLedger.test.mjs src/features/inventory/context/inventoryRender.test.mjs
pnpm lint
pnpm build
```

The ledger tests cover lifecycle transitions, quantities, signed variances, approval roles, branch/business access, stale revisions, atomic posting, zero balances and duplicate prevention. The render test checks the entry screens and controls at each stage. A browser visual check is still required when browser access is available.
