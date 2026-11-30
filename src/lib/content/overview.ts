export type OverviewOpportunity = { id: string; title: string; status: string; recommendedAction: string };
export type OverviewJob = { id: string; opportunityId: string; articleId: string | null; stage: string; status: string; note: string; error: string | null; workType?: string; createdAt?: string };
export type OverviewArticle = { id: string; title: string; status: string; publicationPhase?: string; contentStage?: string; localChangesPending?: boolean; cmsState?: string | null; updatedAt?: string };

export type OverviewLink = { id: string; title: string; detail: string; href: string; at?: string | null };

export function isQaRecord(title: string): boolean {
	return /\(qa\b|qa copy|\btest article\b/i.test(title);
}

export function articleIsLive(article: OverviewArticle | undefined): boolean {
	if (!article) return false;
	return article.cmsState === 'published' || article.publicationPhase === 'verified_live' || article.publicationPhase === 'published' || article.status === 'published';
}

export function approvalDetail(job: OverviewJob, article?: OverviewArticle): string {
	const live = articleIsLive(article);
	if (job.workType === 'metadata') return 'Metadata update awaiting approval. The live page stays as it is until a person approves it.';
	if (live && article?.localChangesPending) return 'Published, with local changes waiting for approval. The live page has not been updated.';
	if (live) return 'Published. A later revision is waiting for approval. The live page has not been changed by this job.';
	return 'New draft awaiting approval. Nothing has been published.';
}

export function activityDetail(article: OverviewArticle): string {
	const live = articleIsLive(article);
	if (live && article.localChangesPending) return 'Published, with local changes pending';
	if (live && (article.status === 'review' || article.publicationPhase === 'ready_for_approval')) return 'Published. A revision is in review';
	if (live) return 'Published';
	if (article.contentStage === 'optimisation') return 'Metadata proposal';
	if (article.cmsState === 'draft') return 'CMS draft';
	if (article.status === 'review') return 'Draft awaiting review';
	if (article.status === 'approved') return 'Approved, not published';
	return article.status || 'Recorded';
}

export function buildContentOverview(input: {
	paused: boolean;
	publishingEnabled: boolean;
	started: number;
	remaining: number;
	nextSlotAt: string | null;
	weeklyMaximum: number;
	indexed?: number | null;
	opportunities: OverviewOpportunity[];
	jobs: OverviewJob[];
	articles: OverviewArticle[];
}) {
	const articles = input.articles.filter((article) => !isQaRecord(article.title));
	const opportunities = input.opportunities.filter((item) => !isQaRecord(item.title));
	const approved = opportunities.filter((item) => item.status === 'approved');
	const producing = input.jobs.filter((job) => job.status === 'queued' || job.status === 'running');
	const blocked = input.jobs.filter((job) => job.status === 'needs_attention');
	const failed = input.jobs.filter((job) => job.status === 'failed');
	const awaitingJobs = input.jobs.filter((job) => job.status === 'ready_for_approval');
	const review = articles.filter((article) => article.status === 'review' || article.publicationPhase === 'ready_for_approval' || article.contentStage === 'optimisation');
	const scheduled = articles.filter((article) => article.publicationPhase === 'scheduled' || article.status === 'scheduled');
	const published = articles.filter((article) => article.cmsState === 'published' || article.publicationPhase === 'verified_live' || article.publicationPhase === 'published' || article.status === 'published');
	const coveredByJob = new Set(awaitingJobs.map((job) => job.articleId).filter((id): id is string => Boolean(id)));
	const pendingLocal = published.filter((article) => article.localChangesPending && !coveredByJob.has(article.id));
	const titleFor = (job: OverviewJob) => opportunities.find((item) => item.id === job.opportunityId)?.title ?? articles.find((article) => article.id === job.articleId)?.title ?? 'Article in production';
	const articleFor = (job: OverviewJob) => articles.find((article) => article.id === job.articleId);
	const actions: OverviewLink[] = [
		...blocked.map((job) => ({ id: `job:${job.id}:attention`, title: titleFor(job), detail: 'Editorial corrections required. A person needs to resolve this before production continues.', href: job.articleId ? `/content/articles/${job.articleId}` : '/campaigns#production' })),
		...failed.map((job) => ({ id: `decision:${job.id}:failed`, title: titleFor(job), detail: job.error || job.note || 'The job failed. It does not use a weekly slot.', href: job.articleId ? `/content/articles/${job.articleId}` : '/campaigns#production' })),
		...awaitingJobs.map((job) => ({ id: `job:${job.id}:approval`, title: titleFor(job), detail: approvalDetail(job, articleFor(job)), href: job.articleId ? `/content/articles/${job.articleId}` : '/campaigns#production' })),
		...pendingLocal.map((article) => ({ id: `article:${article.id}:local`, title: article.title, detail: 'Published, with local changes pending. The live page has not been updated.', href: `/content/articles/${article.id}` })),
	];
	const pipeline = {
		research: input.jobs.filter((job) => job.stage === 'research' && (job.status === 'queued' || job.status === 'running')).length,
		draft: input.jobs.filter((job) => (job.stage === 'draft' || job.stage === 'brief') && (job.status === 'queued' || job.status === 'running')).length,
		review: review.length,
		scheduling: scheduled.length,
		publication: published.length,
	};
	const activity = [...articles].sort((left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? '')).slice(0, 5).map((article) => ({
		id: `article:${article.id}:activity`,
		title: article.title,
		detail: activityDetail(article),
		href: `/content/articles/${article.id}`,
		at: article.updatedAt ?? null,
	}));
	return {
		campaign: {
			paused: input.paused,
			publishingEnabled: input.publishingEnabled,
			started: input.started,
			remaining: input.remaining,
			nextSlotAt: input.paused ? null : input.nextSlotAt,
			capacitySlotAt: input.nextSlotAt,
			weeklyMaximum: input.weeklyMaximum,
			state: input.paused ? 'paused' : blocked.length ? 'blocked' : 'active',
		},
		metrics: {
			approved: approved.length,
			production: producing.length,
			review: review.length,
			scheduled: scheduled.length,
			published: published.length,
			attention: actions.length,
			indexed: input.indexed ?? null,
		},
		actions: actions.slice(0, 8),
		pipeline,
		activity,
		failures: failed.map((job) => ({ id: `job:${job.id}:failed`, title: titleFor(job), detail: job.error || job.note || 'The job failed. It does not use a weekly slot.', href: job.articleId ? `/content/articles/${job.articleId}` : '/campaigns#production' })),
	};
}
