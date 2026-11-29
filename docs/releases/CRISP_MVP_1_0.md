# CRISP MVP 1.0

Release date: 29 November 2026 (Asia/Dubai). This release is live.

The verified production application commit is `011ebda6539bdaadb9bbe4543235f1d49c8679c8`, tag `crisp-mvp-v1.0.0`. That commit is the merge of pull request 108. The approved release candidate inside it is `984b0b5a23ae2cb50dedba8420d00302ccc5ae40`. Production deployment `8150396606` completed at 11:44 PM Asia/Dubai. The public URL is https://app.crispdigital.io.

This documentation update is a later commit. It is not the tagged application commit.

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

Two measurements, taken on 29 November 2026, Asia/Dubai. The first is the local development server and includes compile time. The second is https://app.crispdigital.io after deployment `8150396606`, signed in, from document navigation timing. A reload is a second full document load.

| Screen | Local first load | Local reload | Production first load | Production reload |
| --- | ---: | ---: | ---: | ---: |
| Home | 2.9s | 2.4s | 3.7s | 3.3s |
| Inbox | 1.7s | 0.2s | 0.6s | 0.4s |
| Workflows | 1.1s | 0.3s | 0.6s | 0.3s |
| Agents | 1.3s | 0.4s | 0.7s | 0.7s |
| Brand Brain | 0.6s | 0.5s | 0.6s | 0.5s |
| Research | 2.7s | 0.7s | 0.5s | 0.4s |
| Content overview | 1.3s | 0.7s | 1.0s | 0.3s |
| Articles | 2.3s | 0.3s | 0.6s | 0.3s |
| Campaigns | 2.3s | 0.4s | 0.9s | 0.3s |
| Settings | 1.6s | 0.2s | 0.5s | 0.1s |

Home is the slowest production document load. The loading skeleton stays until the brand lookup, then campaigns and articles, return. No cross-account cache was added. Shortening that wait without storing another account's workspace is remaining work.

## Deployment

- Pull request: https://github.com/CrisPEngine/crisp-content-engine/pull/108, merged 11:42 PM Asia/Dubai, 29 November 2026.
- Production application commit: `011ebda6539bdaadb9bbe4543235f1d49c8679c8`.
- Tag: `crisp-mvp-v1.0.0`.
- GitHub release: https://github.com/CrisPEngine/crisp-content-engine/releases/tag/crisp-mvp-v1.0.0.
- Production deployment: `8150396606`, success, 11:44 PM Asia/Dubai.
- Production URL: https://app.crispdigital.io.
- Preview that was accepted: https://crisp-content-engine-hrr1ns64c-chris-projects-2d550b76.vercel.app, deployment `8150144389`, commit `984b0b5a23ae2cb50dedba8420d00302ccc5ae40`.
- Previous production, kept for rollback: deployment `8094358180`, commit `a22094ee1c5c3bb1dc373508612b3ed933d5c291`.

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
