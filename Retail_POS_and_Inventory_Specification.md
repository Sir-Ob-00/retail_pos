# Retail POS and Inventory Management System

**Commercial product specification and implementation guide · v1.0 draft**

| Item | Definition |
|---|---|
| Product | Subscription software for checkout, stock control and reporting |
| Target customers | Independent retailers and businesses operating multiple shops |
| Account model | One platform, separate business accounts, multiple shops per account |
| Checkout model | Enrolled tills record cash sales offline and synchronise automatically on reconnection |
| Launch defaults proposed for Ghana | GHS and Africa/Accra business time zone |
| Status | Proposed design for implementation and pilot testing |

## 1. Product and subscription model

The platform operator manages one service. Each retailer signs up as a business and appoints an owner. The owner creates shops up to the subscription cap, invites staff and views consolidated reports. Each shop has its own tills, stock and sales. Shops share the business catalogue, with branch-level prices and reorder thresholds where configured.

Example plans could allow 1, 3 or 10 active shops. These limits are placeholders. Store limits as configurable entitlements, including optional till or staff limits if later sold. A setup fee may cover opening stock import, device setup and training. Monthly or annual subscription revenue covers ongoing access and any included support.

| Subscription state | Behaviour |
|---|---|
| Trial or active | Operate shops and create new shops within the entitlement. |
| Past due | Notify the owner, restrict expansion and apply a configured grace period. |
| Suspended or cancelled | Stop issuing checkout authorisations. Allow eligible historical sales to sync and allow owner access to exports under the retention policy. |

Create and reactivate shops online in a database transaction that locks the business entitlement before checking the active shop count. Count active shops, including the first shop created during onboarding. Archive a shop only after closing shifts, resolving transfers, reconciling recorded stock and reviewing outstanding device queues. Preserve its history. If a downgrade would place the account above its cap, require the owner to select shops to archive before the downgrade takes effect. Record every entitlement change with its actor and effective time.

## 2. Roles and access

| Role | Scope and responsibilities |
|---|---|
| Platform operator | Plans, subscriptions, account status, service monitoring and authorised support. |
| Business owner | Shops, billing, staff, reports, exports and business-wide settings. |
| Branch manager | Assigned shops, shifts, returns, approvals, reports and stock exceptions. |
| Stockkeeper | Assigned shops, receipts, counts, approved adjustments and transfers. |
| Cashier | Assigned shop and till, checkout, receipt reprints and own shift operations. |

A person can belong to more than one business through separate memberships. Role grants and branch assignments are checked on the server for each request. Device registration binds a till to one business and shop. Support access to business records requires a time-limited, audited grant under the product's support process.

## 3. Release scope and requirements

| ID | First-release requirement |
|---|---|
| R01 | Owner can create a business, add shops within the plan cap and archive eligible shops. |
| R02 | Owner can invite staff, assign roles and register or revoke tills. |
| R03 | Staff can create or import products with SKU, barcode, unit, category, selling price and stock-tracking status. |
| R04 | Stockkeepers can enter opening stock, receive deliveries, perform stock counts, post approved adjustments and transfer stock between shops. |
| R05 | Cashiers can open a shift, scan or search products, change quantities, record cash tender and change, and issue or reprint receipts. |
| R06 | An authorised, previously enrolled till can do cash checkout through a network outage and a restart. |
| R07 | An open till reconnects automatically, retries interrupted uploads and shows confirmed, queued and review-required transactions. |
| R08 | Managers can refund eligible sales online, reconcile cash shifts and review stock and sync exceptions. |
| R09 | Owners can filter reports by business date and shop and export sales, payments, refunds, movements and balances to CSV. |
| R10 | The system records sensitive changes and isolates every business's data, including exports and device sync. |

The initial release targets general retailers selling fixed units. Integrated Mobile Money and card processing, weighted goods, batch and expiry tracking, loyalty, customer credit and accounting integrations are later extensions. Subscription collection may be recorded by the platform operator during the pilot. A future payment integration must reconcile verified provider events independently of retail checkout. Any applicable fiscal receipt or tax obligations must be confirmed before commercial launch. The ordinary sales receipt design below is a product requirement.

## 4. Shop workflows and screens

### Owner and staff onboarding

1. Create the business and first shop. Set shop name, location, time zone, receipt details and currency.
2. Create products individually or upload a CSV. Show row-level validation errors and preview whether each row creates or updates a product. Match updates by SKU and reject duplicate barcodes within the business.
3. Post opening balances per shop with a reference. Invite staff and assign branch access.
4. Register each till online, download its initial shop data, and run a sale, receipt and reconnect test before trading.

### Checkout and returns

The cashier opens a shift with a float and adds products by barcode or search. The till calculates totals using the downloaded price and tax configuration, shows the amount due and records the amount tendered and change. Save the sale locally before printing. A printer failure offers a reprint of the same receipt, with the same reference. Clearing an unpaid basket creates no sale. A posted sale is corrected through a linked refund or reversal.

For a refund, a manager locates the synced original receipt, selects items and quantities, records the reason and chooses whether returned goods are sellable. The server locks the relevant sale lines while checking prior refunds. It posts the refund and any restock movements together. Damaged returns do not increase sellable stock. An offline sale must sync before it can be refunded. A shift close records counted cash and expected cash. If pending sales remain, the report is provisional until sync or review is complete.

### Stock management

- **Goods received** records shop, supplier or delivery reference, products, quantities, unit costs and actor. Post the stock movements as one operation.
- **Stock count** records the counted quantity and the balance revision used for comparison. Require a new review if a sale or movement changes the balance before the adjustment posts. Note offline tills when planning the count and reconcile any late-arriving sales against the count cutoff.
- **Adjustment** records signed quantity, reason, actor and approval where required. Use reason codes for damage, loss, count variance and corrections.
- **Transfer** progresses from Draft to Dispatched to Received. Dispatch removes stock from the source and records it as in transit. Receipt adds the actual accepted quantity to the destination. Record shortfalls as exceptions and resolve by return, additional receipt or authorised write-off. Each action has a unique reference and is safe to retry.
- **Low stock** compares each shop's on-hand quantity with its reorder threshold. Show negative balances separately.

| Interface | Main screens |
|---|---|
| Platform console | Businesses, plans, subscriptions, support grants, device and service health |
| Owner dashboard | Overview, shops, staff, products, billing, reports and exports |
| Branch dashboard | Stock, receiving, counts, transfers, refunds, shifts and exceptions |
| POS till | Sign-in or unlock, shift, checkout, payment, receipt, sale history and sync status |

## 5. Offline checkout and synchronisation

Offline operation means the till can record sales locally during an outage. Other tills and the cloud dashboard receive those transactions when connectivity returns. Supported tills require online enrolment, a complete local catalogue and a valid offline checkout authorisation.

### Local recording

Use a transactional local database. Each checkout commits the sale, line snapshots, tender, receipt identifier and outbox entry in one transaction. Keep a stable, randomly generated sale ID for deduplication and a device-specific receipt prefix plus an atomic sequence for printed references. Store transaction time from the till, business time zone, server receipt time after sync, staff and device identifiers, catalogue version and shift reference. Retain pending data through app restarts and upgrades. Protect the local database using device and operating-system controls. Show pending count and last successful sync, including when the network is connected but the server is unavailable.

### Sync sequence

1. On startup, reconnect and periodic checks while running, the till authenticates and attempts sync. Retry transient errors with bounded exponential backoff and jitter. Provide a manual retry control.
2. Upload queued events in device sequence, with open-shift events before dependent sales and close-shift events afterwards. A request includes event ID, sequence, event type, schema version and payload. Derive the business and shop from the authorised device.
3. For each event, the server validates its payload and commits the sale, payment, stock movements and event outcome in a database transaction. A unique business/event constraint and payload fingerprint let an identical retry return the original outcome. Reuse of an ID with different data goes to review.
4. The server returns a per-event result. The till acknowledges only durable server outcomes. A timeout after commit leaves the event queued locally, ready for safe replay. Retain the original local record and reference for support investigations.
5. Pull shop-scoped changes using a server-issued cursor and apply them with the cursor in one local transaction. A consistent snapshot and cursor allow recovery after a cursor expires. Rebuild the local stock view from the latest confirmed server balance plus local sales absent from that server snapshot. Include event inclusion information so a sale already uploaded elsewhere in the process is counted once.

| Situation | Defined outcome |
|---|---|
| Two disconnected tills sell the last unit | Accept eligible cash sales, allow a negative balance and flag the shop and product for manager reconciliation. |
| Price changes while a till is offline | Preserve the charged price from the authorised cached price configuration. Flag suspicious or unverifiable differences for review. |
| Product retired while a till is offline | Keep its historical identity and reconcile sales recorded against the prior catalogue. Remove the item from new baskets after refresh. |
| Invalid or disputed event | Preserve the event in a review queue with the reason. A manager or authorised support user resolves it through a recorded decision. |
| Staff or device is revoked during outage | Apply revocation on reconnect. Route disputed activity to review and retain eligible transactions already captured. |
| Cash captured but device is lost before sync | Use physical receipts and shift records to investigate. Cloud recovery depends on the transaction reaching the server. |

Use time-limited server-issued offline authorisations tied to tenant, branch, till and staff. The duration is a pilot decision. Require local unlock and record offline cashier identities. A disconnected device cannot receive immediate revocation. Stop accepting new checkouts when authorisation expires, keep the pending queue intact, and allow controlled submission when the device reconnects. Treat device clocks as approximate and route significant clock anomalies or events near entitlement cutoffs to review. Never clear the queue during sign-out, reinstall guidance or a plan change.

## 6. Technical architecture

**Proposed stack.** React and TypeScript for the web dashboards, React with an Electron desktop shell and SQLite for the Windows pilot tills, Node.js and TypeScript with Express for the API, and PostgreSQL for central records. Use a modular backend with accounts, billing, catalogue, inventory, POS, sync, reporting and audit modules. A desktop till is proposed for persistent offline storage and access to shop peripherals. Verify specific scanner and printer models during the pilot.

```mermaid
flowchart TD
  A["Owner and manager portal"] --> C["Retail API"]
  B["Shop till"] <--> C
  B <--> D["Local SQLite database"]
  C <--> E["Central PostgreSQL database"]
```

### Data model

| Entity | Important fields and relationships |
|---|---|
| Business, Plan, Subscription | Business identity, billing state, effective plan and branch cap. |
| Shop, Till, User, Membership | Business and branch assignments, role, device state and revocation time. |
| Category, Product, ShopProduct | Business-scoped SKU and barcode, status, unit, default price, branch override and reorder threshold. |
| StockMovement, StockBalance | Signed quantity, type, shop, product, actor, source reference and updated quantity. |
| ReceiptDelivery, StockCount, Transfer | Source and destination where relevant, status, lines and posting references. |
| Shift, Sale, SaleLine, Payment | Till and staff, timestamps, receipt number, quantity, price and tax snapshots, payment method and amounts. |
| Refund, RefundLine | Original sale and line references, quantities, amounts and disposition. |
| DeviceEvent, ChangeFeed, AuditEvent | Idempotency key and outcome, ordered shop-scoped updates, security and operational history. |

Every business-owned row carries a business identifier. Use tenant-aware foreign keys so a row cannot reference another business's shop or item. Keep a stock movement ledger and update the materialised balance within the same transaction. Recalculate balances from the ledger for internal reconciliation. Posted sales and movements are immutable. Represent money in integer pesewas and use documented rounding at checkout. Use UTC for stored server timestamps and determine reporting periods from shop-local dates. Store the till's reported time separately and define the rules for correcting anomalous business dates.

### API outline

| Route group | Responsibilities |
|---|---|
| /auth, /memberships | Online login, invitations, session management and role grants |
| /businesses, /shops, /subscriptions | Tenant administration, branches and plan limits |
| /products, /inventory | Catalogue, receiving, counts, movements, adjustments and transfers |
| /tills, /sync/bootstrap | Enrolment, credentials and initial branch snapshot |
| /sync/push, /sync/pull | Event upload and per-event outcomes, paginated changes and cursor recovery |
| /sales, /refunds, /shifts | Receipt queries, authorised returns and till reconciliation |
| /reports, /exports | Scoped views and data exports |

Use a versioned API and sync event schema. Return explicit error codes for plan cap reached, missing permissions, stale count revision and event conflict. Validate requests server-side, paginate list endpoints and distinguish retriable service errors from review-required data failures.

## 7. Reports, controls and operations

| Report | Definition |
|---|---|
| Sales summary | Gross sales, discounts, recorded taxes, refunds and net sales by shop and date. Show taxes separately and define whether each figure includes tax. Report returns by posting date and link back to the original sale. |
| Cash reconciliation | Opening float plus cash sales less cash refunds, adjusted for logged cash movements where enabled, compared with counted cash. |
| Stock position | Current confirmed balance, reorder alerts and negative balances by shop and item. |
| Stock movement | Opening balances, receipts, sales, returns, transfers and adjustments with source references. |
| Sync health | Last contact, acknowledged events, reported queue depth and unresolved exceptions per device. Display the time the till last reported these figures. |

Protect accounts with secure authentication and propose MFA for owners and platform operators. Apply branch and tenant checks to writes, reads, sync, and reporting. Encrypt traffic and protect central backups. Separate production and staging. Record changes to prices, permissions, stock, refunds and subscriptions with timestamps and actors. Restrict central access to support staff with an operational need. Logs should omit credentials and payment secrets. Provide owner-only exports and apply a documented retention and account closure policy.

Deploy API and PostgreSQL with backups, migration rehearsals and restoration drills. Monitor API errors, slow queries, database health, stale tills, sync queue age and negative stock exceptions. Publish signed till updates and preserve compatibility with supported event schema versions. Retain and migrate local pending events before replacing the till software. For replacement, sync the old device first where possible, record any outstanding transactions, revoke it, then enrol the replacement with a distinct receipt sequence.

## 8. Acceptance tests and pilot

| Test | Expected result |
|---|---|
| Concurrent shop creation at cap | Only the permitted shop is created. Existing branches continue operating. |
| Cross-business access | Another business's products, receipts, sync stream and exports are inaccessible by identifier. |
| Offline sale and restart | Sale and receipt reference persist across a restart. Stock and shift totals reflect the local sale. |
| Lost server response | Replay creates exactly one sale, payment and set of stock movements. |
| Partial upload or stale cursor | Unacknowledged events retry. A refreshed snapshot preserves pending sales without double counting. |
| Last-unit conflict | Both eligible receipts survive and the negative branch balance enters review. |
| Revoked cashier or expired offline authorisation | Online revocation applies on reconnect. Expiry blocks new offline sales and preserves the queue. |
| Concurrent refunds | Total refunded quantity cannot exceed the original sold quantity. |
| Transfer discrepancy | Dispatch and receiving can be traced and the unreceived amount remains accounted for. |
| Printer failure | The saved sale can be reprinted using the original receipt ID. |
| Subscription lapse during outage | Eligible completed sales reconcile and suspended access stops new checkout authorisations. |
| Recovery drill | A central backup restores successfully. A pending queue survives a supported till upgrade. |

Pilot with one retailer operating two shops and at least two tills at one shop. Verify enrolment, opening stock, actual peripherals, shift close and an intentional test outage. Reconcile local receipts, cloud sales, stock movements and cash counts before approving rollout. Proposed pilot targets are local cash-sale confirmation within two seconds excluding printing, zero duplicates or unexplained missing events in replay tests, and automatic upload of a 100-sale queue within two minutes of stable connectivity under the agreed test conditions.

## 9. Delivery sequence and decisions

1. **Account foundation** — tenant isolation, staff permissions, shop caps and device enrolment.
2. **Catalogue and stock** — product import, ledger, stock receipts, counts and transfers.
3. **Checkout and offline sync** — cash sales, receipt printing, shift reconciliation and replay recovery.
4. **Reporting and subscription operations** — refunds, reports, exports, entitlement lifecycle and support views.
5. **Pilot and launch** — validate hardware, run outage and recovery tests, resolve defects and agree rollout criteria.

Before commercial launch, confirm the brand and launch segment, shop caps and prices, grace period, offline authorisation duration, supported hardware and operating systems, backup and retention targets, and payment integration scope. Record pilot results against the acceptance tests and approve any changes to the proposed first-release scope.
