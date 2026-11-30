import { NextResponse } from 'next/server';
import { productionCapacity } from '@/lib/campaigns/productionPolicy';
import { buildContentOverview, type OverviewArticle, type OverviewJob, type OverviewOpportunity } from '@/lib/content/overview';
import { requireIntelligenceUser } from '@/lib/intelligence/http';
import { normaliseOperationPolicy } from '@/lib/operations/policy';
import { getSupabaseService } from '@/lib/supabaseService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CampaignRow = {
	id: string;
	name: string;
	status: 'draft' | 'active' | 'paused';
	approval_mode: 'assisted' | 'auto_draft' | 'auto_publish';
	weekly_capacity: number;
	themes: string[] | null;
	quality_policy: Record<string, unknown> | null;
};

function text(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

export async function GET() {
	try {
		const { userId } = await requireIntelligenceUser();
		const db = getSupabaseService();
		const { data: brains, error: brandError } = await db.from('brand_brains').select('id, identity').eq('user_id', userId);
		if (brandError) return NextResponse.json({ error: brandError.message }, { status: 500 });
		const brands = (brains ?? []).map((row) => ({
			id: String(row.id),
			name: text((row.identity as { name?: string } | null)?.name) || 'Workspace',
		}));
		const brand = brands.find((item) => /folian/i.test(item.name)) ?? brands[0];
		if (!brand) return NextResponse.json({ error: 'No workspace is recorded for this account.' }, { status: 404 });

		const jobColumns = 'id, opportunity_id, article_id, stage, status, note, last_error, created_at, work_type:stage_log->-1->>workType';
		const [campaignResult, opportunityResult, jobResult, articleResult] = await Promise.all([
			db.from('content_campaigns').select('id, name, status, approval_mode, weekly_capacity, themes, quality_policy').eq('user_id', userId).eq('brand_id', brand.id).order('created_at', { ascending: false }),
			db.from('content_opportunities').select('id, title, status, recommended_action').eq('user_id', userId).eq('brand_id', brand.id).order('score', { ascending: false }),
			db.from('content_production_jobs').select(jobColumns).eq('user_id', userId).eq('brand_id', brand.id).order('updated_at', { ascending: false }) as unknown as Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }>,
			db.from('articles').select('id, updated_at, title:document->>title, status:document->>status, topic:document->>topic, approval_status:document->approval->>status, publication_state:document->library->publication->>state, archived_at:document->library->>archivedAt, schedule_status:document->workspace->schedule->>status, cms_sync_state:document->workspace->cms->sync->>state, remote_status:document->workspace->cms->>remoteStatus, local_changes:document->workspace->cms->sync->>localChangesPending').eq('owner_user_id', userId).eq('brand_id', brand.id).order('updated_at', { ascending: false }),
		]);
		const failed = [campaignResult.error, opportunityResult.error, jobResult.error, articleResult.error].find(Boolean);
		if (failed) return NextResponse.json({ error: failed.message }, { status: 500 });

		const campaigns = (campaignResult.data ?? []) as CampaignRow[];
		const current = campaigns.find((item) => item.status === 'active') ?? campaigns[0] ?? null;
		const operation = current ? normaliseOperationPolicy({
			approvalMode: current.approval_mode,
			weeklyCapacity: current.weekly_capacity,
			status: current.status,
			themes: current.themes ?? [],
			stored: current.quality_policy,
		}) : null;
		const opportunities: OverviewOpportunity[] = (opportunityResult.data ?? []).map((row) => ({
			id: String(row.id),
			title: text(row.title),
			status: text(row.status),
			recommendedAction: text(row.recommended_action),
		}));
		const jobs: OverviewJob[] = (jobResult.data ?? []).map((row) => ({
			id: String(row.id),
			opportunityId: String(row.opportunity_id),
			articleId: row.article_id ? String(row.article_id) : null,
			stage: text(row.stage),
			status: text(row.status),
			note: text(row.note),
			error: row.last_error ? String(row.last_error) : null,
			workType: text(row.work_type) || undefined,
			createdAt: row.created_at ? String(row.created_at) : undefined,
		}));
		const articles: OverviewArticle[] = (articleResult.data ?? []).map((row) => {
			const schedule = text(row.schedule_status);
			const approval = text(row.approval_status);
			return {
				id: String(row.id),
				title: text(row.title) || text(row.topic) || 'Untitled article',
				status: text(row.status),
				publicationPhase: text(row.publication_state) || (schedule === 'scheduled' || schedule === 'due' ? 'scheduled' : approval === 'approved' ? 'approved' : 'ready_for_approval'),
				contentStage: row.archived_at ? 'archived' : text(row.status),
				localChangesPending: String(row.local_changes) === 'true',
				cmsState: text(row.cms_sync_state) || text(row.remote_status) || null,
				updatedAt: row.updated_at ? String(row.updated_at) : undefined,
			};
		});
		const capacity = productionCapacity(
			jobs.flatMap((job) => (job.createdAt ? [{ createdAt: job.createdAt, status: job.status }] : [])),
			Date.now(),
			operation?.weeklyMaximum ?? 0,
		);
		const view = buildContentOverview({
			paused: operation ? operation.paused : true,
			publishingEnabled: operation?.autonomousPublishingEnabled === true,
			started: capacity.started,
			remaining: capacity.remaining,
			nextSlotAt: capacity.nextSlotAt,
			weeklyMaximum: operation?.weeklyMaximum ?? 0,
			opportunities,
			jobs,
			articles,
		});
		return NextResponse.json({
			userId,
			brand,
			brands,
			campaignId: current?.id ?? null,
			campaignName: current?.name ?? null,
			approvalMode: current?.approval_mode ?? null,
			jobs,
			opportunities,
			articles,
			view,
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Request failed';
		return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 });
	}
}
