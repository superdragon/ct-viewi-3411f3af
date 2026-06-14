/**
 * Monotonically increasing navigation token.
 * Each call to navigate()/handleUrl() captures the current value and
 * uses it to determine whether it is still the "latest" navigation.
 * Stale navigations (where the token no longer matches) are silently
 * discarded at every async boundary.
 */
let currentToken: number = 0;

/** Generate a new navigation token. Call this BEFORE any async work. */
export function nextNavToken(): number {
    return ++currentToken;
}

/** Check whether the given token is still the current (latest) navigation. */
export function isCurrentToken(token: number): boolean {
    return token === currentToken;
}
