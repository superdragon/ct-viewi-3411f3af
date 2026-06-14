import { defineConfig } from 'vitest/config';

// Client-side unit tests for the Viewi core run under jsdom so DOM APIs
// (document, history, FormData, anchors) are available. Spec files live next to
// the code they cover and are never bundled by esbuild (build.mjs only pulls in
// viewi/index.ts), so they don't affect the production build.
export default defineConfig({
    test: {
        environment: 'jsdom',
        include: ['viewi/**/*.spec.ts'],
        clearMocks: true,
    },
});
