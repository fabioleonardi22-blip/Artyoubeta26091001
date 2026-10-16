# Booking Lab — integration boundaries

This branch is isolated from the Artyou public site and the operational dashboard.

## Infrastructure status (checked 2026-10-16)
- The **former** `talented-radiance` lab MySQL/migrator deployments were removed; prior migration success there is historical only and **not** evidence of current E2E readiness.
- The currently accessible Railway project `genuine-liberation` in `fabioleonardi22-blip's Projects` has a distinct `artyou-booking-lab-mysql` service (MySQL 8.4, latest deployment SUCCESS) and a separate `gestionaleartyou-beta` service (branch `beta-operativa`).
- No lab migrator or verified schema/smoke-test deployment was found in that project. Presence of the lab tables and successful real MySQL booking/concurrency tests are **unverified**.
- The old lab schema expected `lab_events`, `lab_bookings`, `lab_webhooks`, `lab_refunds`, `lab_payment_intents`; **do not assume** these exist in the new lab database.
- GitHub HEAD `b20edd6e16c5dd36ba03cdb6e6dedae05b8f6b19` passed Booking Lab isolated tests, Security checks and CodeQL; these are offline CI checks, **not** provider or database E2E verification.
- PayPal Sandbox end-to-end tests and Stripe **Test** credentials/integration are not verified. The connected Stripe account is Live: never use it for testing.
- The production MySQL service and existing dashboard must remain unchanged.

## Integration order
1. Diagnose `mysql_unavailable` on the existing dashboard using the **existing** production connection; never replace its database URL with the lab database.
2. Inventory actual source-of-truth records and APIs for shows, events, WorkshoW, RIF, YEP and “Un vortice di emozioni”.
3. Create a **read-only, sanitized copy** of selected events into the lab, with a mapping of source identifiers and explicit capacity checks. Do not copy customer personal data or payment credentials.
4. Add isolated store schema and tests for products, variants, stock reservations, carts and orders; do not attach real payment providers until Sandbox verification is complete.
5. Exercise concurrent reservations, sold-out behavior, webhook signature validation, refunds and stock reconciliation.
6. Only after tests pass, plan a reviewed production migration with backup and rollback.

## Safety requirements
- Never connect the public dashboard or production APIs to `artyou_booking_lab`.
- Do not use live PayPal or Stripe credentials in the lab.
- No direct browser-to-MySQL connection.
- No real event edits, inventory updates, bookings or payment actions from this branch.
- Migrations must reject production environments and schemas.
