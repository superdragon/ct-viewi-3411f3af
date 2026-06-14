// Shared navigation event holders and error channel.
// Kept in its own module so navigate.ts, handleUrl.ts, renderApp.ts and the
// Platform can all import these without creating an import cycle.

export type NavigationErrorType = 'resolve' | 'render' | 'http';

export type NavigationError = {
    // The href the failed navigation was targeting.
    href: string;
    // What stage failed: route resolution, structural render, or data fetch.
    type: NavigationErrorType;
    // The underlying error/exception, if any.
    error?: any;
    // Re-runs the last navigation. Always present so a handler can offer "retry".
    retry: () => void;
};

// Fired after every successful URL change (back-compat: previously in handleUrl.ts).
export const onUrlUpdate: { callback?: Function } = {};

// Opt-in recoverable error channel. When no callback is registered the default
// behavior is to keep the current content and warn (see emitNavigationError).
export const onNavigationError: { callback?: (error: NavigationError) => void } = {};

// The most recent internal navigation, used by retryNavigation() (navigate.ts).
export const lastNavigation: { href?: string; options?: any } = {};

// Data carried by the in-flight navigation. Populated by navigate() and read by
// the target component/handler (via Platform) DURING render — i.e. before history
// is committed. Used mainly by form navigations to surface GET query / non-GET
// body to the destination without depending on location.search timing.
export const navigationData: {
    method?: string;
    body?: any;
    query?: { [name: string]: string };
} = {};

export function emitNavigationError(error: NavigationError): void {
    if (onNavigationError.callback) {
        onNavigationError.callback(error);
    } else {
        // Default: do not clear the page, just report. Replaces the old `throw`.
        console.warn(`Viewi navigation error [${error.type}] for "${error.href}":`, error.error);
    }
}
