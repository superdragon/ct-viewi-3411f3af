import { componentsMeta } from "../component/componentsMeta";
import { globalScope } from "../di/globalScope";
import { renderApp } from "../render/renderApp";
import { locationScope } from "./locationScope";
import { nextNavToken, isCurrentToken } from "./navToken";

export type NavigationSource = 'link' | 'popstate' | 'programmatic' | 'form' | 'initial';

export interface NavigationOptions {
    href: string;
    source: NavigationSource;
    forward?: boolean;
    clean?: boolean;
    replace?: boolean;
}

export const onUrlUpdate: {
    callback?: Function
} = {};

const getPathName = function (href: string) {
    try {
        return new URL(href, location.origin).pathname;
    } catch {
        locationScope.link.href = href;
        return locationScope.link.pathname;
    }
};

const updateHistory = function (href: string, forward: boolean = true, replace: boolean = false) {
    if (forward) {
        if (replace) {
            window.history.replaceState({ href: href }, '', href);
        } else {
            window.history.pushState({ href: href }, '', href);
        }
    }
    setTimeout(function () {
        if (locationScope.scrollTo) {
            const toTarget = document.getElementById(locationScope.scrollTo.substring(1));
            toTarget && toTarget.scrollIntoView();
        } else {
            window.scrollTo(0, 0);
        }
    }, 50);
    onUrlUpdate.callback?.();
}

/**
 * Unified navigation entry point. All navigation paths (link clicks, popstate,
 * programmatic, form submissions, initial render) funnel through this function.
 *
 * Each call captures a monotonically increasing token BEFORE any async work.
 * At every async boundary (setTimeout, lazy load, middleware callback) the
 * token is checked — if a newer navigation has started, the stale one is
 * silently discarded.
 */
export function navigate(options: NavigationOptions) {
    const { href, source, forward = true, clean = false, replace = false } = options;

    // External link detection
    if (href.indexOf('://') !== -1 && href.indexOf(location.origin) !== 0) {
        location.href = href;
        return;
    }

    // Capture token BEFORE any async work
    const token = nextNavToken();

    // Capture shared mutable state into locals to prevent race conditions
    const scrollTo = locationScope.scrollTo;
    const skipRender = locationScope.skipRender;

    const urlPath = getPathName(href);

    if (!clean && scrollTo && skipRender) {
        const toTarget = document.getElementById(scrollTo.substring(1));
        toTarget && toTarget.scrollIntoView();
        return;
    }

    let routeItem;
    try {
        routeItem = componentsMeta.router.resolve(urlPath);
    } catch (err) {
        document.dispatchEvent(new CustomEvent('viewi:navigation-error', {
            detail: { error: err, href, type: 'route-resolution' }
        }));
        return;
    }
    if (routeItem == null) {
        document.dispatchEvent(new CustomEvent('viewi:navigation-error', {
            detail: {
                error: new Error("Can't resolve route for uri: " + urlPath),
                href,
                type: 'route-not-found'
            }
        }));
        return;
    }

    setTimeout(function () {
        // Stale navigation: a newer navigate() was called since this one
        if (!isCurrentToken(token)) {
            return;
        }
        renderApp(routeItem.item.action, routeItem.params, undefined, {
            func: function (h: string, f: boolean) {
                updateHistory(h, f, replace);
            },
            href,
            forward,
            token
        });
    }, 0);
}
