import { navigate, onUrlUpdate } from "./navigate";

// Re-export onUrlUpdate for backward compatibility
export { onUrlUpdate };

/**
 * Backward-compatible wrapper. Delegates to the unified navigate() function.
 * Existing code calling handleUrl(href, forward, clean) continues to work
 * unchanged.
 */
export function handleUrl(href: string, forward: boolean = true, clean: boolean = false) {
    navigate({ href, source: 'programmatic', forward, clean });
}
