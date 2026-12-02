'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { StatusBadge, toneForStatus } from '@/components/command/StatusBadge';
import { presentArticleHeadline } from '@/lib/command/status';

type JobMatch = { stage: string; status: string; opportunityTitle: string | null };

export function ArticleCommandBar({
	articleId,
	approval,
	published,
	submittedToCms,
	decisionCount,
	onAttention,
}: {
	articleId: string;
	approval: string;
	published: boolean;
	submittedToCms: boolean;
	decisionCount: number;
	onAttention?: (needsAttention: boolean) => void;
}) {
	const [job, setJob] = useState<JobMatch | null>(null);
	const attentionRef = useRef(onAttention);
	attentionRef.current = onAttention;

	useEffect(() => {
		let cancelled = false;
		fetch(`/api/articles/${encodeURIComponent(articleId)}/production-job`, { cache: 'no-store' })
			.then((response) => response.json())
			.then((body: { job?: { stage: string; status: string; opportunityTitle: string | null } | null }) => {
				if (cancelled) return;
				const match = body.job;
				if (!match) {
					attentionRef.current?.(false);
					return;
				}
				setJob({ stage: match.stage, status: match.status, opportunityTitle: match.opportunityTitle });
				attentionRef.current?.(match.status === 'needs_attention');
			})
			.catch(() => attentionRef.current?.(false));
		return () => {
			cancelled = true;
		};
	}, [articleId]);

	const needsAttention = job?.status === 'needs_attention';
	const headline = presentArticleHeadline({ needsAttention, decisionCount, approval, published });
	const publication = published ? 'Published' : submittedToCms ? 'CMS draft sent, not published' : 'Not published';

	return (
		<section className="card-info space-y-3" aria-label="Article status">
			<div className="flex flex-wrap items-center gap-2">
				<StatusBadge label={headline.label} tone={toneForStatus(headline.label)} />
				<span className="text-sm text-text-soft">{publication}</span>
			</div>
			<p className="text-base">{headline.detail}</p>
			{job?.opportunityTitle ? <p className="text-sm text-text-soft">Opportunity: {job.opportunityTitle}</p> : null}
			<Link href="?stage=publish#approval" className="btn-primary w-fit">Open approval controls →</Link>
		</section>
	);
}
