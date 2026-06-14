import { componentsMeta } from "../component/componentsMeta";
import { globalScope } from "../di/globalScope";
import { renderApp } from "../render/renderApp";
import { locationScope } from "./locationScope";
import { NavigationError, lastNavigation, navigationData, onNavigationError, onUrlUpdate } from "./navigationState";

export type NavigateOptions = {
    // Push a new history entry on success. Default true.
    forward?: boolean;
    // Use replaceState instead of pushState (retry / same-route refresh).
    replace?: boolean;
    // Skip the hash-only same-page shortcut (used by programmatic redirect).
    clean?: boolean;
    // For form navigations.
    method?: string;
    body?: any;
    // Serialized GET form fields, surfaced to the target during render.
    query?: { [name: string]: string };
    // Where the navigation came from. Informational.
    trigger?: 'link' | 'popstate' | 'code' | 'form';
};

const getPathName = function (href: string) {
    locationScope.link.href = href;
    return locationScope.link.pathname;
};

// Commit the URL/history + scroll + notify. Called ONLY after a successful render.
export const commitHistory = function (href: string, forward: boolean = true, replace: boolean = false) {
    if (replace) {
        window.history.replaceState({ href: href }, '', href);
    } else if (forward) {
        window.history.pushState({ href: href }, '', href);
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
};

// Re-run the most recent navigation. Exposed to error handlers as `retry`.
export function retryNavigation() {
    if (lastNavigation.href !== undefined) {
        // A retry must not stack another history entry.
        navigate(lastNavigation.href, { ...(lastNavigation.options || {}), replace: true });
    }
}

// The single navigation core. Link clicks, popstate, programmatic redirects and
// form submissions all funnel through here so they share one set of rules:
// per-navigation epoch (stale async results dropped), commit-after-success, and
// recoverable failure that never blanks the current page.
export function navigate(href: string, options: NavigateOptions = {}) {
    const forward = options.forward !== false; // default true
    if (href.indexOf('://') !== -1 && href.indexOf(location.origin) !== 0) {
        // external link: leave the SPA
        location.href = href;
        return;
    }
    // Open a new navigation epoch. Any late async result issued by a previous
    // epoch is dropped in httpClient.ts, so it can never write into the new page.
    globalScope.navigationId++;
    globalScope.cancel = true;
    globalScope.cancelIterationId = globalScope.iterationId + 1;
    // Reset per-navigation data. Assigning undefined clears any prior form data
    // so it can't leak into an ordinary link/popstate navigation.
    navigationData.method = options.method;
    navigationData.body = options.body;
    navigationData.query = options.query;
    const urlPath = getPathName(href);

    // Hash-only navigation within the same page: scroll, don't re-render.
    if (!options.clean && locationScope.scrollTo && locationScope.skipRender) {
        const toTarget = document.getElementById(locationScope.scrollTo.substring(1));
        toTarget && toTarget.scrollIntoView();
        return;
    }

    // Opt-in: re-entering the current route replaces history instead of pushing a
    // duplicate entry. Default behavior (push + re-render) is left unchanged.
    let replace = options.replace === true;
    const routerConfig: { sameRouteReplace?: boolean } =
        (componentsMeta.config && (componentsMeta.config as any).router) || {};
    if (!replace && forward && urlPath === location.pathname && routerConfig.sameRouteReplace) {
        replace = true;
    }

    const routeItem = componentsMeta.router.resolve(urlPath);
    if (routeItem == null) {
        // Recoverable: never throw, never blank. If the app registered an error
        // handler let it decide; otherwise defer to the server (e.g. its 404 page).
        const error: NavigationError = {
            href,
            type: 'resolve',
            error: new Error('Can\'t resolve route for uri: ' + urlPath),
            retry: retryNavigation
        };
        if (onNavigationError.callback) {
            onNavigationError.callback(error);
        } else {
            location.href = href;
        }
        return;
    }

    lastNavigation.href = href;
    lastNavigation.options = options;

    setTimeout(function () {
        renderApp(
            routeItem.item.action,
            routeItem.params,
            undefined,
            { func: commitHistory, href, forward, replace }
        );
    }, 0);
}
