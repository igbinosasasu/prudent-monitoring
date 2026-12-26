# AI roadmap

None of this is built. It is how I would add AI to Prudent, based on systems I
have built before.

## The principle

AI reads, drafts and explains. Tested code calculates. A person approves. No
model output ever becomes a published figure, a verified report or a repayment
by itself.

The present design already supports this. A draft report changes nothing until
a second person verifies and publishes it, so an AI draft would wait in the
same place as a human one.

## Ideas

| Idea                 | What it does                                                                                                                                                    | Who approves                                            | What it builds on                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------- |
| Evidence reader      | Reads warehouse receipts, weighbridge tickets and invoices, and compares their tonnes and dates with the draft report. Shows the page it read each number from. | The verifier decides                                    | Evidence files in private R2, the draft's volumes, the verify step    |
| Report drafter       | Turns a field officer's voice note and photos into a draft report.                                                                                              | The analyst edits and submits it                        | Draft report versions and evidence uploads                            |
| Risk explainer       | Says in plain words why an alert opened, using the figures the alert already stores, and drafts a recommendation.                                               | An analyst approves the recommendation                  | The figures stored in each alert's details, recommendations           |
| Ask your portfolio   | An investor asks "which of my deals is most at risk?" and gets an answer that links to the records.                                                             | No one: it only reads, within the investor's own access | The access scope, open alerts, stock cover from `packages/domain`     |
| News and price watch | Flags export bans, floods or price news for the crops and regions in active deals, each with its source.                                                        | An analyst decides whether to raise a risk              | Each deal's commodity and location, the manual risk a verifier raises |
| Follow-up automation | Reminds the right person about overdue milestones, waiting reports and due repayments, by email or WhatsApp.                                                    | No one: it only reminds                                 | Milestone due dates, reports in review, principal due dates           |

## An MCP server

MCP is a standard way for AI assistants to use a system's tools.

- A small MCP server in front of the existing API, never the database.
- Read tools first: list transactions, get a transaction, list alerts, get prices.
- The assistant signs in as the user, so the same access scope applies. Investor A's assistant cannot see Investor B's deal.
- Later, one write tool that only creates drafts. No tool to verify, publish or record money.
- Every call is written to the history, marked as made through an assistant.

## Risks and how I would control them

- **Prompt injection inside an uploaded document.** Treat its text as data, and give the reader no tools.
- **Invented numbers.** Every figure must point to its source, and code recalculates it.
- **Client data.** A provider contract that forbids training on it.
- **Quality.** A fixed set of real documents with known answers, run before each model or prompt change.

## Build order

1. The evidence reader, since it saves the most verifier time and is the easiest to measure.
2. The MCP read tools.
3. The report drafter.

## My experience

I have built AI agents with retrieval over PostgreSQL and pgvector and automatic
fallback between models, and a medical scribe that turns speech into structured
clinical fields through tool calling.
