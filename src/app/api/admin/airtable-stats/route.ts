import { NextResponse } from 'next/server';
import { getApiCallStats } from '@/lib/airtable/client';
import { isPlatformSuperAdmin } from '@/lib/auth/platformAdmin';
import { jsonError, requireIntelligenceUser } from '@/lib/intelligence/http';

/**
 * GET /api/admin/airtable-stats
 * Returns API call statistics for tracking reduction.
 * Session must belong to a platform admin. Identity is never taken from the query string.
 */
export async function GET(request: Request) {
	try {
		const { userId } = await requireIntelligenceUser();
		if (!(await isPlatformSuperAdmin(userId))) {
			return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
		}

		const { searchParams } = new URL(request.url);
		const endpoint = searchParams.get('endpoint');

		const stats = getApiCallStats(endpoint || undefined);

		return NextResponse.json({
			stats,
			message: endpoint 
				? `Stats for ${endpoint}` 
				: 'Overall stats (use ?endpoint=/api/brands to filter)',
		});
	} catch (error: unknown) {
		const parsed = jsonError(error);
		if (parsed.status === 401 || parsed.status === 403) {
			return NextResponse.json(parsed.body, { status: parsed.status });
		}
		console.error('Error getting Airtable stats:', error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : 'Failed to get stats' },
			{ status: 500 }
		);
	}
}
