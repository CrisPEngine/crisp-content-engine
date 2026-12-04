import { describe, expect, it } from 'vitest';
import { operationRunForViewer } from '../viewerRun';

describe('operationRunForViewer', () => {
	it('drops another account error text and keeps the shared timing', () => {
		expect(
			operationRunForViewer({
				at: '2026-12-04T05:34:00.000Z',
				ok: false,
				error: 'Article 539d77a4 for another account failed',
				processed: 1,
			}),
		).toEqual({
			at: '2026-12-04T05:34:00.000Z',
			ok: false,
			error: null,
			processed: 1,
		});
	});

	it('returns null when there is no heartbeat', () => {
		expect(operationRunForViewer(null)).toBeNull();
	});
});
