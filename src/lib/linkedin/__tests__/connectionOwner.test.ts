import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	rows: [] as Array<Record<string, unknown>>,
	seen: [] as Array<Record<string, string>>,
}));

vi.mock('@/lib/encryption', () => ({
	decryptToken: (value: string | null | undefined) => (value === 'cipher' ? 'plain-token' : null),
	encryptToken: (value: string) => value,
}));

vi.mock('@/lib/supabaseService', () => ({
	getSupabaseService: () => ({
		from: () => {
			const filters: Record<string, string> = {};
			const api = {
				select: () => api,
				eq(column: string, value: string) {
					filters[column] = String(value);
					return api;
				},
				maybeSingle: async () => {
					state.seen.push({ ...filters });
					const match = state.rows.find((row) => Object.entries(filters).every(([key, value]) => String(row[key] ?? '') === value));
					return { data: match ?? null, error: null };
				},
				update: () => api,
			};
			return api;
		},
	}),
}));

const OWNER = 'user-owner';
const OTHER = 'user-other';
const BRAND = 'recOwnerBrand';

function ownerConnection(brandProfileId: string | null = BRAND) {
	return {
		id: 'conn-owner',
		user_id: OWNER,
		brand_profile_id: brandProfileId,
		provider: 'linkedin',
		connection_type: 'organization',
		access_token: 'cipher',
		refresh_token: null,
		expires_at: '2099-01-01T00:00:00.000Z',
		person_urn: 'urn:li:person:owner',
		organization_urn: 'urn:li:organization:owner',
	};
}

describe('getLinkedInConnectionByBrand owner scope', () => {
	beforeEach(() => {
		state.rows = [];
		state.seen = [];
		process.env.AIRTABLE_PAT = 'pat';
		process.env.AIRTABLE_BASE_ID = 'base';
		process.env.AIRTABLE_BRANDPROFILES_TABLE = 'BrandProfiles';
		vi.stubGlobal('fetch', vi.fn(async (url: string) => {
			if (String(url).includes(BRAND)) {
				return { ok: true, json: async () => ({ fields: { user_id: OWNER, brand_type: 'company' } }) };
			}
			return { ok: false, json: async () => ({}) };
		}));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('returns the connection when the caller owns the brand', async () => {
		state.rows = [ownerConnection()];
		const { getLinkedInConnectionByBrand } = await import('../publish');
		const result = await getLinkedInConnectionByBrand(BRAND, OWNER);
		expect(result).toMatchObject({ connectionId: 'conn-owner', connectionType: 'organization' });
		expect(state.seen.some((query) => query.user_id === OWNER && query.brand_profile_id === BRAND)).toBe(true);
		expect(state.seen.some((query) => query.user_id === OTHER)).toBe(false);
	});

	it('does not return another account connection when the caller only knows the brand id', async () => {
		state.rows = [ownerConnection()];
		const { getLinkedInConnectionByBrand } = await import('../publish');
		const result = await getLinkedInConnectionByBrand(BRAND, OTHER);
		expect(result).toBeNull();
		expect(state.seen.some((query) => query.user_id === OWNER)).toBe(false);
		expect(state.seen.every((query) => query.user_id === OTHER)).toBe(true);
	});

	it('still uses the same owner unassigned connection, and refuses that fallback for another account', async () => {
		state.rows = [ownerConnection(null)];
		const { getLinkedInConnectionByBrand } = await import('../publish');
		const own = await getLinkedInConnectionByBrand(BRAND, OWNER);
		expect(own).toMatchObject({ connectionId: 'conn-owner' });

		state.seen = [];
		const foreign = await getLinkedInConnectionByBrand(BRAND, OTHER);
		expect(foreign).toBeNull();
		expect(state.seen.some((query) => query.user_id === OWNER)).toBe(false);
	});
});
