import { describe, expect, it } from 'vitest';
import { publishWorkerForViewer, type PublishWorkerHeartbeat } from '../workerHeartbeat';

describe('publishWorkerForViewer', () => {
	it('omits the shared worker error and keeps staleness', () => {
		const beat: PublishWorkerHeartbeat = {
			worker: 'threads-due',
			lastRunAt: '2026-12-04T18:00:28.578Z',
			stale: true,
			lastOk: false,
			lastError: 'OAuthException 4279009 for another account',
			lastProcessed: 0,
		};
		expect(publishWorkerForViewer(beat)).toEqual({ ...beat, lastError: null });
		expect(beat.lastError).toContain('4279009');
	});
});
