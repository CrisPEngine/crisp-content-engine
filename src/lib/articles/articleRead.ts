/** Fields the article page can poll without the document body or version history. */
export type ArticleReadStatus = {
	updatedAt: string;
	revisionId: string | null;
	revisionNumber: number | null;
	generationStatus: string | null;
	generationStage: string | null;
	revisionJobStatus: string | null;
	revisionJobStage: string | null;
};

export type ArticleStatusJob = { id: string; status: string; error: string | null };

export type ArticleStatusResponse = ArticleReadStatus & {
	job: ArticleStatusJob | null;
};

export type ArticlePollSnapshot = {
	revisionId: string | null;
	generationStatus: string | null;
	generationStage: string | null;
	revisionJobStatus: string | null;
	revisionJobStage: string | null;
	jobStatus: string | null;
	jobError: string | null;
};

export const ARTICLE_POLL_MIN_MS = 3_000;
export const ARTICLE_POLL_MAX_MS = 10_000;

/** Backs off from 3s toward 10s while a job is running and the article has not changed. */
export function nextArticlePollDelay(current: number): number {
	if (!Number.isFinite(current) || current < ARTICLE_POLL_MIN_MS) return ARTICLE_POLL_MIN_MS;
	return Math.min(ARTICLE_POLL_MAX_MS, Math.round(current * 1.7));
}

export function articlePollSnapshot(input: Partial<ArticlePollSnapshot>): ArticlePollSnapshot {
	return {
		revisionId: input.revisionId ?? null,
		generationStatus: input.generationStatus ?? null,
		generationStage: input.generationStage ?? null,
		revisionJobStatus: input.revisionJobStatus ?? null,
		revisionJobStage: input.revisionJobStage ?? null,
		jobStatus: input.jobStatus ?? null,
		jobError: input.jobError ?? null,
	};
}

export function sameArticlePollSnapshot(left: ArticlePollSnapshot, right: ArticlePollSnapshot): boolean {
	return (
		left.revisionId === right.revisionId &&
		left.generationStatus === right.generationStatus &&
		left.generationStage === right.generationStage &&
		left.revisionJobStatus === right.revisionJobStatus &&
		left.revisionJobStage === right.revisionJobStage &&
		left.jobStatus === right.jobStatus &&
		left.jobError === right.jobError
	);
}

type StatusArticle = {
	updatedAt: string;
	body?: string;
	workspace?: {
		revision?: { id?: string; number?: number } | null;
		generation?: { status?: string | null; stage?: string | null } | null;
		revisionJob?: { status?: string | null; stage?: string | null } | null;
	} | null;
};

/** Projects the stored article. Does not include the body or version text. */
export function projectArticleStatus(article: StatusArticle): ArticleReadStatus {
	const workspace = article.workspace;
	return {
		updatedAt: article.updatedAt,
		revisionId: workspace?.revision?.id ?? null,
		revisionNumber: typeof workspace?.revision?.number === 'number' ? workspace.revision.number : null,
		generationStatus: workspace?.generation?.status ?? null,
		generationStage: workspace?.generation?.stage ?? null,
		revisionJobStatus: workspace?.revisionJob?.status ?? null,
		revisionJobStage: workspace?.revisionJob?.stage ?? null,
	};
}

export function articleProductionSummary(
	job: { stage: string; status: string } | null,
	opportunityTitle: string | null,
): { job: { stage: string; status: string; opportunityTitle: string | null } | null } {
	if (!job) return { job: null };
	return { job: { stage: job.stage, status: job.status, opportunityTitle } };
}
