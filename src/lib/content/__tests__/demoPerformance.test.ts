import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContentOverview } from '@/lib/content/overview';

const root = path.resolve(__dirname, '../../../..');

function read(rel: string): string {
	return readFileSync(path.join(root, rel), 'utf8');
}

describe('demo performance and tenant isolation', () => {
	it('uses native workspace records for navigation unless Airtable is explicitly requested', () => {
		const brands = read('src/app/api/brands/route.ts');
		expect(brands).toContain("source !== 'airtable'");
		expect(brands).toContain('listBrandBrains');
		expect(brands).toContain("airtable: 'not_called'");
		expect(read('src/app/(app)/dashboard/page.tsx')).not.toContain("fetch(`${siteUrl}/api/brands`");
	});

	it('loads the home summary without article bodies, opportunity evidence, or a shared client cache', () => {
		const home = read('src/app/api/workspace/home/route.ts');
		expect(home).toContain('requireIntelligenceUser');
		expect(home).not.toContain('content_opportunity_evidence');
		expect(home).toContain('work_type:stage_log->-1->>workType');
		expect(home).not.toContain("select('*')");
		expect(home).not.toContain("select('document')");
		const hook = read('src/components/command/useWorkspaceOperations.ts');
		expect(hook).toContain('cancelled');
		expect(hook).not.toContain('inflightOperations');
		expect(hook).toContain("cache: 'no-store'");
	});

	it('keeps campaign resume from enabling autonomous publishing', () => {
		const route = read('src/app/api/campaigns/route.ts');
		expect(route).toContain("action === 'resume_operation'");
		expect(route).toContain('autonomousPublishingEnabled: false');
		expect(route).toContain('Nothing was published');
		expect(read('supabase/migrations/044_content_production_jobs.sql')).toContain('UNIQUE (user_id, opportunity_id)');
	});

	it('counts awaiting decisions separately from approved opportunities', () => {
		const view = buildContentOverview({
			paused: true,
			publishingEnabled: false,
			started: 0,
			remaining: 2,
			nextSlotAt: null,
			weeklyMaximum: 2,
			opportunities: [{ id: 'approved', title: 'Approved topic', status: 'approved', recommendedAction: 'create' }],
			jobs: [{ id: 'job', opportunityId: 'approved', articleId: 'article', stage: 'approval', status: 'ready_for_approval', note: 'Waiting', error: null }],
			articles: [],
		});
		expect(view.metrics.approved).toBe(1);
		expect(view.metrics.attention).toBe(1);
		expect(view.actions).toHaveLength(1);
		expect(view.actions[0]?.detail).toMatch(/New draft awaiting approval/);
		const publishedRevision = buildContentOverview({
			paused: false,
			publishingEnabled: false,
			started: 0,
			remaining: 2,
			nextSlotAt: null,
			weeklyMaximum: 2,
			opportunities: [{ id: 'timeline', title: 'How To Organize Timelines In Fiction - Focus on Fiction', status: 'in_production', recommendedAction: 'create' }],
			jobs: [{ id: 'job-live', opportunityId: 'timeline', articleId: 'live', stage: 'approval', status: 'ready_for_approval', note: 'Waiting', error: null }],
			articles: [{ id: 'live', title: 'How To Organize Timelines In Fiction - Focus on Fiction', status: 'review', publicationPhase: 'verified_live', cmsState: 'published', updatedAt: '2026-11-20T00:00:00.000Z' }],
		});
		expect(publishedRevision.actions).toHaveLength(1);
		expect(publishedRevision.actions[0]?.detail).toMatch(/Published. A later revision/);
		expect(publishedRevision.activity[0]?.detail).toMatch(/revision is in review/);
	});
});
