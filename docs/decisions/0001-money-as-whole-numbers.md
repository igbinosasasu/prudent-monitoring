# 1. Money as whole numbers

Status: accepted, 24 Dec 2026

## Context

Outstanding exposure, stock cover and the procurement shortfall decide what an
investor sees and when an alert opens. JavaScript numbers are binary
fractions: `0.1 + 0.2` is not `0.3`, and integers are exact only up to 2^53.
80,000 kg at ₦1,400,000 a tonne, in kobo, already reaches the trillions before
any division.

## Decision

- Money is stored and moved as whole kobo, weight as whole kilograms, rates as
  basis points (hundredths of a percent).
- What people type is read digit by digit: "1,400,000.50" naira becomes
  140000050 kobo by joining the digits, never through `parseFloat`
  (`packages/domain/src/typed-amounts.ts`).
- Every multiplication runs in `BigInt`; only the final answer returns to a
  number, with an error if it would not fit. Thresholds are compared by cross
  multiplication, so "is the shortfall at least 10%?" is asked as
  `shortfall × 10,000 ≥ threshold × planned`, with nothing rounded first.
- An outside price keeps the source's own figure (US cents) and the exchange
  rate beside it, stored as text-backed decimals; the naira figure is worked
  out when read: cents × naira-per-dollar = kobo, rounded half up.
- Repayments and the audit trail are append-only, enforced by database
  triggers. A wrong repayment is undone by a reversal row of the same amount.

## Consequences

- Figures are exact and the same in the API, the tests and the screen.
- Every caller converts at the edge, and the UI formats kobo for display.
- Changing a stored price's currency or rate never needs a data migration.

Tests: `stock-cover.test.ts` ("handles values far beyond 2^53"),
`procurement.test.ts` ("does not fire one kilogram short of the threshold"),
`market-prices.test.ts` (445.17 US dollars at 1365 is exactly 60765705 kobo),
and the ledger trigger tests in `packages/db/test`.
