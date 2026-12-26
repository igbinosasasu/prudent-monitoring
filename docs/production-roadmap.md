# Production roadmap

This is a plan. None of it is built. It is how I would take the MVP to a
product that real money depends on.

## First, for the people who use it

- **Email alerts.** An investor should not have to sign in to learn that an
  alert opened or a report was published. Send an email for each, with a link
  to the page, and a daily summary for those who prefer it.
- **A licensed price feed.** Sesame and lithium are simulated today, and IMF
  data may not be reused commercially without permission. Buy a feed that
  covers every commodity Prudent monitors, and show failed fetches on a page.
- **Account management.** Invitations instead of seeded accounts, password
  reset, multi-factor sign-in, and an admin page for roles and organisations.
- **PDF previews inside the page.** Photos already open in a viewer, and PDFs
  open in a new tab.

## Code changes before a second API instance

Today the API runs as one instance, and three things assume it.

- **Limits in Redis.** The sign-in and per-person limits are counted in
  memory, so each instance would keep its own count.
- **Scheduled jobs in a queue.** The hourly risk check and the price refresh
  run inside the API. A Postgres advisory lock already stops two instances
  running them at once, but a job runner gives retries, history and alerts on
  failure.
- **One summary query for the portfolio.** The portfolio route reads each
  transaction in turn: fine for tens, slow for thousands.

## Target on AWS

| Part           | Choice                                                               | Reason                                                                                      |
| -------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| API            | Containers on ECS Fargate behind an Application Load Balancer        | Long-running servers like today, scaled by count, no hosts to patch                         |
| Database       | RDS PostgreSQL across two availability zones, point-in-time recovery | Survives losing a zone, and any minute of the last weeks can be restored                    |
| Cache          | ElastiCache for Redis                                                | The shared store for request limits and the job queue                                       |
| Evidence       | S3 with versioning and Object Lock                                   | A file cannot be overwritten or deleted, even by an administrator, for the retention period |
| Secrets        | Secrets Manager                                                      | Rotated secrets, read by the task at start, never in the repository                         |
| Edge           | AWS WAF on the load balancer                                         | Blocks common attacks and abusive addresses before they reach the API                       |
| Monitoring     | CloudWatch for logs and metrics, Sentry for errors                   | Someone is told when the API fails, not only the log                                        |
| Infrastructure | Terraform for all of it                                              | Every environment is reviewed code, repeatable, with preview environments for each change   |

The web app can stay on Vercel or move to CloudFront, and evidence would move
from R2 to S3 with a one-off copy.

## Kubernetes: not yet

One API and one web app do not need a cluster. ECS gives containers, scaling
and rolling deploys without a team to run Kubernetes. What would change my
mind: several services with different scaling needs, such as a price ingester,
a report renderer and the API, and a team able to run the cluster.

## Tamper evidence

Investors trust Prudent's records today because they trust Prudent. To let
them check instead, I would publish a fingerprint (a SHA-256 of the report
version and its evidence hashes) of each published report to a public ledger
when it is published. An investor could then recompute the fingerprint from
what they see and confirm that the report has not been changed since, without
trusting Prudent's database.

What it cannot prove: that the report was true. It proves a record has not
been altered after publication, not that the visit happened or the tonnes were
there. That still rests on Prudent's independence, its four-eyes review and
its evidence.

## Also needed

- Backups with a restore drill, and migration review in CI.
- Load tests, an external security review and an accessibility audit.
- A written incident process: who is paged, and how investors are told.

## Smaller gaps

These are known today, with the fix I would make for each.

- A failed price refresh shows only in the API log. Show the last attempt and
  its error on the Prices page.
- A recommendation can be completed but not edited or deleted, and a recorded
  price cannot be edited, only followed by a newer one. Add an edit that keeps
  the old value in the audit trail.
- "Raise a risk" lists reports whose newest version is published, so a report
  with an amendment in progress drops out until it is published again. Offer
  its last published version instead.
- The price-below-plan rule compares with the projected selling price in the
  terms; it does not know when the stock will actually be sold. Add an expected
  sale date to the terms.
- A failed sign-in is not audited. Record it, with the address.
- A completed transaction cannot be reopened, and a manual risk on it stays
  open until a verifier closes it.
- An evidence photo's 64px preview fetches the whole file, up to 4 MB. Store a
  small preview on upload.
- The phone sheet closes with Escape, its button or a tap outside, but not a
  swipe down.
