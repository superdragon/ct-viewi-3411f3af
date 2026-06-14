import { vi, describe, it, expect, beforeEach } from 'vitest';

// runRequest performs the real XHR; mock it so the test controls exactly when
// (and in which navigation epoch) the async response arrives.
vi.mock('./runRequest', () => ({ runRequest: vi.fn() }));

import { HttpClient } from './httpClient';
import { runRequest } from './runRequest';
import { Response } from './response';
import { globalScope } from '../di/globalScope';

beforeEach(() => {
    vi.mocked(runRequest).mockReset();
    // No SSR prefetch state -> the request goes through the async runRequest path.
    delete (window as any).viewiScopeState;
});

describe('HttpClient navigation-epoch guard', () => {
    it('drops an async result that arrives after a newer navigation', () => {
        let deliver: (r: Response) => void = () => { };
        vi.mocked(runRequest).mockImplementation((cb: any) => { deliver = cb; });

        globalScope.navigationId = 1;
        const success = vi.fn();
        const error = vi.fn();

        new HttpClient().get('/data').then(success, error);
        expect(runRequest).toHaveBeenCalledTimes(1);

        // A newer navigation supersedes this request before the response lands.
        globalScope.navigationId = 2;
        deliver(new Response('/data', 200, 'OK', {}, { value: 42 }));

        // The stale result must not be written back.
        expect(success).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
    });

    it('applies a result that arrives within the same navigation epoch', () => {
        let deliver: (r: Response) => void = () => { };
        vi.mocked(runRequest).mockImplementation((cb: any) => { deliver = cb; });

        globalScope.navigationId = 7;
        const success = vi.fn();

        new HttpClient().get('/data').then(success);
        deliver(new Response('/data', 200, 'OK', {}, { value: 42 }));

        expect(success).toHaveBeenCalledTimes(1);
        expect(success).toHaveBeenCalledWith({ value: 42 });
    });

    it('routes a non-2xx in-epoch response to the error handler', () => {
        let deliver: (r: Response) => void = () => { };
        vi.mocked(runRequest).mockImplementation((cb: any) => { deliver = cb; });

        globalScope.navigationId = 3;
        const success = vi.fn();
        const error = vi.fn();

        new HttpClient().get('/data').then(success, error);
        const failed = new Response('/data', 500, 'ERR', {}, null);
        deliver(failed);

        expect(success).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith(failed);
    });
});
