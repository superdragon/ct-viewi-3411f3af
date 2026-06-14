import { componentsMeta } from "../../../viewi/core/component/componentsMeta";
import { factory } from "../../../viewi/core/di/factory";
import { handleUrl, onUrlUpdate, onNavigationError } from "../../../viewi/core/router/handleUrl";
import { retryNavigation } from "../../../viewi/core/router/navigate";
import { NavigationError, navigationData } from "../../../viewi/core/router/navigationState";

class Platform {
    browser: true = true;
    server: false = false;

    constructor() {
    }

    getConfig() {
        return componentsMeta.config;
    }

    redirect(url: string) {
        handleUrl(url, true, true);
    }

    navigateBack() {
        history.back();
    }

    getCurrentUrl(): string {
        return location.pathname + location.search;
    }

    setResponseStatus(status: number): void {
        // server side only
    }

    getCurrentUrlPath(): string {
        return location.pathname;
    }

    getQueryParams() {
        const fromUrl = Object.fromEntries(new URLSearchParams(location.search));
        // During an in-flight SPA navigation the URL isn't committed yet, so a GET
        // form's fields live in navigationData.query. Merge them so a component can
        // read them at render time; after commit both agree.
        return navigationData.query ? { ...fromUrl, ...navigationData.query } : fromUrl;
    }

    // SPA navigation payload (method/body/query) for the in-flight navigation.
    // Non-GET form handlers read the submitted body from here.
    getNavigationData() {
        return {
            method: navigationData.method,
            body: navigationData.body,
            query: navigationData.query
        };
    }

    onUrlUpdate(callback: Function) {
        onUrlUpdate.callback = callback;
    }

    // Opt-in recoverable error channel. Register a handler to show retry UI etc.
    // Without a handler the framework keeps the current page and warns (default).
    onNavigationError(callback: (error: NavigationError) => void) {
        onNavigationError.callback = callback;
    }

    // Replay the most recent navigation. Exposed for error handlers' "retry".
    retry() {
        retryNavigation();
    }
}

factory('Platform', Platform, () => new Platform());

export { Platform }