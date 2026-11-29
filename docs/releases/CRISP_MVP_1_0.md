# CRISP MVP 1.0

Release date: 29 November 2026 (Asia/Dubai). Production deployment is waiting for approval. This document describes the release candidate on `feature/crisp-command-ui-overhaul`. The functional commit is `04fccadb3d86a3fabd774b0848925f499e64c9ac`. The pull request head is the candidate to preview. Do not treat a preview URL as production.

## Product positioning

CRISP is the customer-facing name of the existing CRISP Content Engine application. It is not a second product, repository, database, or deployment. The repository remains `crisp-content-engine`. Production remains the existing Vercel project and the existing Supabase database.

CRISP sits above the websites, channels, and assistants a customer already uses. It coordinates research, drafts, review, and human approval. It is not a replacement CMS.

## Product architecture

One application. One content production engine.

- Authentication and workspace ownership stay on Supabase. Brand and campaign queries filter by the signed-in user.
- Article production runs through `content_production_jobs` and `advanceProductionJob` / `runProductionToApproval`.
- `workflow_jobs` remains the existing queue for strategy, research, and generation tasks. This release does not add another runner.
- Publishing stays behind `guardedArticlePublish` and an explicit confirm. `scheduleCampaign` starts nothing while a campaign is paused, and it rejects auto-publish.
- MCP tools stay on the existing agent control plane. Credentials stay server-side.

## Implemented in this release

- CRISP Command navigation: Home, Inbox, Workflows, Agents, Intelligence, Content, Campaigns, Integrations, and Settings.
- Light and dark themes, with the choice stored in the browser.
- Home, content overview, and inbox built from recorded opportunities, production jobs, and articles.
- A read-only workflow view of a recorded production job. Earlier stages are labelled historical. The view does not edit or execute a graph.
- Inbox answers that read the stored article and job. Enter submits. Shift+Enter inserts a line. The reply is not saved, and it cannot approve or publish.
- Research records shown as source cards. Missing dates stay unknown. Source titles are stored search results, not Brand Brain facts.
- Brand navigation when Airtable is not configured, using the signed-in user's workspace records and a visible notice.
- Customer-facing labels use CRISP. Repository names, database tables, API routes, environment variables, and the production hostname are unchanged.

## Partially implemented

- Inbox can explain a record. It does not persist a conversation and it does not run a new production job from a message.
- The workflow screen shows the recorded stage sequence. It is not an editor and it does not start a run.
- The Agents page is a catalogue of capabilities already wired into the product. It is not a custom-agent builder.
- Research can be requested and confirmed into Brand Brain through the existing proposal path. Confidence scores are not invented when the record does not contain them.

## Known limitations

- Cold loads of Workflows, Inbox, and Content still wait on the brand lookup, then campaigns and articles. There is no shared client cache of that payload, because a cache could show the previous account.
- Some API and operator messages still say CCE. Those strings are internal or compatibility copy, not the product name in navigation.
- The nine regression failures that existed on production `a22094e` are fixed on this branch. See the test section.
- A second live account was not available for a same-tab account switch. The workspace payload is no longer kept in browser memory after the request finishes.

## Existing integrations

Airtable, Supabase, Payload CMS, Meta, Threads, LinkedIn, Cloudinary, and the MCP agent credential store remain as they are in production. Airtable is optional for the brand list. It is still required for the screens that read Airtable content directly.

## Security

- Unauthenticated calls to `/api/brands`, `/api/intelligence/brands`, and `/api/campaigns` return 401.
- Campaign and opportunity reads include `user_id` from the session, not from a caller-supplied owner.
- Agent image responses no longer include the generation prompt or model name.
- Threads copy longer than 500 characters is rejected at approval instead of being shortened and submitted.
- Approval image alt text uses a real title when the stored alt text is a placeholder. Instructional concepts are not promoted into alt text.

## Approval and publishing safeguards

- The Folian campaign `b916b6f3-8fde-407e-a5b5-84ba184b1e7c` stays paused.
- Approval mode stays `auto_draft`.
- Autonomous publishing stays off.
- Weekly maximum stays 2.
- This release does not approve, edit, submit, or publish a live article, and it does not resume the campaign.

## Regression tests

Compared with production `a22094ee1c5c3bb1dc373508612b3ed933d5c291`:

| Result | Production `a22094e` | This branch, before the fixes | This branch, after the fixes |
| --- | --- | --- | --- |
| The nine named failures | Failed | Failed, same assertions | Passing |
| Full Vitest suite | Same nine failures in an isolated worktree | 710 passed, 9 failed, 6 skipped | 719 passed, 0 failed, 6 skipped |

The nine failures were existing production defects, not changes introduced by the Command interface:

- Agent image responses leaked the internal prompt and model name, and stored an empty alt text.
- Article section fixtures did not read the current section heading from the prompt.
- Approval of over-long Threads copy was shortened to 500 characters and then accepted.
- The Threads generation test called Supabase even when the caller passed an in-memory store.
- Equal-score opportunities kept input order instead of earlier approval time.
- A one-off near-duplicate name was ignored unless each spelling appeared twice.
- Placeholder alt text was not replaced by the asset title.

Live integration tests that need external services stay skipped: `liveActivate`, `novelStructuralAcceptance`, and `article2ImageQa.live`. They are not part of the deterministic suite.

## Performance

Measured on the local development server during release preparation. Cold figures include compile. Production will be faster. Remaining work is listed in the next-phase note only where it is still a loading issue; the next phase itself is product work, not a performance project.

Local development server, 29 November 2026, Asia/Dubai. Document navigation time, then a reload. These are development timings, including compile, and are not production claims.

| Screen | First load | Reload |
| --- | --- | --- |
| Home | 2.9s | 2.4s |
| Inbox | 1.7s | 0.2s |
| Workflows | 1.1s | 0.3s |
| Agents | 1.3s | 0.4s |
| Brand Brain | 0.6s | 0.5s |
| Research | 2.7s | 0.7s |
| Content overview | 1.3s | 0.7s |
| Articles | 2.3s | 0.3s |
| Campaigns | 2.3s | 0.4s |
| Settings | 1.6s | 0.2s |

Home, Inbox, and Workflows were still showing their loading skeleton 0.6s after the document loaded. That skeleton is intentional. The wait is the brand lookup, then campaigns and articles. No cross-account cache was added to hide it. Production should be faster because it does not compile on request. The remaining opportunity is to shorten that data wait without storing another account's workspace in the browser.

## Deployment

- Production commit before this release: `a22094ee1c5c3bb1dc373508612b3ed933d5c291` (merge of pull request 107, 26 November 2026, 11:33 PM Asia/Dubai).
- Production deployment at that commit: GitHub deployment `8094358180`.
- This branch contains every commit on `main`. `main` has no commits that are missing here.
- Preview: the Vercel preview for the release candidate, created by the existing GitHub integration. Do not create a new Vercel project.
- Do not merge or deploy until the release is approved.

## Rollback

1. Do not deploy if the Folian campaign is not still paused with autonomous publishing off.
2. If the production deployment of this release is unhealthy, redeploy the previous production deployment `8094358180` / commit `a22094e` through the existing Vercel project.
3. This release adds no database migration. Rolling back the deployment does not require a schema rollback.
4. After rollback, confirm the Folian campaign is still paused and that no article was published during the attempt.

## Technical debt

- Inbox replies are not stored.
- Workflow definitions are not stored. The canvas cannot be edited.
- Custom agents are not stored.
- `/api/articles` and `/api/campaigns` dominate cold navigation.
- Customer-facing copy is CRISP. Some API errors and engineering docs still say CCE on purpose.

## Next development

See [CRISP_NEXT_PHASE.md](./CRISP_NEXT_PHASE.md). None of that work is in this release.
