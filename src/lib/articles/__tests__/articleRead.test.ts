import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	ARTICLE_POLL_MAX_MS,
	ARTICLE_POLL_MIN_MS,
	articlePollSnapshot,
	articleProductionSummary,
	nextArticlePollDelay,
	sameArticlePollSnapshot,
} from '@/lib/articles/articleRead';
import {
	checkArticlePublication,
	createArticleBrief,
	getWorkspaceArticle,
	getWorkspaceArticleStatus,
	releaseStaleArticleJobs,
} from '@/lib/articles/workspace';
import { createMemoryOpportunityRepository, setOpportunityRepositoryForTests } from '@/lib/campaigns/repository';
import type { ProductionJob } from '@/lib/campaigns/types';
import { createMemoryDestinationStore, setDestinationStoreForTests } from '@/lib/destinations/store';
import { defaultDestinationSettings, type WebsiteDestination } from '@/lib/destinations/types';
import { setIntelligenceStoreForTests } from '@/lib/intelligence/actions';
import { createMemoryIntelligenceStore } from '@/lib/intelligence/memoryStore';
import { FOLIAN_USER_ID, folianGuardrails, folianIdentity, folianKnowledge, folianVoice } from '@/lib/intelligence/__tests__/folianFixture';
import { getNativeContentStore, setNativeContentStoreForTests, createMemoryNativeContentStore } from '@/lib/media/store';
import { publicationCheckIsFresh, rememberRemotePublication, PUBLICATION_CHECK_INTERVAL_MS } from '@/lib/publishing/reconcile';
import type { DestinationTaxonomy } from '@/lib/publishing/destinationTaxonomy';

const OTHER_USER = '00000000-0000-4000-8000-000000000099';

function taxonomy(): DestinationTaxonomy {
	return {
		destination: 'Folian',
		schemaVersion: 1,
		categoryCreationPolicy: 'closed',
		categories: [{ id: 'guides', name: 'Guides', description: 'Practical guides' }],
		contentTypes: ['guide'],
		tags: { policy: 'open' },
		tools: [],
	};
}

function destination(brandId: string, stored: DestinationTaxonomy | null): WebsiteDestination {
	const now = '2026-12-01T00:00:00.000Z';
	return {
		id: 'dest-folian',
		ownerUserId: FOLIAN_USER_ID,
		brandId,
		key: 'folian',
		provider: 'payload_content_api',
		name: 'Folian',
		baseUrl: 'https://cms.example.test',
		enabled: true,
		credentialSource: 'stored',
		settings: defaultDestinationSettings(),
		taxonomy: stored,
		taxonomySyncedAt: stored ? now : null,
		health: { status: 'unknown', checkedAt: null, message: null, latencyMs: null },
		createdAt: now,
		updatedAt: now,
	};
}

async function brand() {
	const store = createMemoryIntelligenceStore();
	setIntelligenceStoreForTests(store);
	const brain = await store.upsertBrandBrain(FOLIAN_USER_ID, 'recFolianWorkspace', {
		identity: folianIdentity,
		voice: folianVoice,
		guardrails: folianGuardrails,
		knowledge: folianKnowledge,
	});
	return { store, brain };
}

async function savedArticle() {
	const { store, brain } = await brand();
	const { article } = await createArticleBrief(FOLIAN_USER_ID, {
		brandId: brain.id,
		topic: 'How a side-effect free read should behave',
		searchIntent: 'informational',
		imageRequirements: 'none',
	});
	article.body = 'The stored draft body stays on the article and is not rewritten by a read.';
	article.updatedAt = '2026-12-01T00:00:00.000Z';
	article.workspace!.destinationId = 'dest-folian';
	article.workspace!.externalId = 'payload-1';
	article.workspace!.cms.externalId = 'payload-1';
	article.workspace!.cms.sync = {
		state: 'draft',
		remoteRevision: 2,
		localRevision: 1,
		localChangesPending: false,
		remoteChanged: false,
		checkedAt: new Date().toISOString(),
		flag: null,
	};
	article.workspace!.revision = {
		id: 'rev-1',
		number: 1,
		contentHash: 'hash',
		wordCount: 12,
		createdAt: '2026-12-01T00:00:00.000Z',
		source: 'manual',
	};
	article.versions = [{
		revisionId: 'rev-0',
		number: 0,
		body: 'An older version body that the status poll must not return.',
		createdAt: '2026-11-01T00:00:00.000Z',
		source: 'legacy',
		contentHash: 'old',
		wordCount: 9,
	}];
	await getNativeContentStore().saveArticle(article);
	return { store, brain, article };
}

async function withFetchGuard<T>(run: () => Promise<T>): Promise<T> {
	const fetches: string[] = [];
	const previous = globalThis.fetch;
	globalThis.fetch = (async (input: RequestInfo | URL) => {
		fetches.push(String(input));
		throw new Error(`unexpected external call ${String(input)}`);
	}) as typeof fetch;
	try {
		return await run();
	} finally {
		globalThis.fetch = previous;
		expect(fetches).toEqual([]);
	}
}

describe('article read', () => {
	beforeEach(() => {
		setNativeContentStoreForTests(createMemoryNativeContentStore());
		setDestinationStoreForTests(createMemoryDestinationStore());
		setOpportunityRepositoryForTests(createMemoryOpportunityRepository());
	});

	afterEach(() => {
		setIntelligenceStoreForTests(undefined);
		setNativeContentStoreForTests(undefined);
		setDestinationStoreForTests(null);
		setOpportunityRepositoryForTests(undefined);
	});

	it('reads an article without writing, releasing jobs, or calling the CMS', async () => {
		const { store, article } = await savedArticle();
		await store.enqueueJob(FOLIAN_USER_ID, {
			brandBrainId: article.brandId,
			jobType: 'article_generation',
			status: 'processing',
			payload: { articleId: article.id, brandId: article.brandId },
			maxRetries: 0,
			startedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
		});
		const content = getNativeContentStore();
		const saves: string[] = [];
		const saveArticle = content.saveArticle.bind(content);
		content.saveArticle = async (next, options) => {
			saves.push(next.id);
			return saveArticle(next, options);
		};
		const detail = await withFetchGuard(() => getWorkspaceArticle(FOLIAN_USER_ID, article.id, { includeTaxonomy: true }));
		expect(saves).toEqual([]);
		expect(detail.article.body).toBe(article.body);
		expect(detail.article.updatedAt).toBe('2026-12-01T00:00:00.000Z');
		expect(detail.article.versions[0]?.body).toContain('older version body');
		expect(detail.article.workspace?.cms.remoteStatus).toBe(article.workspace?.cms.remoteStatus);
		expect(detail.job?.status).toBe('processing');
		const stored = await content.getArticle(FOLIAN_USER_ID, article.id);
		expect(stored?.updatedAt).toBe('2026-12-01T00:00:00.000Z');
		expect(stored?.workspace?.generation.status).not.toBe('failed');
		const job = (await store.listArticleJobs(FOLIAN_USER_ID, article.id))[0];
		expect(job?.status).toBe('processing');
		await expect(getWorkspaceArticle(OTHER_USER, article.id)).rejects.toMatchObject({ code: 'article_not_found' });
		expect(await store.listArticleJobs(OTHER_USER, article.id)).toEqual([]);
	});

	it('does not rewrite a failed generation while reading', async () => {
		const { article } = await savedArticle();
		article.workspace!.generation = {
			...article.workspace!.generation,
			status: 'failed',
			error: 'The job exceeded the execution limit. Nothing partial was saved. Retry keeps this article.',
			stage: 'Failed',
			jobId: 'job-old',
			history: [],
		};
		await getNativeContentStore().saveArticle(article);
		const detail = await getWorkspaceArticle(FOLIAN_USER_ID, article.id);
		expect(detail.article.workspace?.generation.status).toBe('failed');
		expect(detail.article.workspace?.generation.history ?? []).toEqual([]);
		const stored = await getNativeContentStore().getArticle(FOLIAN_USER_ID, article.id);
		expect(stored?.workspace?.generation.status).toBe('failed');
		expect(stored?.updatedAt).toBe('2026-12-01T00:00:00.000Z');
	});

	it('classifies sources on the response without changing the stored article', async () => {
		const { article } = await savedArticle();
		article.workspace!.research = {
			status: 'approved',
			version: 1,
			updatedAt: '2026-12-01T00:00:00.000Z',
			notes: '',
			expertise: '',
			sources: [{
				id: 'source-1',
				url: 'https://example.test/guide',
				title: 'A guide',
				domain: 'example.test',
				retrievedAt: null,
				addedInVersion: 1,
				origin: 'user',
				excluded: false,
				excludedReason: null,
			}],
			items: [],
			gaps: [],
			updates: [],
			approved: null,
		};
		await getNativeContentStore().saveArticle(article);
		const detail = await getWorkspaceArticle(FOLIAN_USER_ID, article.id);
		expect(detail.article.workspace?.research?.sources[0]?.classification).toBeTruthy();
		const stored = await getNativeContentStore().getArticle(FOLIAN_USER_ID, article.id);
		expect(stored?.workspace?.research?.sources[0]?.classification).toBeUndefined();
	});

	it('returns stored taxonomy and does not fetch when none is stored', async () => {
		const { brain, article } = await savedArticle();
		const destinations = createMemoryDestinationStore();
		setDestinationStoreForTests(destinations);
		await destinations.save(destination(brain.id, null));
		const missing = await withFetchGuard(() => getWorkspaceArticle(FOLIAN_USER_ID, article.id, { includeTaxonomy: true }));
		expect(missing.taxonomy).toBeNull();
		await destinations.save(destination(brain.id, taxonomy()));
		const found = await withFetchGuard(() => getWorkspaceArticle(FOLIAN_USER_ID, article.id, { includeTaxonomy: true }));
		expect(found.taxonomy?.categories.map((category) => category.id)).toEqual(['guides']);
	});

	it('polls revision and job fields without the body or version text', async () => {
		const { article } = await savedArticle();
		const status = await getWorkspaceArticleStatus(FOLIAN_USER_ID, article.id);
		expect(status.revisionId).toBe('rev-1');
		expect(status.revisionNumber).toBe(1);
		expect(status).not.toHaveProperty('body');
		expect(status).not.toHaveProperty('versions');
		expect(JSON.stringify(status)).not.toContain('older version body');
		expect(JSON.stringify(status)).not.toContain('stored draft body');
		await expect(getWorkspaceArticleStatus(OTHER_USER, article.id)).rejects.toMatchObject({ code: 'article_not_found' });
	});

	it('releases a stale job from the tick helper and not from the read', async () => {
		const { store, article } = await savedArticle();
		await store.enqueueJob(FOLIAN_USER_ID, {
			brandBrainId: article.brandId,
			jobType: 'article_generation',
			status: 'processing',
			payload: { articleId: article.id },
			maxRetries: 0,
			startedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
		});
		await getWorkspaceArticle(FOLIAN_USER_ID, article.id);
		expect((await store.listArticleJobs(FOLIAN_USER_ID, article.id))[0]?.status).toBe('processing');
		await releaseStaleArticleJobs(FOLIAN_USER_ID);
		expect((await store.listArticleJobs(FOLIAN_USER_ID, article.id))[0]?.status).toBe('failed');
	});

	it('skips a fresh CMS check and still attempts a stale one without publishing', async () => {
		const { article } = await savedArticle();
		const checkedAt = article.workspace?.cms.sync?.checkedAt ?? '';
		expect(publicationCheckIsFresh(checkedAt, PUBLICATION_CHECK_INTERVAL_MS, Date.parse(checkedAt) + 5 * 60 * 1000)).toBe(true);
		expect(publicationCheckIsFresh(checkedAt, PUBLICATION_CHECK_INTERVAL_MS, Date.parse(checkedAt) + 20 * 60 * 1000)).toBe(false);
		const fresh = await withFetchGuard(() => rememberRemotePublication(FOLIAN_USER_ID, article.id, { minIntervalMs: PUBLICATION_CHECK_INTERVAL_MS }));
		expect(fresh).toBeNull();
		const stored = await getNativeContentStore().getArticle(FOLIAN_USER_ID, article.id);
		expect(stored?.updatedAt).toBe('2026-12-01T00:00:00.000Z');
		article.workspace!.cms.sync!.checkedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
		await getNativeContentStore().saveArticle(article);
		await expect(withFetchGuard(() => rememberRemotePublication(FOLIAN_USER_ID, article.id, { minIntervalMs: PUBLICATION_CHECK_INTERVAL_MS }))).rejects.toThrow();
		await expect(withFetchGuard(() => checkArticlePublication(FOLIAN_USER_ID, article.id))).rejects.toThrow();
		article.workspace!.cms.externalId = null;
		await getNativeContentStore().saveArticle(article);
		await expect(checkArticlePublication(FOLIAN_USER_ID, article.id)).rejects.toMatchObject({ code: 'remote_missing' });
	});

	it('summarises one production job and leaves the stage log out', async () => {
		const { article } = await savedArticle();
		const repository = createMemoryOpportunityRepository();
		setOpportunityRepositoryForTests(repository);
		const opportunity = await repository.save(FOLIAN_USER_ID, {
			brandId: article.brandId,
			campaignId: null,
			title: 'One opportunity',
			audienceProblem: 'The reader cannot tell where to start.',
			searchIntent: 'informational',
			demandClass: 'unvalidated',
			evidenceConfidence: 'none',
			score: 1,
			scoreDetail: { score: 1, confidence: 'none', components: [], promotionBlocked: false, blockReason: null },
			overlap: { decision: 'research', overlap: 0, matchedArticleId: null, matchedTitle: null, rationale: 'No stored article matches.' },
			recommendedAction: 'research',
			status: 'discovered',
			discoverySource: 'test',
			naturalKey: 'one-opportunity',
			evidence: [],
		});
		const job: ProductionJob = {
			id: 'prod-1',
			brandId: article.brandId,
			campaignId: null,
			opportunityId: opportunity.id,
			articleId: article.id,
			stage: 'draft',
			status: 'needs_attention',
			attempt: 1,
			note: 'Needs a person',
			error: null,
			costUsd: 0,
			stageLog: [{ stage: 'draft', at: '2026-12-01T00:00:00.000Z', note: 'A long stage log that the command bar must not load.' }],
			createdAt: '2026-12-01T00:00:00.000Z',
			updatedAt: '2026-12-01T00:00:00.000Z',
		};
		await repository.saveJob(FOLIAN_USER_ID, job);
		const summary = await repository.getArticleJobSummary(FOLIAN_USER_ID, article.id);
		expect(summary).toEqual({ stage: 'draft', status: 'needs_attention', opportunityId: opportunity.id });
		expect(summary).not.toHaveProperty('stageLog');
		expect(await repository.getArticleJobSummary(OTHER_USER, article.id)).toBeNull();
		const title = await repository.getOpportunityTitle(FOLIAN_USER_ID, opportunity.id);
		expect(articleProductionSummary(summary, title)).toEqual({
			job: { stage: 'draft', status: 'needs_attention', opportunityTitle: 'One opportunity' },
		});
		expect(await repository.getOpportunityTitle(OTHER_USER, opportunity.id)).toBeNull();
	});

	it('backs the poll off from 3 seconds to 10 seconds and refetches only when the snapshot changes', () => {
		expect(nextArticlePollDelay(0)).toBe(ARTICLE_POLL_MIN_MS);
		expect(nextArticlePollDelay(3_000)).toBe(5_100);
		expect(nextArticlePollDelay(5_100)).toBe(8_670);
		expect(nextArticlePollDelay(8_670)).toBe(ARTICLE_POLL_MAX_MS);
		expect(nextArticlePollDelay(10_000)).toBe(ARTICLE_POLL_MAX_MS);
		const current = articlePollSnapshot({ revisionId: 'rev-1', generationStatus: 'processing', jobStatus: 'processing' });
		expect(sameArticlePollSnapshot(current, articlePollSnapshot({ revisionId: 'rev-1', generationStatus: 'processing', jobStatus: 'processing' }))).toBe(true);
		expect(sameArticlePollSnapshot(current, articlePollSnapshot({ revisionId: 'rev-2', generationStatus: 'completed', jobStatus: 'completed' }))).toBe(false);
	});
});
