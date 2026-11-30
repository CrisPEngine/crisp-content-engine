'use client';

import { useCallback, useEffect, useState } from 'react';
import type { OverviewArticle, OverviewJob, OverviewOpportunity } from '@/lib/content/overview';
import type { buildContentOverview } from '@/lib/content/overview';

export type WorkspaceOperations = {
	userId: string;
	brandName: string;
	brandId: string;
	campaignId: string | null;
	campaignName: string | null;
	view: ReturnType<typeof buildContentOverview>;
	jobs: OverviewJob[];
	opportunities: OverviewOpportunity[];
	articles: OverviewArticle[];
};

async function loadOperations(): Promise<WorkspaceOperations> {
	const response = await fetch('/api/workspace/home', { cache: 'no-store' });
	const body = await response.json() as Partial<WorkspaceOperations> & { error?: string; brand?: { id: string; name: string } };
	if (!response.ok || !body.view || !body.brand || !body.userId) throw new Error(body.error || 'request failed');
	return {
		userId: body.userId,
		brandName: body.brand.name,
		brandId: body.brand.id,
		campaignId: body.campaignId ?? null,
		campaignName: body.campaignName ?? null,
		view: body.view,
		jobs: body.jobs ?? [],
		opportunities: body.opportunities ?? [],
		articles: body.articles ?? [],
	};
}

export function useWorkspaceOperations() {
	const [data, setData] = useState<WorkspaceOperations | null>(null);
	const [error, setError] = useState('');
	const [nonce, setNonce] = useState(0);
	const reload = useCallback(() => setNonce((value) => value + 1), []);

	useEffect(() => {
		let cancelled = false;
		loadOperations()
			.then((next) => {
				if (!cancelled) {
					setData(next);
					setError('');
				}
			})
			.catch(() => {
				if (!cancelled) setError('Workspace activity could not be loaded.');
			});
		return () => {
			cancelled = true;
		};
	}, [nonce]);

	return { data, error, reload };
}
