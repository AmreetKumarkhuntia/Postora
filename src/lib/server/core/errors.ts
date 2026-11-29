/** An error no retry can fix (missing file, invalid input): the scheduler fails the post at once. */
export class PermanentError extends Error {}

/** The account's login no longer works: nothing can go out for it until it is connected again. */
export class LoginError extends PermanentError {}
