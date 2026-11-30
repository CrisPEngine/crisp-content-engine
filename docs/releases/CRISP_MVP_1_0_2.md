# CRISP MVP 1.0.2 — Campaign and Demo Readiness

MVP 1.0.1 remains tagged at `crisp-mvp-v1.0.1` on `e3516dd5810ecc6c7c698831a3401274cea1be39`. Production deployment `8166907841` completed at 5:20 PM Asia/Dubai on 30 November 2026.

## Campaign screen

The weekly field was initialising at 3 and the name field was blank because both were form defaults for creating a campaign, not the saved record. The saved Folian campaign is “Folian update pilot”, paused, weekly maximum 2, approval mode auto-draft, autonomous publishing off. Publishing days 2 and 4 are Tuesday and Thursday. Sunday is 0.

The screen now has Overview, Opportunities, Production, Approvals, and Settings. Overview loads a summary without opportunity evidence. Evidence loads when Opportunities is opened. Settings start from the saved values and say when an edit is unsaved. Only Resume or Pause is shown. Publishing stays a separate permission.

## Article status

“How To Organize Timelines In Fiction - Focus on Fiction” is already verified live. Its production job is waiting for approval of a later revision, and that job has no metadata marker. Home now says the article is published and a revision is waiting. It does not treat that as a new unpublished draft.

“how to continue a fiction scene with AI without contradicting earlier chapters” is live and has local changes plus an approval job. “ChatGPT for Novel Writing” exists twice: one published article, and a separate metadata proposal waiting for approval. Neither was approved or published by this release.

## Tests

Vitest: 723 passed, 0 failed, 6 external live checks skipped. The production build completed.

Rollback for this release, until it is deployed, is production deployment `8166907841`.
