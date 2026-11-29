# CRISP next phase

MVP 1.0 is live. The verified baseline is tag `crisp-mvp-v1.0.0` at `011ebda6539bdaadb9bbe4543235f1d49c8679c8`. Future work branches from that tag. This document is not part of the tagged application commit.

CRISP remains the existing CCE application. Extend `content_production_jobs` and the current approval gates. Do not add a second content production engine. Do not add a third job runner. `workflow_jobs` stays the queue it already is.

A confirmed Inbox request creates an opportunity and a production job with `startProductionJob`, then advances that job with `runProductionToApproval`. That function stops at `ready_for_approval`. It does not call `scheduleCampaign`, so a paused campaign stays paused and nothing is published.

## Milestones

1. Persistent Inbox conversations and messages. A message stores text, role, and ids of articles, jobs, opportunities, or research. It does not copy article bodies.
2. A confirmed instruction creates a real production job and runs the permitted stages to the human approval gate. Status in the thread comes from the job record.
3. Versioned workflow definitions. A running job stores the definition version it started with. The executable subset compiles to the stages the current runner already has. Publish stays outside that list.
4. Configurable agents and custom agent definitions. Built-in agents stay immutable. A copy cannot grant itself publish.
5. A visual editor for those definitions: nodes, connections, assignment, validation, and execution through the existing runner.

## Migrations

Future migrations are allowed. They must be the next numbered files after `046`, additive, tested, and protected by owner row-level security on `user_id`. They are not part of MVP 1.0. MVP 1.0 has no migration.
