import { describe, expect, it, vi } from 'vitest';
import { publishThreadsPost } from '../oauth';

type Call = { url: string; method: string };

function installFetch(statusForPoll: (poll: number) => { status: number; body: unknown }) {
	const calls: Call[] = [];
	let polls = 0;
	vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		calls.push({ url, method: init?.method ?? 'GET' });
		if (url.includes('threads_publish')) {
			return new Response(JSON.stringify({ id: 'published-1' }), { status: 200 });
		}
		if (url.includes('fields=status')) {
			const next = statusForPoll(polls++);
			return new Response(JSON.stringify(next.body), { status: next.status });
		}
		return new Response(JSON.stringify({ id: 'container-1' }), { status: 200 });
	});
	return calls;
}

const immediate = { sleep: async () => {}, maxPolls: 4, intervalMs: 1 };

describe('publishThreadsPost waits until the container is FINISHED', () => {
	it('does not publish a text container while status is still IN_PROGRESS', async () => {
		const calls = installFetch((poll) => ({ status: 200, body: { status: poll < 2 ? 'IN_PROGRESS' : 'FINISHED' } }));
		const result = await publishThreadsPost({
			threadsUserId: '100',
			accessToken: 'tok',
			text: 'A text post',
			containerPoll: immediate,
		});
		expect(result).toEqual({ success: true, postId: 'published-1' });
		const publishAt = calls.findIndex((call) => call.url.includes('threads_publish'));
		expect(calls.filter((call) => call.url.includes('fields=status'))).toHaveLength(3);
		expect(publishAt).toBe(calls.length - 1);
		expect(calls.filter((call) => call.url.includes('threads_publish'))).toHaveLength(1);
		vi.unstubAllGlobals();
	});

	it('does not call threads_publish when the container is ERROR', async () => {
		const calls = installFetch(() => ({ status: 200, body: { status: 'ERROR' } }));
		const result = await publishThreadsPost({
			threadsUserId: '100',
			accessToken: 'tok',
			text: 'A text post',
			containerPoll: immediate,
		});
		expect(result.success).toBe(false);
		expect(result.error).toContain('error');
		expect(calls.some((call) => call.url.includes('threads_publish'))).toBe(false);
		vi.unstubAllGlobals();
	});

	it('does not call threads_publish when the container never becomes FINISHED', async () => {
		const calls = installFetch(() => ({ status: 200, body: { status: 'IN_PROGRESS' } }));
		const result = await publishThreadsPost({
			threadsUserId: '100',
			accessToken: 'tok',
			text: 'A text post',
			imageUrl: 'https://example.com/image.jpg',
			containerPoll: immediate,
		});
		expect(result.success).toBe(false);
		expect(result.error).toContain('not FINISHED');
		expect(calls.some((call) => call.url.includes('threads_publish'))).toBe(false);
		vi.unstubAllGlobals();
	});

	it('does not call threads_publish when the status lookup fails', async () => {
		const calls = installFetch(() => ({ status: 400, body: { error: { message: 'bad', error_subcode: 4279009 } } }));
		const result = await publishThreadsPost({
			threadsUserId: '100',
			accessToken: 'tok',
			text: 'A text post',
			containerPoll: immediate,
		});
		expect(result.success).toBe(false);
		expect(calls.some((call) => call.url.includes('threads_publish'))).toBe(false);
		vi.unstubAllGlobals();
	});
});
