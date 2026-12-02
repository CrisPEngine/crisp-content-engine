import { createHmac } from 'crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.hoisted(() => vi.fn());
const enforceCaps = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({
	cookies: async () => ({
		get: () => undefined,
		set: () => undefined,
		delete: () => undefined,
	}),
}));

vi.mock('@/lib/supabase/server', () => ({
	createClient: async () => ({
		auth: { getUser },
	}),
}));

vi.mock('@/lib/enforceCaps', () => ({
	enforceCaps,
}));

import { GET as airtableStats } from '@/app/api/admin/airtable-stats/route';
import { POST as autoGenerate } from '@/app/api/content/auto-generate/route';
import { POST as generationComplete } from '@/app/api/content/generation/complete/route';
import { POST as scheduleContent } from '@/app/api/content/schedule/route';
import { POST as contentWebhook } from '@/app/api/content/webhook/route';
import { POST as articleGenerate } from '@/app/api/agent/v1/article-generate/route';
import { POST as testEmails } from '@/app/api/email/test-all/route';
import { GET as linkedinDue } from '@/app/api/publish/linkedin-due/route';
import { POST as strategyWebhook } from '@/app/api/strategy/webhook/route';
import { POST as usageIncrement } from '@/app/api/usage/increment/route';
import { setPlatformSuperAdminOverrideForTests } from '@/lib/auth/platformAdmin';
import { signEmailActionToken, verifyEmailActionToken } from '@/lib/email/tokenSigning';
import { authorizeCron } from '@/lib/intelligence/http';
import { parseSignedRequest } from '@/lib/meta/signedRequest';
import { requirePublishCronAuth } from '@/lib/publish/cronAuth';
import { safeEqual, sharedSecretDenial, suppliedSecretMatches } from '@/lib/security/secretAuth';

const root = path.resolve(__dirname, '../../../..');
const ENV_KEYS = [
	'CRON_SECRET',
	'MAKE_CONTENT_WEBHOOK_SECRET',
	'MAKE_SHARED_SECRET',
	'MAKE_CALLBACK_SECRET',
	'MAKE_API_KEY',
	'CONTENT_WEBHOOK_SECRET',
	'SUPABASE_SERVICE_ROLE_KEY',
	'EMAIL_ACTION_SECRET',
	'LEGACY_MAKE_ENABLED',
	'AGENT_ARTICLE_GENERATION_SECRET',
] as const;

const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function restoreEnv() {
	for (const key of ENV_KEYS) {
		const value = originalEnv[key];
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
}

function clearSecrets() {
	for (const key of ENV_KEYS) delete process.env[key];
}

describe('fail-closed secret auth', () => {
	beforeEach(() => {
		clearSecrets();
		getUser.mockReset();
		enforceCaps.mockReset();
		setPlatformSuperAdminOverrideForTests(null);
	});

	afterEach(() => {
		restoreEnv();
		setPlatformSuperAdminOverrideForTests(null);
	});

	it('compares secrets in constant time and rejects a missing expected secret', () => {
		expect(safeEqual('same-secret', 'same-secret')).toBe(true);
		expect(safeEqual('same-secret', 'other-secret')).toBe(false);
		expect(safeEqual('short', 'much-longer-secret')).toBe(false);
		expect(suppliedSecretMatches('present', undefined)).toBe(false);
		expect(suppliedSecretMatches('present', '   ')).toBe(false);
		expect(suppliedSecretMatches('configured', ' configured ')).toBe(true);
		expect(sharedSecretDenial(null, undefined)?.status).toBe(503);
		expect(sharedSecretDenial('nope', 'configured')?.status).toBe(401);
		expect(sharedSecretDenial('configured', 'configured')).toBeNull();
	});

	it('denies cron calls when CRON_SECRET is missing or wrong', () => {
		const request = new Request('http://localhost/api/publish/linkedin-due', {
			headers: { 'x-cron-secret': 'guess' },
		});
		expect(authorizeCron(request)).toBe(false);
		expect(requirePublishCronAuth(request)).toEqual({
			ok: false,
			status: 500,
			error: 'Worker not configured',
		});

		process.env.CRON_SECRET = 'cron-secret';
		expect(authorizeCron(request)).toBe(false);
		expect(requirePublishCronAuth(request).ok).toBe(false);
		expect(
			authorizeCron(
				new Request('http://localhost/cron', {
					headers: { authorization: 'Bearer cron-secret' },
				}),
			),
		).toBe(true);
	});

	it('does not run the LinkedIn publisher when CRON_SECRET is missing', async () => {
		const response = await linkedinDue(new Request('http://localhost/api/publish/linkedin-due'));
		expect(response.status).toBe(500);
		const body = await response.json();
		expect(body.ok).toBeUndefined();
	});

	it('rejects the predictable content webhook secret and disables the route when Make is off', async () => {
		const rejected = await contentWebhook(
			new Request('http://localhost/api/content/webhook', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'x-make-secret': 'crisp_engine' },
				body: JSON.stringify({ ok: true, user_id: 'someone-else' }),
			}),
		);
		expect(rejected.status).toBe(503);

		process.env.MAKE_CONTENT_WEBHOOK_SECRET = 'real-webhook-secret';
		const wrong = await contentWebhook(
			new Request('http://localhost/api/content/webhook', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'x-make-secret': 'crisp_engine' },
				body: JSON.stringify({ ok: true }),
			}),
		);
		expect(wrong.status).toBe(401);

		const disabled = await contentWebhook(
			new Request('http://localhost/api/content/webhook', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'x-make-secret': 'real-webhook-secret' },
				body: JSON.stringify({ ok: true, user_id: 'someone-else', brand_profile_id: 'brand' }),
			}),
		);
		expect(disabled.status).toBe(410);

		expect(readFileSync(path.join(root, 'src/app/api/content/webhook/route.ts'), 'utf8')).not.toContain('crisp_engine');
	});

	it('fails closed on Make callbacks that used to continue when their secret was unset', async () => {
		const complete = await generationComplete(
			new Request('http://localhost/api/content/generation/complete', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ generation_job_id: '00000000-0000-4000-8000-000000000001', created: {}, record_ids: [] }),
			}),
		);
		expect(complete.status).toBe(503);

		const strategy = await strategyWebhook(
			new Request('http://localhost/api/strategy/webhook', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'x-make-secret': 'crisp_engine' },
				body: JSON.stringify({ brand_profile_id: 'brand' }),
			}),
		);
		expect(strategy.status).toBe(503);

		const usage = await usageIncrement(
			new Request('http://localhost/api/usage/increment', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ userId: 'someone-else', count: 5 }),
			}),
		);
		expect(usage.status).toBe(503);
	});

	it('does not start auto-generation from a body user id without the cron secret', async () => {
		const response = await autoGenerate(
			new Request('http://localhost/api/content/auto-generate', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ userId: 'someone-else' }),
			}),
		);
		expect(response.status).toBe(500);
	});

	it('uses the session user for schedule caps and ignores a body user id', async () => {
		getUser.mockResolvedValue({ data: { user: null }, error: new Error('no session') });
		const anonymous = await scheduleContent(
			new Request('http://localhost/api/content/schedule', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ userId: 'someone-else', items: [{ id: '1' }] }),
			}),
		);
		expect(anonymous.status).toBe(401);
		expect(enforceCaps).not.toHaveBeenCalled();

		getUser.mockResolvedValue({ data: { user: { id: 'session-user' } }, error: null });
		enforceCaps.mockResolvedValue({ ok: true, usage: { posts: 1 }, caps: { posts_per_month: 10 } });
		const signedIn = await scheduleContent(
			new Request('http://localhost/api/content/schedule', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ userId: 'someone-else', items: [{ id: '1' }] }),
			}),
		);
		expect(signedIn.status).toBe(200);
		expect(enforceCaps).toHaveBeenCalledWith('session-user');
		const body = await signedIn.json();
		expect(body).toEqual({ ok: true, scheduled: 1 });
	});

	it('requires a platform admin session for airtable stats and the email test sender', async () => {
		getUser.mockResolvedValue({ data: { user: null }, error: new Error('no session') });
		expect((await airtableStats(new Request('http://localhost/api/admin/airtable-stats'))).status).toBe(401);
		expect(
			(
				await testEmails(
					new Request('http://localhost/api/email/test-all', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ email: 'attacker@example.com' }),
					}),
				)
			).status,
		).toBe(401);

		getUser.mockResolvedValue({ data: { user: { id: 'member-1' } }, error: null });
		setPlatformSuperAdminOverrideForTests('member-1', false);
		expect((await airtableStats(new Request('http://localhost/api/admin/airtable-stats'))).status).toBe(403);

		getUser.mockResolvedValue({ data: { user: { id: 'admin-1' } }, error: null });
		setPlatformSuperAdminOverrideForTests('admin-1', true);
		const stats = await airtableStats(new Request('http://localhost/api/admin/airtable-stats'));
		expect(stats.status).toBe(200);
		const body = await stats.json();
		expect(body.stats.total).toEqual(expect.any(Number));
	});

	it('does not sign or accept email action tokens without a configured secret', () => {
		const forged = legacyEmailToken('default-secret-change-in-production');
		expect(verifyEmailActionToken(forged)).toBeNull();
		expect(() =>
			signEmailActionToken({ userId: 'user-1', action: 'content/approve', resourceId: 'content-1' }),
		).toThrow(/EMAIL_ACTION_SECRET/);

		process.env.EMAIL_ACTION_SECRET = 'email-action-secret';
		expect(verifyEmailActionToken(forged)).toBeNull();
		const token = signEmailActionToken({ userId: 'user-1', action: 'content/approve', resourceId: 'content-1' });
		expect(verifyEmailActionToken(token)).toMatchObject({
			userId: 'user-1',
			action: 'content/approve',
			resourceId: 'content-1',
		});
	});

	it('rejects article generation when its worker secret is missing', async () => {
		const response = await articleGenerate(
			new Request('http://localhost/api/agent/v1/article-generate', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'x-agent-article-generate-secret': 'guess' },
				body: JSON.stringify({ jobId: 'job-1' }),
			}),
		);
		expect(response.status).toBe(401);
	});

	it('still accepts a valid Meta signed request and rejects a bad signature', () => {
		const payload = Buffer.from(JSON.stringify({ user_id: 'meta-user' })).toString('base64');
		const signature = createHmac('sha256', 'meta-app-secret')
			.update(payload)
			.digest('base64')
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=/g, '');
		const signed = `${signature}.${payload}`;
		expect(parseSignedRequest(signed, 'meta-app-secret')).toMatchObject({ user_id: 'meta-user' });
		expect(parseSignedRequest(signed, 'other-app-secret')).toBeNull();
	});
});

function legacyEmailToken(secret: string): string {
	const payload = JSON.stringify({
		userId: 'user-1',
		action: 'content/approve',
		resourceId: 'content-1',
		expiresAt: Date.now() + 60_000,
	});
	const signature = createHmac('sha256', secret).update(payload).digest('hex');
	return Buffer.from(`${payload}:${signature}`).toString('base64url');
}
