const META_TOKEN_INVALID = 190;

/**
 * True when an error from sociocon means "this login is gone", whichever platform it came from.
 * It goes by name and message because the library path hands back the platforms' raw errors.
 */
export function isLoginProblem(error: unknown): boolean {
	if (!(error instanceof Error)) return false;
	// Meta: the token expired or was revoked
	if (error.name === 'GraphError' && (error as { code?: unknown }).code === META_TOKEN_INVALID) return true;
	// Google: the refresh token was revoked or has expired
	if (/invalid_grant/.test(error.message)) return true;
	// sociocon itself: a login past its end date
	return error.name === 'UserError' && /^Access for .+ expired on /.test(error.message);
}
