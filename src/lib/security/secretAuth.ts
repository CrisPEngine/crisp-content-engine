import { createHash, timingSafeEqual } from 'crypto';

/**
 * Compare two strings without leaking their contents through an early exit.
 * Digests are fixed length, so this stays well-defined when the inputs differ in length.
 */
export function safeEqual(left: string, right: string): boolean {
	const a = createHash('sha256').update(left, 'utf8').digest();
	const b = createHash('sha256').update(right, 'utf8').digest();
	return timingSafeEqual(a, b);
}

/**
 * True only when a non-empty expected secret is configured and the supplied value matches it.
 * A missing or blank expected secret never matches.
 */
export function suppliedSecretMatches(
	supplied: string | null | undefined,
	expected: string | null | undefined,
): boolean {
	const secret = expected?.trim() ?? '';
	if (!secret) return false;
	return safeEqual(supplied ?? '', secret);
}

export type SecretDenial = { status: 401 | 503; error: string };

/**
 * Fail closed. A missing required secret is not treated as "allow".
 * Returns null when the supplied value matches the configured secret.
 */
export function sharedSecretDenial(
	supplied: string | null | undefined,
	expected: string | null | undefined,
	labels?: { unauthorized?: string; unconfigured?: string },
): SecretDenial | null {
	if (suppliedSecretMatches(supplied, expected)) return null;
	if (expected?.trim()) {
		return { status: 401, error: labels?.unauthorized ?? 'Unauthorized' };
	}
	return { status: 503, error: labels?.unconfigured ?? 'Endpoint is not configured' };
}
