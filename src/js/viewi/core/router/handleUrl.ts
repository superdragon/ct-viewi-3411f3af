import { navigate } from "./navigate";

// Back-compat entry point. Existing callers (startup in index.ts, Platform.redirect,
// and any app code) keep working unchanged; everything now funnels through navigate().
export function handleUrl(href: string, forward: boolean = true, clean: boolean = false) {
    navigate(href, { forward, clean, trigger: 'code' });
}

// Re-exported for back-compat: these channels used to be declared in this file.
export { onUrlUpdate, onNavigationError } from "./navigationState";
