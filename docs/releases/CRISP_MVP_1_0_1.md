# CRISP MVP 1.0.1 — Performance and Demo Readiness

This release keeps the CRISP MVP 1.0 tag `crisp-mvp-v1.0.0` at `011ebda6539bdaadb9bbe4543235f1d49c8679c8`. It does not replace that record.

## What changed

- Home, Inbox, Workflows, and the content overview load one authenticated workspace summary. That request reads native campaign, opportunity, job, and article-card rows together. It does not load article bodies, research documents, opportunity evidence, or production stage logs.
- Article lists read the fields the list needs. Opening an article still loads the full record.
- `/api/brands` uses native workspace records when they exist. Airtable is called only when `source=airtable` is requested, or when the account has no native workspace and Airtable is configured.
- The dashboard no longer waits on `/api/brands` or the content queue before rendering Home.
- The shared in-flight workspace promise is gone. Each screen load fetches again, and a request that finishes after the screen unmounts does not paint.
- The Home greeting is “Good afternoon. Here’s what’s happening with Folian.” Campaign status is a badge and a Resume or Pause control. Resume uses the existing campaign action and keeps autonomous publishing off.
- Awaiting attention counts blocked jobs, failed jobs, approval requests, and published articles with local changes. Approved opportunities stay on their own card.

## Measured before this release

Production document loads on 29 November 2026, signed in at `https://app.crispdigital.io`:

| Screen | First load | Reload |
| --- | ---: | ---: |
| Home | 3.7s | 3.3s |
| Inbox | 0.6s | 0.4s |
| Workflows | 0.6s | 0.3s |
| Agents | 0.7s | 0.7s |
| Brand Brain | 0.6s | 0.5s |
| Research | 0.5s | 0.4s |
| Content | 1.0s | 0.3s |
| Articles | 0.6s | 0.3s |
| Campaigns | 0.9s | 0.3s |
| Settings | 0.5s | 0.1s |

Database reads for the Folian workspace, measured before the release shipped: loading 26 full article documents took 1210 ms. The same 26 article cards took 199 ms. The parallel summary (campaign, 32 opportunities, 4 jobs, 26 article cards) took 408 ms.

No new database index was added. The existing owner and brand indexes already cover these reads. The cost was payload size and the Airtable wait, not a missing index.

## Tests

Vitest: 723 passed, 0 failed, 6 external live checks skipped. The production build completed.

## Known limits

The workflow canvas is a view of recorded work. The agent catalogue is not a custom-agent builder. Inbox is a list of records, not a persistent conversation. Metadata-proposal articles are classified by status on list screens because the list query does not read the article body.

## Deployment

Verified in production as deployment `8166907841`, commit `e3516dd5810ecc6c7c698831a3401274cea1be39`, completed at 5:20 PM Asia/Dubai on 30 November 2026. Tag `crisp-mvp-v1.0.1` points at that commit. Rollback is deployment `8150504182` (`cd85002845dedda601e1379f7b343d5fb73323db`).
