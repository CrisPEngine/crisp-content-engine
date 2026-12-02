import { NextResponse } from 'next/server';
import { ArticleWorkflowError, getWorkspaceArticleStatus } from '@/lib/articles/workspace';
import { requireIntelligenceUser } from '@/lib/intelligence/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

function fail(error: unknown) {
	if (error instanceof ArticleWorkflowError) {
		return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: PRIVATE });
	}
	const message = error instanceof Error ? error.message : 'Request failed';
	return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 400, headers: PRIVATE });
}

/** Job and revision fields for polling. This route does not write or call the CMS. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
	try {
		const { userId } = await requireIntelligenceUser();
		const { id } = await context.params;
		const status = await getWorkspaceArticleStatus(userId, id);
		return NextResponse.json(status, { headers: PRIVATE });
	} catch (error) {
		return fail(error);
	}
}
