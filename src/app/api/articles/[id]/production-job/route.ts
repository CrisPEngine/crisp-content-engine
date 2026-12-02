import { NextResponse } from 'next/server';
import { articleProductionSummary } from '@/lib/articles/articleRead';
import { getOpportunityRepository } from '@/lib/campaigns/repository';
import { requireIntelligenceUser } from '@/lib/intelligence/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

/** One production job for this article, for the command bar. Not the campaigns list. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
	try {
		const { userId } = await requireIntelligenceUser();
		const { id } = await context.params;
		const repository = getOpportunityRepository();
		const summary = await repository.getArticleJobSummary(userId, id);
		const opportunityTitle = summary ? await repository.getOpportunityTitle(userId, summary.opportunityId) : null;
		return NextResponse.json(articleProductionSummary(summary, opportunityTitle), { headers: PRIVATE });
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Request failed';
		return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 400, headers: PRIVATE });
	}
}
