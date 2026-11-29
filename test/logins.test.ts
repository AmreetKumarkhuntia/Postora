import { describe, expect, it } from 'vitest';
import { isLoginProblem } from '#lib/server/platforms/login-problem.ts';

/** An error shaped like the ones sociocon throws on the library path. */
function named(name: string, message: string, extra: object = {}): Error {
	return Object.assign(new Error(message), { name }, extra);
}

describe('isLoginProblem', () => {
	it('recognises a revoked or expired login on either platform', () => {
		expect(isLoginProblem(new Error('invalid_grant'))).toBe(true);
		expect(isLoginProblem(named('GaxiosError', 'Request failed: {"error":"invalid_grant","error_description":"Token has been expired or revoked."}'))).toBe(true);
		expect(isLoginProblem(named('GraphError', 'Error validating access token: Session has expired', { code: 190 }))).toBe(true);
		expect(isLoginProblem(named('UserError', 'Access for @reels expired on 2027-01-13T08:52:59.968Z. Call accounts_connect with platform "instagram" to renew it.'))).toBe(true);
	});

	it('leaves every other failure to the normal retries', () => {
		expect(isLoginProblem(new Error('fetch failed'))).toBe(false);
		expect(isLoginProblem(named('GraphError', 'Application request limit reached', { code: 4 }))).toBe(false);
		expect(isLoginProblem(named('UserError', 'Instagram rejected the video upload twice; last error: 400'))).toBe(false);
		expect(isLoginProblem(named('GaxiosError', 'The request cannot be completed because you have exceeded your quota.'))).toBe(false);
		expect(isLoginProblem('invalid_grant')).toBe(false);
		expect(isLoginProblem(undefined)).toBe(false);
	});
});
