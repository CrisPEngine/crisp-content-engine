import 'server-only';

import { SidecarError } from './errors';
import { safeEqual } from '@/lib/security/secretAuth';

export type SidecarActor = {
	type: 'bearer_secret';
	userId: string;
};

function parseBearerToken(request: Request): string | null {
	const header = request.headers.get('authorization');
	if (!header?.toLowerCase().startsWith('bearer ')) return null;
	const token = header.slice(7).trim();
	return token || null;
}

export function requireSidecarAuth(request: Request): SidecarActor {
	const configuredSecret = process.env.SIDECAR_API_SECRET;
	const ownerUserId = process.env.SIDECAR_OWNER_USER_ID;

	if (!configuredSecret || !ownerUserId) {
		throw new SidecarError('Sidecar authentication is not configured', {
			status: 503,
			code: 'sidecar_auth_not_configured',
		});
	}

	const token = parseBearerToken(request);
	if (!token || !safeEqual(token, configuredSecret)) {
		throw new SidecarError('Not authenticated', {
			status: 401,
			code: 'sidecar_not_authenticated',
		});
	}

	return {
		type: 'bearer_secret',
		userId: ownerUserId,
	};
}
