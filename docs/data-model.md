# Data model

Every relation below comes from the Drizzle schema in `packages/db/src/schema`.
Only the key fields are shown. Money is whole kobo and volume whole kilograms,
both stored as `bigint`.

```mermaid
erDiagram
  organisations |o--o{ user : "has people"
  organisations ||--o{ transactions : "is investee of"
  organisations ||--o{ investments : "is investor in"
  commodities ||--o{ transactions : "is traded in"
  commodities ||--o{ market_prices : "is priced by"
  transactions ||--o{ investments : "is funded by"
  transactions ||--o{ milestones : "plans"
  transactions ||--o{ monitoring_reports : "is visited in"
  transactions ||--o{ risk_alerts : "raises"
  transactions |o--o{ audit_events : "is recorded in"
  investments ||--o{ repayments : "is repaid by"
  repayments |o--o| repayments : "reverses"
  monitoring_reports ||--o{ report_versions : "has"
  report_versions ||--o{ evidence : "is backed by"
  report_versions ||--o{ report_milestones : "marks done"
  milestones ||--o{ report_milestones : "is marked in"
  report_versions |o--o{ risk_alerts : "triggers"
  risk_alerts ||--o{ recommendations : "answered by"
  user ||--o{ report_versions : "authors or verifies"
  user ||--o{ evidence : "uploads"
  user ||--o{ repayments : "records"
  user |o--o{ risk_alerts : "raises or closes by hand"
  user ||--o{ recommendations : "creates or completes"
  user |o--o{ audit_events : "acts in"

  organisations {
    uuid id PK
    enum kind "investor or investee"
    text name
  }
  user {
    text id PK
    enum role
    uuid organisation_id FK "null for Prudent staff"
  }
  commodities {
    uuid id PK
    text slug
    int stale_after_days
  }
  transactions {
    uuid id PK
    text reference "PRU-0001"
    uuid investee_id FK
    uuid commodity_id FK
    bigint planned_volume_kg
    int shortfall_threshold_bps
    enum status
  }
  investments {
    uuid id PK
    uuid transaction_id FK
    uuid investor_id FK
    bigint principal_kobo
    timestamptz closed_at
  }
  repayments {
    uuid id PK
    uuid investment_id FK
    bigint amount_kobo
    uuid reverses_id FK
  }
  milestones {
    uuid id PK
    uuid transaction_id FK
    date due_on
  }
  monitoring_reports {
    uuid id PK
    uuid transaction_id FK
    date visited_on
  }
  report_versions {
    uuid id PK
    uuid report_id FK
    int version
    enum status
    bigint procured_volume_kg
    text author_id FK
    text verifier_id FK
  }
  report_milestones {
    uuid report_version_id FK
    uuid milestone_id FK
    date completed_on
  }
  evidence {
    uuid id PK
    uuid report_version_id FK
    text storage_key
    text sha256
  }
  risk_alerts {
    uuid id PK
    uuid transaction_id FK
    enum kind
    enum status
    jsonb details
  }
  recommendations {
    uuid id PK
    uuid alert_id FK
    enum responsible_party
    enum status
  }
  market_prices {
    uuid id PK
    uuid commodity_id FK
    bigint amount_minor
    enum origin "live, recorded or simulated"
  }
  exchange_rates {
    uuid id PK
    char base
    char quote
    numeric rate
  }
  audit_events {
    uuid id PK
    text actor_id FK "null for the system"
    text action
    uuid transaction_id FK
  }
```

## What each table holds

- **organisations**: investors and investees. Its own table because people and deals point at it, and the kind is checked in every foreign key.
- **user**: one row per person, with a role. Better Auth owns it, with `session`, `account` and `verification`, which are left out above.
- **commodities**: what is traded and where its price comes from. Shared by deals and prices.
- **transactions**: one trade Prudent monitors: investee, commodity, planned volume, prices and threshold.
- **investments**: one investor's principal in one deal. Its own table because a deal can have several investors.
- **repayments**: money back on one investment. Append-only, so a mistake is a reversal row.
- **milestones**: the planned steps of a deal, in order, with due dates.
- **monitoring_reports**: one site visit, with its title and date. The findings are in versions.
- **report_versions**: what a report says at each version, and where it is in the workflow. A correction is a new version, so the old one stays readable.
- **report_milestones**: which milestones a version marks done, and when. It joins the two.
- **evidence**: files behind a version, with their SHA-256. The files sit in private R2.
- **risk_alerts**: an alert opened by a rule or by a verifier, with the figures that opened it.
- **recommendations**: what to do about an alert, who acts and by when.
- **market_prices**: one price per commodity, date and source, marked live, recorded or simulated.
- **exchange_rates**: the naira rate by date and source, kept apart because one rate converts every dollar price.
- **audit_events**: who did what and when. Append-only.

## Rules the database enforces by itself

1. **Ledgers only grow.** The `repayments_no_update_or_delete` and `audit_events_no_update_or_delete` triggers, and their `_no_truncate` twins, run `reject_ledger_change()` and refuse any edit or delete.
2. **A submitted report is fixed.** The `report_versions_lock_submitted` trigger refuses any change to findings, volumes or author once a version leaves draft. Only the workflow fields move.
3. **The author never verifies.** The `report_versions_verifier_not_author` check refuses a row whose verifier is its author.
4. **One published version per report.** The `report_versions_one_published` partial unique index allows only one row with status `published` for each report.
5. **One open alert per breach.** The `risk_alerts_one_open_per_breach` partial unique index allows only one open alert per deal, kind and milestone, so a rule run twice updates its alert instead of adding one.

Two rules stay in the service instead. A repayment is not above what is
outstanding, checked under a row lock on the transaction. A report's
milestones belong to its own transaction.
