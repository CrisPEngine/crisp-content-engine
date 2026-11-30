'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ContentCampaign, ContentOpportunity, DemandClass, EvidenceConfidence, OpportunityAction, OpportunityStatus, ProductionJob, ProviderAvailability } from '@/lib/campaigns/types';
import { queuePage } from '@/lib/campaigns/queue';
import { opportunityKind, presentOpportunity } from '@/lib/campaigns/presentation';
import { productionCapacity, productionHoldReason } from '@/lib/campaigns/productionPolicy';
import { formatPublishingDays } from '@/lib/operations/autopilot';
import { approvalDetail, articleIsLive } from '@/lib/content/overview';

type Section = 'overview' | 'opportunities' | 'production' | 'approvals' | 'settings';
const SECTIONS: Array<{ id: Section; label: string; hash: string }> = [
	{ id: 'overview', label: 'Overview', hash: '#overview' },
	{ id: 'opportunities', label: 'Opportunities', hash: '#approved' },
	{ id: 'production', label: 'Production', hash: '#production' },
	{ id: 'approvals', label: 'Approvals', hash: '#approvals' },
	{ id: 'settings', label: 'Settings', hash: '#operations' },
];
const WEEKDAY_NUMBERS = [0, 1, 2, 3, 4, 5, 6];

function initialSection(): Section {
	if (typeof window === 'undefined') return 'overview';
	return SECTIONS.find((item) => item.hash === window.location.hash)?.id ?? 'overview';
}

type Brand = { id: string; name: string };
type Queue = {
	opportunities: ContentOpportunity[];
	campaigns: ContentCampaign[];
	jobs: ProductionJob[];
	providers: ProviderAvailability[];
	operations?: {
		mode: string;
		paused: boolean;
		autonomousPublishingEnabled: boolean;
		weeklyMaximum: number;
		maxConcurrentJobs?: number;
		maxCostUsdPerArticle: number;
		planned?: number;
		discovered: number;
		inProduction: number;
		lastRun?: { at: string | null; ok: boolean | null; error: string | null; processed: number | null } | null;
		awaitingApproval: number;
		attention: number;
		label?: string;
		publishingDays?: number[];
		publishingTimezone?: string | null;
		indexingMonitoring?: boolean;
		minimumScore?: number;
		costUsd: number;
		themes: string[];
		signals: Array<{ title: string; kind: string; reason: string }>;
	};
};

const DEMAND_LABEL = {
	observed: 'Observed demand',
	inferred: 'Inferred demand',
	strategic: 'Strategic suggestion',
	unvalidated: 'Unvalidated idea',
} as const;

export default function CampaignsPage() {
	const [brands, setBrands] = useState<Brand[]>([]);
	const [brandId, setBrandId] = useState('');
	const [queue, setQueue] = useState<Queue | null>(null);
	const [error, setError] = useState('');
	const [notice, setNotice] = useState('');
	const [pending, setPending] = useState('');
	const [topic, setTopic] = useState('');
	const [title, setTitle] = useState('');
	const [problem, setProblem] = useState('');
	const [section, setSection] = useState<Section>(initialSection);
	const [evidenceLoaded, setEvidenceLoaded] = useState(false);
	const [newCampaignName, setNewCampaignName] = useState('');
	const [capacity, setCapacity] = useState<number | null>(null);
	const [budget, setBudget] = useState<number | null>(null);
	const [publishingDays, setPublishingDays] = useState('');
	const [publishingTimezone, setPublishingTimezone] = useState('');
	const [minimumScore, setMinimumScore] = useState<number | null>(null);
	const [indexingMonitoring, setIndexingMonitoring] = useState(false);
	const [openId, setOpenId] = useState<string | null>(null);
	const [q, setQ] = useState('');
	const [demand, setDemand] = useState<DemandClass | ''>('');
	const [actionFilter, setActionFilter] = useState<OpportunityAction | ''>('');
	const [statusFilter, setStatusFilter] = useState<OpportunityStatus | 'active' | ''>('active');
	const [lane, setLane] = useState<'all' | 'new' | 'refresh'>('all');
	const [confidence, setConfidence] = useState<EvidenceConfidence | ''>('');
	const [sort, setSort] = useState<'score' | 'updated' | 'title'>('score');
	const [page, setPage] = useState(1);
	const [selected, setSelected] = useState<string[]>([]);
	const [from, setFrom] = useState('');
	const [to, setTo] = useState('');
	const [board, setBoard] = useState<Array<{ id: string; title: string; publicationPhase?: string; publicationError?: string | null; status: string; localChangesPending?: boolean; cmsState?: string | null }>>([]);
	const [connection, setConnection] = useState<{
		searchConsole?: { state?: string; property?: string | null; retrievedAt?: string | null; error?: string | null; queryCount?: number; pageCount?: number };
		analytics?: { state?: string; property?: string | null; retrievedAt?: string | null; error?: string | null; keyEvents?: string | null; organic?: { sessions?: number | null } | null };
	} | null>(null);

	const load = useCallback(async (id: string, scope: 'summary' | 'full' = 'summary') => {
		if (!id) return;
		setPending('load');
		setError('');
		const [response, articles] = await Promise.all([
			fetch(`/api/campaigns?brandId=${encodeURIComponent(id)}${scope === 'summary' ? '&scope=summary' : ''}`),
			fetch(`/api/articles?brandId=${encodeURIComponent(id)}&pageSize=50&view=all`),
		]);
		const body = await response.json();
		setPending('');
		if (!response.ok) {
			setError(body.error ?? 'The opportunity queue could not be loaded.');
			return;
		}
		const next = body as Queue;
		setQueue(next);
		setEvidenceLoaded(scope === 'full');
		const operation = next.operations;
		if (operation) {
			setCapacity(operation.weeklyMaximum);
			setBudget(operation.maxCostUsdPerArticle);
			setPublishingDays((operation.publishingDays ?? []).join(','));
			setPublishingTimezone(operation.publishingTimezone ?? '');
			setMinimumScore(typeof operation.minimumScore === 'number' ? operation.minimumScore : null);
			setIndexingMonitoring(operation.indexingMonitoring === true);
		}
		const listed = await articles.json();
		setBoard(Array.isArray(listed.articles) ? listed.articles : []);
	}, []);

	useEffect(() => {
		fetch('/api/intelligence/brands')
			.then((response) => response.json())
			.then((body: { brands?: Brand[] }) => {
				const rows = body.brands ?? [];
				setBrands(rows);
				const folian = rows.find((brand) => /folian/i.test(brand.name));
				setBrandId(folian?.id ?? rows[0]?.id ?? '');
			})
			.catch(() => setError('Brands could not be loaded.'));
	}, []);

	useEffect(() => {
		if (brandId) void load(brandId, 'summary');
	}, [brandId, load]);

	function showSection(next: Section) {
		setSection(next);
		const hash = SECTIONS.find((item) => item.id === next)?.hash ?? '#overview';
		window.history.replaceState(null, '', hash);
		if (next === 'opportunities' && brandId && !evidenceLoaded) void load(brandId, 'full');
	}

	async function post(action: string, extra: Record<string, unknown>, pendingLabel: string, success: string) {
		setPending(pendingLabel);
		setError('');
		setNotice('');
		const response = await fetch('/api/campaigns', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action, brandId, ...extra }),
		});
		const body = await response.json();
		setPending('');
		if (!response.ok) {
			setError(body.error ?? 'That action failed. Nothing was published.');
			return;
		}
		setNotice(success);
		if (action === 'test_analytics') setConnection(body.test ?? null);
		await load(brandId, evidenceLoaded ? 'full' : 'summary');
	}

	function providerLabel(state: string): string {
		if (state === 'connected') return 'Connected';
		if (state === 'error') return 'Error';
		if (state === 'available') return 'Available';
		return 'Unavailable';
	}

	const busy = pending !== '';
	const currentCampaign = (queue?.campaigns ?? []).find((item) => item.status === 'active') ?? queue?.campaigns?.[0] ?? null;
	const paused = queue?.operations?.paused ?? currentCampaign?.status !== 'active';
	const usage = queue?.operations ? productionCapacity(queue.jobs ?? [], Date.now(), queue.operations.weeklyMaximum) : null;
	const publishedCount = board.filter((article) => articleIsLive(article)).length;
	const savedDays = (queue?.operations?.publishingDays ?? []).join(',');
	const savedScore = typeof queue?.operations?.minimumScore === 'number' ? queue.operations.minimumScore : null;
	const settingsDirty = Boolean(queue?.operations && capacity !== null && budget !== null && (
		capacity !== queue.operations.weeklyMaximum
		|| budget !== queue.operations.maxCostUsdPerArticle
		|| publishingDays !== savedDays
		|| publishingTimezone !== (queue.operations.publishingTimezone ?? '')
		|| minimumScore !== savedScore
		|| indexingMonitoring !== (queue.operations.indexingMonitoring === true)
	));
	const selectedDays = publishingDays.split(/[\s,]+/).map((day) => Number(day)).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
	const decisions = board.flatMap((article) => {
		const job = (queue?.jobs ?? []).find((item) => item.articleId === article.id && (item.status === 'ready_for_approval' || item.status === 'needs_attention' || item.status === 'failed'));
		if (!job && !article.localChangesPending && article.status !== 'review') return [];
		const detail = job
			? approvalDetail(job, article)
			: article.localChangesPending
				? 'Published, with local changes pending. The live page has not been updated.'
				: 'Draft awaiting review. Nothing has been published.';
		return [{ id: article.id, title: article.title, detail }];
	});
	function toggleDay(day: number) {
		const next = selectedDays.includes(day) ? selectedDays.filter((item) => item !== day) : [...selectedDays, day].sort((left, right) => left - right);
		setPublishingDays(next.join(','));
	}
	function confirmCampaign(action: 'pause_operation' | 'resume_operation') {
		if (!currentCampaign) return;
		const message = action === 'resume_operation'
			? `Resume ${currentCampaign.name}? New work can start. Publishing stays off.`
			: `Pause ${currentCampaign.name}? Work already recorded stays in place. Nothing is published.`;
		if (!window.confirm(message)) return;
		void post(action, { campaignId: currentCampaign.id }, currentCampaign.id, action === 'resume_operation' ? 'Campaign resumed. Publishing stays off.' : 'Campaign paused. Nothing was published.');
	}
	return (
		<div className="mx-auto max-w-6xl space-y-6 p-4">
			<header>
				<p className="text-sm font-medium text-text-soft">Campaigns</p>
				<h1 className="text-[1.75rem] font-semibold">{currentCampaign?.name ?? 'Campaigns'}</h1>
				<p className="text-base text-text-soft">{brands.find((brand) => brand.id === brandId)?.name ?? 'Workspace'} · This page does not publish.</p>
				<nav className="mt-3 flex flex-wrap gap-2 text-sm" aria-label="Campaign sections">
					{SECTIONS.map((item) => (
						<button key={item.id} className="btn" type="button" aria-pressed={section === item.id} onClick={() => showSection(item.id)}>{item.label}</button>
					))}
				</nav>
			</header>
			<label className="block text-sm">
				Brand
				<select className="input mt-1" value={brandId} onChange={(event) => setBrandId(event.target.value)}>
					{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
				</select>
			</label>
			<div aria-live="polite">
				{error ? <p className="card border-danger/60 p-3 text-sm" role="alert">{error}</p> : null}
				{notice ? <p className="card p-3 text-sm" role="status">{notice}</p> : null}
			</div>
			{section === 'overview' && queue?.operations && usage ? (
				<section className="space-y-4">
					<div className="flex flex-wrap items-center gap-2">
						<span className="card px-3 py-1 text-sm">{paused ? 'Paused' : 'Active'}</span>
						<span className="card px-3 py-1 text-sm">{queue.operations.autonomousPublishingEnabled ? 'Autonomous publishing on' : 'Publishing requires approval'}</span>
						{currentCampaign ? (
							<button className="btn" type="button" disabled={busy} onClick={() => confirmCampaign(paused ? 'resume_operation' : 'pause_operation')}>
								{paused ? 'Resume campaign' : 'Pause campaign'}
							</button>
						) : null}
					</div>
					<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
						<p className="card p-4"><span className="block text-sm text-text-soft">Weekly target</span><span className="text-2xl font-semibold">{usage.started} of {queue.operations.weeklyMaximum}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Approved opportunities</span><span className="text-2xl font-semibold">{queue.operations.planned ?? 0}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Running jobs</span><span className="text-2xl font-semibold">{queue.operations.inProduction}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Blocked jobs</span><span className="text-2xl font-semibold">{queue.operations.attention}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Outstanding approvals</span><span className="text-2xl font-semibold">{queue.operations.awaitingApproval}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Published articles</span><span className="text-2xl font-semibold">{publishedCount}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Next execution</span><span className="text-base font-medium">{paused ? 'Paused. Nothing is scheduled.' : usage.nextSlotAt ? new Date(usage.nextSlotAt).toLocaleString() : 'A production slot is open.'}</span></p>
						<p className="card p-4"><span className="block text-sm text-text-soft">Publishing days</span><span className="text-base font-medium">{formatPublishingDays(queue.operations.publishingDays)}{queue.operations.publishingTimezone ? ` · ${queue.operations.publishingTimezone}` : ''}</span></p>
					</div>
					<p className="text-sm text-text-soft">{productionHoldReason({ paused, remaining: usage.remaining, concurrent: queue.operations.inProduction, maxConcurrent: queue.operations.maxConcurrentJobs ?? 1, nextSlotAt: usage.nextSlotAt })} Production jobs are the same records shown in Workflows and Inbox.</p>
				</section>
			) : null}
			{section === 'opportunities' ? <section className="card space-y-3 p-4 text-sm">
				<h2 className="font-medium">Find evidence for an opportunity</h2>
				<div className="flex flex-wrap gap-2">
					<input className="input min-w-0 flex-1" value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Topic or query" aria-label="Topic or query" />
					<button className="btn border-primary bg-primary/15" type="button" disabled={busy || !topic.trim()} onClick={() => void post('discover', { source: 'search', topic }, 'search', 'Search results were saved as inferred coverage. No keyword volume was added.')}>{pending === 'search' ? 'Searching…' : 'Search the public web'}</button>
					<button className="btn" type="button" disabled={busy || !topic.trim()} onClick={() => void post('discover', { source: 'community', topic }, 'community', 'Public discussion links were saved. No demand volume was added.')}>{pending === 'community' ? 'Searching discussions…' : 'Search public discussions'}</button>
					<button className="btn" type="button" disabled={busy} onClick={() => void post('discover', { source: 'search_console' }, 'gsc', 'Search Console queries were saved as observed demand.')}>{pending === 'gsc' ? 'Reading Search Console…' : 'Read Search Console'}</button>
					<button className="btn" type="button" disabled={busy} onClick={() => void post('discover', { source: 'themes' }, 'themes', 'Approved themes were saved as strategic suggestions, not as measured demand.')}>{pending === 'themes' ? 'Reading themes…' : 'Use approved themes'}</button>
					<button className="btn" type="button" disabled={busy} onClick={() => void post('discover', { source: 'market' }, 'market', 'External research was saved as inferred demand. No keyword volume was added.')}>{pending === 'market' ? 'Researching the market…' : 'Research beyond Search Console'}</button>
				</div>
			</section> : null}
			{section === 'settings' && currentCampaign && capacity !== null && budget !== null ? (
			<section id="operations" className="card space-y-4 p-4 text-sm">
				<h2 className="font-medium">Settings for {currentCampaign.name}</h2>
				<p className="text-text-soft">{settingsDirty ? 'These fields have unsaved edits.' : 'These fields match the saved campaign.'} Saving does not publish, and it does not change whether the campaign is paused.</p>
				<p><span className="text-text-soft">Saved status. </span>{paused ? 'Paused' : 'Active'} · approval before drafting · autonomous publishing off · {currentCampaign.weeklyCapacity} articles a week on the campaign record, {queue?.operations?.weeklyMaximum} in the saved schedule.</p>
				<label className="block">Articles to start each week
					<input className="input mt-1 w-28" type="number" min={0} max={14} value={capacity} onChange={(event) => setCapacity(Number(event.target.value))} aria-label="Weekly production maximum" />
					<span className="mt-1 block text-text-soft">Saved value: {queue?.operations?.weeklyMaximum}. This limits new production. It does not publish articles.</span>
				</label>
				<label className="block">Model budget per article
					<input className="input mt-1 w-28" type="number" min={0.1} max={5} step={0.1} value={budget} onChange={(event) => setBudget(Number(event.target.value))} aria-label="Maximum model budget per article" />
					<span className="mt-1 block text-text-soft">The most model spend allowed while producing one article. Saved value: ${queue?.operations?.maxCostUsdPerArticle}.</span>
				</label>
				<fieldset>
					<legend>Publishing days</legend>
					<p className="text-text-soft">Sunday is day 0. Saved days: {formatPublishingDays(queue?.operations?.publishingDays)}. Publishing still requires a separate approval.</p>
					<div className="mt-2 flex flex-wrap gap-2">
						{WEEKDAY_NUMBERS.map((day) => (
							<button key={day} className="btn" type="button" aria-pressed={selectedDays.includes(day)} onClick={() => toggleDay(day)}>{formatPublishingDays([day])}</button>
						))}
					</div>
				</fieldset>
				<label className="block">Timezone
					<input className="input mt-1 w-48" value={publishingTimezone} onChange={(event) => setPublishingTimezone(event.target.value)} aria-label="Publishing timezone" placeholder="Asia/Dubai" />
				</label>
				<label className="block">Minimum opportunity score
					<input className="input mt-1 w-28" type="number" min={0} max={1} step={0.05} value={minimumScore ?? ''} onChange={(event) => setMinimumScore(event.target.value === '' ? null : Number(event.target.value))} aria-label="Minimum opportunity score" />
					<span className="mt-1 block text-text-soft">{savedScore === null ? 'No minimum is saved. The field above is empty until you choose one.' : `Saved value: ${savedScore}. Opportunities below this score are not selected.`}</span>
				</label>
				<label className="flex items-center gap-2"><input type="checkbox" checked={indexingMonitoring} onChange={(event) => setIndexingMonitoring(event.target.checked)} /> Monitor whether published pages appear in Search Console. A sitemap listing is not treated as indexed.</label>
				{queue?.operations?.themes?.length ? <p>Themes used for selection: {queue.operations.themes.join(', ')}</p> : null}
				<div className="flex flex-wrap gap-2">
					<button className="btn" type="button" disabled={busy} onClick={() => confirmCampaign(paused ? 'resume_operation' : 'pause_operation')}>{paused ? 'Resume campaign' : 'Pause campaign'}</button>
					<button
						className="btn-primary"
						type="button"
						disabled={busy || !settingsDirty}
						onClick={() => void post('update_operation', {
							campaignId: currentCampaign.id,
							weeklyMaximum: capacity,
							maxCostUsdPerArticle: budget,
							publishingDays: selectedDays,
							publishingTimezone,
							minimumScore,
							indexingMonitoring,
						}, currentCampaign.id, 'Schedule and limits saved. Publishing stays off.')}
					>
						{pending === currentCampaign.id ? 'Saving…' : 'Save settings'}
					</button>
				</div>
				<details>
					<summary className="cursor-pointer text-link">Advanced diagnostics</summary>
					<div className="mt-3 space-y-3">
						<p>Approval mode {currentCampaign.approvalMode.replaceAll('_', ' ')}. Worker last ran {queue?.operations?.lastRun?.at ? new Date(queue.operations.lastRun.at).toLocaleString() : 'with no recorded time'}.</p>
						{(queue?.providers ?? []).map((provider) => (
							<p key={provider.id}>{provider.label}: {providerLabel(provider.state)}{provider.property ? ` · ${provider.property}` : ''}</p>
						))}
						<button className="btn" type="button" disabled={busy || !brandId} onClick={() => void post('test_analytics', {}, 'test', 'Connection test finished. No opportunities or articles were created.')}>{pending === 'test' ? 'Testing connection…' : 'Run read-only connection test'}</button>
						{connection ? <p>Search Console {connection.searchConsole?.state ?? 'unknown'} · Analytics {connection.analytics?.state ?? 'unknown'}</p> : null}
						<button className="btn" type="button" disabled={busy} onClick={() => void post('apply_pilot', { campaignId: currentCampaign.id }, currentCampaign.id, 'Folian pilot saved and paused. Nothing was published.')}>Apply the stored Folian pilot preset</button>
						<div className="flex flex-wrap gap-2">
							<input className="input" value={newCampaignName} onChange={(event) => setNewCampaignName(event.target.value)} placeholder="Name for an additional campaign" aria-label="New campaign name" />
							<button className="btn" type="button" disabled={busy || !newCampaignName.trim() || capacity === null} onClick={() => void post('create_campaign', { name: newCampaignName, weeklyCapacity: capacity, approvalMode: 'auto_draft', objective: 'Validate opportunities before drafting.', audience: 'The brand audience' }, 'campaign', 'Additional campaign saved. Publishing remains manual.')}>Save additional campaign</button>
						</div>
					</div>
				</details>
			</section>
			) : null}
			{section === 'approvals' ? (
			<section id="approvals" className="card space-y-3 p-4 text-sm">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="font-medium">Approvals</h2>
					<a className="btn" href="/inbox">Open in the inbox</a>
				</div>
				<p className="text-text-soft">Published articles stay published. Opening one does not approve or publish a change.</p>
				{decisions.map((item) => (
					<article key={item.id} className="flex flex-col gap-2 border-t border-edge pt-3 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<h3 className="font-medium">{item.title}</h3>
							<p className="text-text-soft">{item.detail}</p>
						</div>
						<a className="btn-primary w-fit" href={`/content/articles/${item.id}`}>Review article</a>
					</article>
				))}
				{decisions.length === 0 ? <p className="text-text-soft">Nothing is waiting for a person.</p> : null}
			</section>
			) : null}
			{section === 'opportunities' ? <section className="space-y-3">
				<h2 className="font-medium">Record an idea without pretending it is demand</h2>
				<div className="flex flex-wrap gap-2">
					<input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title" aria-label="Opportunity title" />
					<input className="input min-w-0 flex-1" value={problem} onChange={(event) => setProblem(event.target.value)} placeholder="Audience problem" aria-label="Audience problem" />
					<button className="btn" type="button" disabled={busy || !title.trim() || !problem.trim()} onClick={() => void post('record', { title, audienceProblem: problem, demandClass: 'unvalidated' }, 'record', 'Saved as an unvalidated idea. It cannot be approved until it has evidence.')}>{pending === 'record' ? 'Saving…' : 'Save unvalidated idea'}</button>
				</div>
			</section> : null}
			{section === 'production' ? <section id="production" className="card space-y-3 p-4 text-sm">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="font-medium">Production jobs</h2>
					<a className="btn" href="/workflows">Inspect on the workflow canvas</a>
				</div>
				<p className="text-text-soft">A job prepares work. It does not publish the site. {queue?.operations?.paused ? 'The campaign is paused, so new work is not starting.' : ''}</p>
				{(queue?.jobs ?? []).map((job) => (
					<article key={job.id} className="grid gap-2 border-t border-edge pt-3 md:grid-cols-[1.4fr_0.8fr_auto] md:items-center">
						<div>
							<p className="font-medium">{job.stage.replaceAll('_', ' ')} · {job.status.replaceAll('_', ' ')}</p>
							<p className="text-text-soft">{job.note.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, 'this article')}</p>
							{job.error ? <p role="alert">{job.error}</p> : null}
						</div>
						<p className="text-text-soft">Attempt {job.attempt} · ${job.costUsd.toFixed(4)}</p>
						<div className="flex flex-wrap gap-2">
							{job.articleId ? <a className="btn" href={`/content/articles/${job.articleId}`}>Open article</a> : null}
							<a className="btn" href="/workflows">View workflow</a>
							<button className="btn" type="button" disabled={busy || job.status === 'ready_for_approval' || job.status === 'paused'} onClick={() => void post('advance_production', { jobId: job.id }, job.id, 'The next production stage ran. Nothing was published.')}>{pending === job.id ? 'Running stage…' : 'Run next stage'}</button>
						</div>
					</article>
				))}
				{queue && queue.jobs.length === 0 ? <p className="text-text-soft">No production jobs are running. {queue.operations?.paused ? 'The campaign is paused.' : ''}</p> : null}
			</section> : null}
			{pending === 'load' ? <p className="text-sm">Loading…</p> : null}
			{section === 'opportunities' ? <OpportunityTable
				rows={(queue?.opportunities ?? []).filter((row) => lane === 'all' || opportunityKind(row, board.filter((article) => article.publicationPhase === 'verified_live' || article.publicationPhase === 'published' || article.status === 'published').map((article) => article.title)) === lane)}
				jobs={queue?.jobs ?? []}
				paused={queue?.operations?.paused ?? queue?.campaigns?.[0]?.status === 'paused'}
				lane={lane}
				onLane={setLane}
				q={q}
				demand={demand}
				actionFilter={actionFilter}
				statusFilter={statusFilter}
				confidence={confidence}
				sort={sort}
				page={page}
				from={from}
				to={to}
				selected={selected}
				openId={openId}
				busy={busy}
				onQ={setQ}
				onDemand={setDemand}
				onActionFilter={setActionFilter}
				onStatus={setStatusFilter}
				onConfidence={setConfidence}
				onSort={setSort}
				onPage={setPage}
				onFrom={setFrom}
				onTo={setTo}
				onSelected={setSelected}
				onOpen={setOpenId}
				onDecide={(id, status) => void post('decide', { id, status }, id, status === 'archived' ? 'Archived. The evidence was kept.' : 'Updated. Nothing was published.')}
				onBulkArchive={() => void post('archive_ids', { ids: selected }, 'archive', `Archived ${selected.length} opportunities. Evidence was kept.`).then(() => setSelected([]))}
			/> : null}
		</div>
	);
}

function OpportunityTable(props: {
	rows: ContentOpportunity[];
	jobs: ProductionJob[];
	paused: boolean;
	lane: 'all' | 'new' | 'refresh';
	onLane: (value: 'all' | 'new' | 'refresh') => void;
	q: string;
	demand: DemandClass | '';
	actionFilter: OpportunityAction | '';
	statusFilter: OpportunityStatus | 'active' | '';
	confidence: EvidenceConfidence | '';
	sort: 'score' | 'updated' | 'title';
	page: number;
	from: string;
	to: string;
	selected: string[];
	openId: string | null;
	busy: boolean;
	onQ: (value: string) => void;
	onDemand: (value: DemandClass | '') => void;
	onActionFilter: (value: OpportunityAction | '') => void;
	onStatus: (value: OpportunityStatus | 'active' | '') => void;
	onConfidence: (value: EvidenceConfidence | '') => void;
	onSort: (value: 'score' | 'updated' | 'title') => void;
	onPage: (value: number) => void;
	onFrom: (value: string) => void;
	onTo: (value: string) => void;
	onSelected: (value: string[]) => void;
	onOpen: (value: string | null) => void;
	onDecide: (id: string, status: OpportunityStatus) => void;
	onBulkArchive: () => void;
}) {
	const result = queuePage(props.rows, {
		q: props.q,
		demand: props.demand,
		action: props.actionFilter,
		status: props.statusFilter,
		confidence: props.confidence,
		sort: props.sort,
		page: props.page,
		from: props.from ? new Date(props.from).toISOString() : '',
		to: props.to ? new Date(props.to).toISOString() : '',
	});
	const counts = props.rows.reduce<Record<string, number>>((acc, row) => {
		acc[row.status] = (acc[row.status] ?? 0) + 1;
		return acc;
	}, {});
	const open = props.rows.find((row) => row.id === props.openId) ?? null;
	const history = open ? props.jobs.filter((job) => job.opportunityId === open.id) : [];
	function toggle(id: string) {
		props.onSelected(props.selected.includes(id) ? props.selected.filter((item) => item !== id) : [...props.selected, id]);
	}
	return (
		<section id="approved" className="space-y-3">
			<div className="flex flex-wrap gap-2 text-sm">
				<button className="btn" type="button" aria-pressed={props.lane === 'all'} onClick={() => props.onLane('all')}>All opportunities</button>
				<button className="btn" type="button" aria-pressed={props.lane === 'new'} onClick={() => props.onLane('new')}>New article opportunities</button>
				<button className="btn" type="button" aria-pressed={props.lane === 'refresh'} onClick={() => props.onLane('refresh')}>Existing article improvements</button>
			</div>
			<div className="grid grid-cols-2 gap-2 md:grid-cols-4">
				{['discovered', 'needs_research', 'approved', 'archived'].map((status) => (
					<article key={status} className="card p-3 text-sm">
						<p className="text-text-dim">{status.replaceAll('_', ' ')}</p>
						<p className="text-xl font-semibold">{counts[status] ?? 0}</p>
					</article>
				))}
			</div>
			<div className="grid gap-2 md:grid-cols-4">
				<input className="input md:col-span-2" value={props.q} onChange={(event) => { props.onQ(event.target.value); props.onPage(1); }} placeholder="Search opportunities" aria-label="Search opportunities" />
				<select className="input" value={props.demand} onChange={(event) => props.onDemand(event.target.value as DemandClass | '')} aria-label="Evidence classification">
					<option value="">All evidence</option>
					<option value="observed">Observed</option>
					<option value="inferred">Inferred</option>
					<option value="strategic">Strategic</option>
					<option value="unvalidated">Unvalidated</option>
				</select>
				<select className="input" value={props.actionFilter} onChange={(event) => props.onActionFilter(event.target.value as OpportunityAction | '')} aria-label="Recommended action">
					<option value="">All actions</option>
					<option value="create">Create</option>
					<option value="update">Update</option>
					<option value="research">Research</option>
					<option value="reject">Reject</option>
				</select>
				<select className="input" value={props.statusFilter} onChange={(event) => props.onStatus(event.target.value as OpportunityStatus | 'active')} aria-label="Status">
					<option value="active">Active</option>
					<option value="discovered">Discovered</option>
					<option value="needs_research">Needs research</option>
					<option value="approved">Approved</option>
					<option value="deferred">Deferred</option>
					<option value="rejected">Rejected</option>
					<option value="in_production">In production</option>
					<option value="archived">Archived</option>
				</select>
				<select className="input" value={props.confidence} onChange={(event) => props.onConfidence(event.target.value as EvidenceConfidence | '')} aria-label="Confidence">
					<option value="">All confidence</option>
					<option value="high">High</option>
					<option value="medium">Medium</option>
					<option value="low">Low</option>
					<option value="none">None</option>
				</select>
				<input className="input" type="date" value={props.from} onChange={(event) => props.onFrom(event.target.value)} aria-label="Discovered from" />
				<input className="input" type="date" value={props.to} onChange={(event) => props.onTo(event.target.value)} aria-label="Discovered to" />
				<select className="input" value={props.sort} onChange={(event) => props.onSort(event.target.value as 'score' | 'updated' | 'title')} aria-label="Sort">
					<option value="score">Score</option>
					<option value="updated">Last updated</option>
					<option value="title">Title</option>
				</select>
			</div>
			<div className="flex flex-wrap items-center gap-2 text-sm">
				<button className="btn" type="button" disabled={props.busy || props.selected.length === 0} onClick={props.onBulkArchive}>Archive {props.selected.length} selected</button>
				<span className="text-text-soft">{result.total} shown · page {result.page} of {result.pages}</span>
			</div>
			<div className="card overflow-x-auto">
				<table className="w-full text-left text-sm">
					<thead className="text-text-soft">
						<tr>
							<th className="p-2"></th>
							<th className="p-2">Opportunity</th>
							<th className="p-2">Source</th>
							<th className="p-2">Evidence</th>
							<th className="p-2">Score</th>
							<th className="p-2">Confidence</th>
							<th className="p-2">Action</th>
							<th className="p-2">What happens next</th>
							<th className="p-2">Updated</th>
						</tr>
					</thead>
					<tbody>
						{result.rows.map((row) => {
							const job = props.jobs.find((item) => item.opportunityId === row.id) ?? null;
							const view = presentOpportunity({ opportunity: row, job, campaignPaused: props.paused });
							return (
							<tr key={row.id} className="border-t border-edge/40">
								<td className="p-2"><input type="checkbox" checked={props.selected.includes(row.id)} onChange={() => toggle(row.id)} aria-label={`Select ${row.title}`} /></td>
								<td className="p-2">{job?.articleId ? <a className="underline" href={`/content/articles/${job.articleId}`}>{row.title}</a> : <button className="text-left font-medium text-accent underline" type="button" onClick={() => props.onOpen(props.openId === row.id ? null : row.id)}>{row.title}</button>}</td>
								<td className="p-2">{row.discoverySource}</td>
								<td className="p-2">{DEMAND_LABEL[row.demandClass]}</td>
								<td className="p-2">{row.score}</td>
								<td className="p-2">{row.evidenceConfidence}</td>
								<td className="p-2">{row.recommendedAction === 'update' ? 'Improve existing article' : row.recommendedAction}</td>
								<td className="p-2"><span className="font-medium">{view.label}</span>{view.stage ? ` · ${view.stage}` : ''}<span className="block text-text-soft">{view.next}</span></td>
								<td className="p-2 whitespace-nowrap">{new Date(row.updatedAt).toLocaleDateString()}</td>
							</tr>
							);
						})}
					</tbody>
				</table>
				{result.total === 0 ? <p className="p-3 text-sm text-text-soft">No opportunities match these filters.</p> : null}
			</div>
			<div className="flex gap-2">
				<button className="btn" type="button" disabled={result.page <= 1} onClick={() => props.onPage(result.page - 1)}>Previous</button>
				<button className="btn" type="button" disabled={result.page >= result.pages} onClick={() => props.onPage(result.page + 1)}>Next</button>
			</div>
			{open ? (
				<aside className="card space-y-2 p-4 text-sm">
					<h2 className="font-medium">{open.title}</h2>
					<p><span className="text-text-dim">Audience problem. </span>{open.audienceProblem}</p>
					<p><span className="text-text-dim">Search intent. </span>{open.searchIntent || 'Not classified'}</p>
					<p><span className="text-text-dim">Proposed angle. </span>{open.title}</p>
					<p><span className="text-text-dim">Overlap. </span>{open.overlap.rationale}</p>
					<p><span className="text-text-dim">Recommendation. </span>{open.recommendedAction}{open.scoreDetail.blockReason ? `. ${open.scoreDetail.blockReason}` : ''}</p>
					{open.scoreDetail.components.map((component) => <p key={component.key}><span className="text-text-dim">{component.key}. </span>{component.rationale}</p>)}
					{open.evidence.map((evidence) => (
						<p key={evidence.id}>
							{evidence.url ? <a className="underline" href={evidence.url}>{evidence.url}</a> : 'No URL'}
							{evidence.metrics ? ` · ${evidence.metrics.impressions} impressions · CTR ${(evidence.metrics.ctr * 100).toFixed(2)}% · position ${evidence.metrics.position.toFixed(1)}${evidence.metrics.scope ? ` · ${evidence.metrics.scope}` : ''}` : ''}
							<span className="block text-text-soft">{evidence.excerpt}</span>
						</p>
					))}
					{history.length ? history.map((job) => <p key={job.id}>Production {job.stage} · {job.status.replaceAll('_', ' ')} · ${job.costUsd.toFixed(4)} · {job.note}{job.articleId ? <> · <a className="underline" href={`/content/articles/${job.articleId}`}>Open the article</a></> : null}</p>) : <p className="text-text-soft">No production job yet. {presentOpportunity({ opportunity: open, campaignPaused: props.paused }).next}</p>}
					<div className="flex flex-wrap gap-2">
						<button className="btn" type="button" disabled={props.busy} onClick={() => props.onDecide(open.id, 'approved')}>Approve</button>
						<button className="btn" type="button" disabled={props.busy} onClick={() => props.onDecide(open.id, 'rejected')}>Reject</button>
						<button className="btn" type="button" disabled={props.busy} onClick={() => props.onDecide(open.id, 'deferred')}>Defer</button>
						<button className="btn" type="button" disabled={props.busy} onClick={() => props.onDecide(open.id, 'needs_research')}>Request research</button>
						<button className="btn" type="button" disabled={props.busy} onClick={() => props.onDecide(open.id, 'archived')}>Archive</button>
					</div>
				</aside>
			) : null}
		</section>
	);
}
