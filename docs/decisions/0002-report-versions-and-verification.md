# 2. Report versions and verification

Status: accepted, 24 Dec 2026

## Context

The brief separates draft monitoring records from verified, published ones.
Unverified information must not change performance figures or reach
investors, and published records need a traceable history of creation,
verification and amendment.

## Decision

- A monitoring report is a series of versions. Each version moves draft, in
  review, verified, published, and later superseded when an amendment is
  published. Only published versions feed figures, milestone completions and
  alerts; a superseded version stays readable but no longer counts.
- Four eyes: the author writes and submits; a Prudent verifier who did not
  write the version verifies, sends back with a note, and publishes. One pure
  function, `reportPermissions` in `packages/domain`, decides every action and
  the sentence explaining a refusal. The API answers 403 when someone else may
  act and 409 when nobody may at this stage, and the page shows the same
  sentence beside the disabled button.
- The database holds the line too: CHECK constraints tie each status to its
  verifier and timestamps, partial unique indexes allow one published and one
  unfinished version per report, and triggers freeze a version's content and
  evidence once it leaves draft.
- Publishing previews its effect first (figures before and after, alerts that
  would open or close) through the same function that evaluates risks.
  Publishing and a change to the terms take the same row lock, and a terms
  change after verification refuses the publication.

## Consequences

- Investors and investees see only what a second person checked.
- A mistake in a published report is corrected by an amendment, which shows
  who wrote it, who verified it and why.
- Sending back or amending costs a new verification round; that is intended.

Tests: `report-workflow.spec.ts`, the "submitted reports" database tests, and
`reports.int-spec.ts` ("refuses an author who verifies or publishes their own
version, even as a verifier", "never lets a change to the terms and a
publication at the same moment both pass"). `report-review.spec.ts` checks
the same rule in the browser.
