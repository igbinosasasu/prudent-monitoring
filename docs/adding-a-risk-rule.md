# Adding a risk rule

A rule is a pure function in `packages/domain` that looks at a transaction's
published figures and its price and says whether a breach exists. The API runs
every rule after a report is published, after a price refresh, when it starts
and every hour, and opens or resolves alerts to match. A new rule needs no
change to that machinery.

The worked example is `price_below_plan`: today's price is 10% or more below
the projected selling price. These are the files it touches, in the order to
change them.

## 1. The rule, in the domain

1. `packages/domain/src/deal-insight.ts`: the check itself, `priceBelowPlan`,
   and its threshold, `PRICE_BELOW_PLAN_BPS = 1_000`. It compares by cross
   multiplication in `BigInt`, so 10% is exact.
2. `packages/domain/src/index.ts`: export the function and the threshold.
3. `packages/domain/src/risk-alerts.ts`: add `"price_below_plan"` to
   `RISK_ALERT_KINDS`, and add its details to `RiskAlertDetails`: the
   projected price, the procurement price and the price used. These details
   are stored with the alert as JSON.
4. `packages/domain/src/risk-assessment.ts`:
   - `RiskInput`: add any figure the rule needs. This rule reads
     `projectedSaleKoboPerTonne` and `procurementKoboPerTonne`.
   - `riskBreaches`: push the breach when the rule fires.
   - `alertSeverity`: a warning, critical once the price is also below the
     procurement price. The `switch` is exhaustive, so the typecheck fails
     until the new kind has a severity.
   - `breachKey`: nothing to add here. One open alert per kind per transaction
     is the default; only `milestone_overdue` keys by milestone.

## 2. The database

5. `pnpm db:generate` writes the migration that adds the value to the
   Postgres enum. `packages/db/src/schema/enums.ts` builds `risk_alert_kind`
   from `RISK_ALERT_KINDS`, so the schema itself needs no edit. For this rule
   it wrote `packages/db/drizzle/0008_insight_alerts.sql`
   (`ALTER TYPE "public"."risk_alert_kind" ADD VALUE 'price_below_plan'`) and
   its snapshot in `packages/db/drizzle/meta`. Read the SQL before committing.

## 3. The API

6. `apps/api/src/risks/risks.service.ts`: where the `riskBreaches` input is
   built, pass the new figures from the terms. Further down, the switch that
   turns stored details into what a page shows adds `belowPlanBps`, how far
   below plan the price is.
7. `apps/api/src/risks/risk.types.ts`: add the kind to `AlertKind` and its
   reply shape to the alert figures union.
8. `pnpm generate:api`: regenerates `apps/api/swagger.json` and the client in
   `packages/api-client`. Commit both; CI fails if they drift.

## 4. The screen

9. `apps/web/features/risks/alert-list.tsx`:
   - `alertSentence`: the sentence on the alert card, "Today's price, ... per
     tonne, is 11% below the projected selling price of ...".
   - `RULE_TITLES`: the card title, "Price below plan".
   - `numbersOf`: the figure tiles under the sentence.
   - `RULES_IN_WORDS`: the line above every alert list that names each rule.
10. `apps/web/features/portfolio/home-charts.tsx`: `ALERT_KINDS`, the label in
    the "alerts by kind" chart on the home pages.
11. `apps/web/features/portfolio/activity-sentence.ts`: `ALERT_KINDS`, the
    words in the activity trail, "the price below plan".

## 5. Tests

12. `packages/domain/src/deal-insight.spec.ts`: "fires at exactly 10% below
    the projected price, not at 9.99%".
13. `packages/domain/src/risk-assessment.spec.ts`, "price below plan": fires
    at the threshold, needs both prices, and the severity rule.
14. `packages/domain/src/risk-alerts.spec.ts`: the list of kinds.
15. `apps/api/test/market.int-spec.ts`: publishing Horizon at the IMF price
    opens the alert with `belowPlanBps: 1_103`, and "a recovered price
    resolves the price alert and leaves a manual risk open".

## 6. The documents

16. `README.md` and `docs/technical-overview.md`, where they list the rules.

Run `pnpm typecheck` after step 4: every exhaustive `switch` and every
`Record` keyed by kind names the places still missing the new rule. The one
exception is `activity-sentence.ts`, which is keyed by plain text: check it by
hand, or the trail says "a broken rule".
