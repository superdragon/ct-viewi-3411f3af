import { vi, describe, it, expect, beforeEach, beforeAll } from 'vitest';

// Intercept navigate() so the test asserts what the form handler funnels into it.
vi.mock('./navigate', () => ({ navigate: vi.fn() }));

import { watchLinks } from './watchLinks';
import { navigate } from './navigate';
import { locationScope } from './locationScope';

// Attach the document listeners exactly once.
beforeAll(() => {
    watchLinks();
});

beforeEach(() => {
    vi.mocked(navigate).mockClear();
    document.body.innerHTML = '';
    locationScope.scrollTo = null;
    locationScope.skipRender = false;
});

const submit = (html: string) => {
    document.body.innerHTML = html;
    const form = document.querySelector('form')!;
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event;
};

describe('watchLinks form submission (opt-in)', () => {
    it('intercepts a GET form marked data-viewi-navigate and serializes fields into the query', () => {
        const event = submit(
            '<form action="/search" method="get" data-viewi-navigate><input name="q" value="hello"></form>'
        );

        expect(event.defaultPrevented).toBe(true);
        expect(navigate).toHaveBeenCalledTimes(1);
        const [url, options] = vi.mocked(navigate).mock.calls[0] as [string, any];
        expect(url).toContain('/search?q=hello');
        expect(options).toMatchObject({ trigger: 'form', method: 'get', query: { q: 'hello' } });
    });

    it('does not intercept a form without the opt-in attribute (native submit)', () => {
        const event = submit(
            '<form action="/search" method="get"><input name="q" value="hi"></form>'
        );

        expect(navigate).not.toHaveBeenCalled();
        expect(event.defaultPrevented).toBe(false);
    });

    it('carries a non-GET form body in the navigation options', () => {
        submit(
            '<form action="/items" method="post" data-viewi-navigate><input name="title" value="Book"></form>'
        );

        expect(navigate).toHaveBeenCalledTimes(1);
        const [url, options] = vi.mocked(navigate).mock.calls[0] as [string, any];
        expect(url).toContain('/items');
        expect(options).toMatchObject({ trigger: 'form', method: 'post', body: { title: 'Book' } });
    });
});
