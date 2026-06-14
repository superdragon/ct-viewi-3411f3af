import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

// renderApp and componentsMeta pull in the whole render/router graph; mock them
// so these tests exercise navigate()'s own contract in isolation:
//   - opens a new navigation epoch per call
//   - resolves the route and renders with a commit-AFTER-success callback
//   - never commits history itself (commit happens only when render succeeds)
//   - reports unresolved routes through the error channel instead of throwing
//   - honors the opt-in sameRouteReplace config
vi.mock('../render/renderApp', () => ({ renderApp: vi.fn() }));
vi.mock('../component/componentsMeta', () => ({
    componentsMeta: { router: { resolve: vi.fn() }, config: {} as any }
}));

import { navigate, commitHistory } from './navigate';
import { renderApp } from '../render/renderApp';
import { componentsMeta } from '../component/componentsMeta';
import { globalScope } from '../di/globalScope';
import { onNavigationError } from './navigationState';
import { locationScope } from './locationScope';

const route = (action: string, params: any = {}) => ({ item: { action }, params });

let pushSpy: any;
let replaceSpy: any;

beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(renderApp).mockClear();
    (componentsMeta.router.resolve as any).mockReset();
    componentsMeta.config = {} as any;
    onNavigationError.callback = undefined;
    locationScope.scrollTo = null;
    locationScope.skipRender = false;
    // Mock history so assertions are precise and the URL never actually changes
    // (keeps location.pathname stable across tests).
    pushSpy = vi.spyOn(window.history, 'pushState').mockImplementation(() => { });
    replaceSpy = vi.spyOn(window.history, 'replaceState').mockImplementation(() => { });
});

afterEach(() => {
    pushSpy.mockRestore();
    replaceSpy.mockRestore();
    vi.useRealTimers();
});

describe('navigate', () => {
    it('opens a new navigation epoch on each call', () => {
        (componentsMeta.router.resolve as any).mockReturnValue(route('Home'));
        const start = globalScope.navigationId;
        navigate('/a');
        expect(globalScope.navigationId).toBe(start + 1);
        navigate('/b');
        expect(globalScope.navigationId).toBe(start + 2);
    });

    it('reports an unresolved route through the error channel and does not render', () => {
        (componentsMeta.router.resolve as any).mockReturnValue(null);
        const handler = vi.fn();
        onNavigationError.callback = handler;

        navigate('/missing');
        vi.runAllTimers();

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'resolve', href: '/missing' })
        );
        expect(renderApp).not.toHaveBeenCalled();
    });

    it('renders with a commit-after-success callback and does not push history itself', () => {
        (componentsMeta.router.resolve as any).mockReturnValue(route('Home', { id: 1 }));

        navigate('/a', { forward: true });
        vi.runAllTimers();

        expect(renderApp).toHaveBeenCalledTimes(1);
        const call = vi.mocked(renderApp).mock.calls[0];
        expect(call[0]).toBe('Home');
        expect(call[1]).toEqual({ id: 1 });
        expect(call[2]).toBeUndefined();
        const onAccept: any = call[3];
        expect(onAccept.href).toBe('/a');
        expect(onAccept.forward).toBe(true);
        expect(onAccept.replace).toBe(false);
        expect(onAccept.func).toBe(commitHistory);

        // navigate() must NOT have committed history before render succeeds.
        expect(pushSpy).not.toHaveBeenCalled();
        expect(replaceSpy).not.toHaveBeenCalled();

        // Simulate a successful render committing history.
        onAccept.func(onAccept.href, onAccept.forward, onAccept.replace);
        expect(pushSpy).toHaveBeenCalledTimes(1);
        expect(pushSpy).toHaveBeenCalledWith({ href: '/a' }, '', '/a');
    });

    it('popstate-style navigation passes forward:false and never pushes', () => {
        (componentsMeta.router.resolve as any).mockReturnValue(route('Home'));

        navigate('/a', { forward: false });
        vi.runAllTimers();

        const onAccept: any = vi.mocked(renderApp).mock.calls[0][3];
        expect(onAccept.forward).toBe(false);

        // Committing a back/forward navigation must not add a history entry.
        onAccept.func(onAccept.href, onAccept.forward, onAccept.replace);
        expect(pushSpy).not.toHaveBeenCalled();
        expect(replaceSpy).not.toHaveBeenCalled();
    });

    it('replaces instead of pushing when re-entering the current route with sameRouteReplace', () => {
        componentsMeta.config = { router: { sameRouteReplace: true } } as any;
        (componentsMeta.router.resolve as any).mockReturnValue(route('Home'));

        // jsdom location.pathname defaults to '/'.
        navigate('/', { forward: true });
        vi.runAllTimers();

        const onAccept: any = vi.mocked(renderApp).mock.calls[0][3];
        expect(onAccept.replace).toBe(true);

        onAccept.func(onAccept.href, onAccept.forward, onAccept.replace);
        expect(replaceSpy).toHaveBeenCalledTimes(1);
        expect(pushSpy).not.toHaveBeenCalled();
    });
});
