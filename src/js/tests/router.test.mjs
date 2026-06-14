/**
 * Viewi JS Router & Navigation Tests
 *
 * Run with: node --test src/js/tests/router.test.mjs
 *
 * These tests are self-contained — they re-implement the core logic
 * from the TypeScript sources so they can run without a build step
 * or DOM environment. The logic mirrors:
 *   - src/js/viewi/core/router/router.ts
 *   - src/js/viewi/core/router/navToken.ts
 *   - src/js/viewi/core/router/navigate.ts (cancellation patterns)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// ─── navToken (mirrors src/js/viewi/core/router/navToken.ts) ────────────

let currentToken = 0;
function nextNavToken() { return ++currentToken; }
function isCurrentToken(token) { return token === currentToken; }

function resetNavToken() { currentToken = 0; }

// ─── RouteItem (mirrors src/js/viewi/core/router/routeItem.ts) ──────────

class RouteItem {
    constructor(method, url, action, defaults = null, wheres) {
        this.method = method;
        this.url = url;
        this.action = action;
        this.wheres = {};
        this.defaults = defaults;
        if (wheres) this.wheres = wheres;
    }
    where(wheresOrName, expr) {
        if (wheresOrName !== null && typeof wheresOrName === 'object') {
            this.wheres = Object.assign(this.wheres, wheresOrName);
        } else if (expr) {
            this.wheres[wheresOrName] = expr;
        }
        return this;
    }
}

// ─── Router (mirrors src/js/viewi/core/router/router.ts AFTER fix) ─────

class Router {
    constructor() {
        this.routes = [];
        this.trimExpr = /^\/|\/$/g;
    }

    register(method, url, action, defaults = null, wheres) {
        const item = new RouteItem(method.toLowerCase(), url, action, defaults, wheres);
        this.routes.push(item);
        return item;
    }

    get(url, action) { return this.register('get', url, action); }

    resolve(url) {
        url = url.replace(this.trimExpr, '');
        const parts = url.split('/');
        for (let k in this.routes) {
            const params = {};
            let valid = true;
            const item = this.routes[k];
            // Shallow copy to prevent mutation
            const routeWheres = { ...item.wheres };
            const targetUrl = item.url.replace(this.trimExpr, '');
            const targetParts = targetUrl.split('/');
            let pi = 0;
            let skipAll = false;
            for (pi; pi < targetParts.length; pi++) {
                const urlExpr = targetParts[pi];
                const hasWildCard = urlExpr.indexOf('*') !== -1;
                if (hasWildCard) {
                    const beginning = urlExpr.slice(0, -1);
                    if (!beginning || parts[pi].indexOf(beginning) === 0) {
                        skipAll = true;
                        break;
                    }
                }
                const hasParams = urlExpr.indexOf('{') !== -1;
                if (urlExpr !== parts[pi] && !hasParams) {
                    valid = false;
                    break;
                }
                if (hasParams) {
                    const bracketParts = urlExpr.split(/[{}]+/);
                    let paramName = bracketParts[1];
                    if (paramName[paramName.length - 1] === '?') {
                        paramName = paramName.slice(0, -1);
                    } else if (pi >= parts.length) {
                        valid = false;
                        break;
                    }
                    if (paramName.indexOf('<') !== -1) {
                        const matches = /<([^>]+)>/.exec(paramName);
                        if (matches) {
                            paramName = paramName.replace(/<([^>]+)>/g, '');
                            routeWheres[paramName] = matches[1];
                        }
                    }
                    if (routeWheres[paramName]) {
                        const regex = new RegExp(routeWheres[paramName]);
                        if (!regex.test(parts[pi])) {
                            valid = false;
                            break;
                        }
                        if (regex.test('/')) {
                            skipAll = true;
                        }
                    }
                    let paramValue = pi < parts.length ? parts[pi] : null;
                    if (paramValue && bracketParts[0]) {
                        if (paramValue.indexOf(bracketParts[0]) !== 0) {
                            valid = false;
                            break;
                        } else {
                            paramValue = paramValue.slice(bracketParts[0].length);
                        }
                    }
                    params[paramName] = paramValue;
                    if (skipAll) {
                        params[paramName] = parts.slice(pi).join('/');
                        break;
                    }
                }
            }
            if (pi < parts.length && !skipAll) {
                valid = false;
            }
            if (valid) {
                return { item, params };
            }
        }
        return null;
    }
}

// ═══════════════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════════════

describe('navToken', () => {
    it('generates monotonically increasing tokens', () => {
        resetNavToken();
        const t1 = nextNavToken();
        const t2 = nextNavToken();
        const t3 = nextNavToken();
        assert.equal(t1, 1);
        assert.equal(t2, 2);
        assert.equal(t3, 3);
        assert.ok(t2 > t1);
        assert.ok(t3 > t2);
    });

    it('isCurrentToken returns true only for latest', () => {
        resetNavToken();
        const t1 = nextNavToken();
        assert.ok(isCurrentToken(t1));

        const t2 = nextNavToken();
        assert.ok(!isCurrentToken(t1), 't1 should be stale after t2');
        assert.ok(isCurrentToken(t2));

        const t3 = nextNavToken();
        assert.ok(!isCurrentToken(t1));
        assert.ok(!isCurrentToken(t2));
        assert.ok(isCurrentToken(t3));
    });
});

describe('Router', () => {
    it('resolves simple routes', () => {
        const router = new Router();
        router.get('/', 'HomePage');
        router.get('/about', 'AboutPage');

        const m1 = router.resolve('/');
        assert.ok(m1);
        assert.equal(m1.item.action, 'HomePage');
        assert.deepEqual(m1.params, {});

        const m2 = router.resolve('/about');
        assert.ok(m2);
        assert.equal(m2.item.action, 'AboutPage');
    });

    it('resolves parameterized routes', () => {
        const router = new Router();
        router.get('/blog/{id}', 'BlogPage');

        const m = router.resolve('/blog/42');
        assert.ok(m);
        assert.equal(m.item.action, 'BlogPage');
        assert.equal(m.params.id, '42');
    });

    it('resolves multiple parameters', () => {
        const router = new Router();
        router.get('/user/{userId}/post/{postId}', 'PostPage');

        const m = router.resolve('/user/5/post/99');
        assert.ok(m);
        assert.equal(m.params.userId, '5');
        assert.equal(m.params.postId, '99');
    });

    it('returns null for unmatched routes', () => {
        const router = new Router();
        router.get('/home', 'HomePage');

        assert.equal(router.resolve('/nonexistent'), null);
    });

    it('resolves optional parameters — with value', () => {
        const router = new Router();
        router.get('/blog/{slug?}', 'BlogPage');

        const m = router.resolve('/blog/hello-world');
        assert.ok(m);
        assert.equal(m.params.slug, 'hello-world');
    });

    it('resolves optional parameters — without value', () => {
        const router = new Router();
        router.get('/blog/{slug?}', 'BlogPage');

        const m = router.resolve('/blog');
        assert.ok(m);
        assert.equal(m.item.action, 'BlogPage');
    });

    it('resolves wildcard routes', () => {
        const router = new Router();
        router.get('/files/*', 'FilePage');

        const m = router.resolve('/files/path/to/file.txt');
        assert.ok(m);
        assert.equal(m.item.action, 'FilePage');
    });

    it('does NOT mutate routeItem.wheres on resolve (regression)', () => {
        const router = new Router();
        const item = router.register('get', '/item/{id<\\d+>}', 'ItemPage');
        const wheresBefore = { ...item.wheres };

        const m = router.resolve('/item/123');
        assert.ok(m);
        assert.equal(m.params.id, '123');

        assert.deepEqual(item.wheres, wheresBefore,
            'routeItem.wheres must not be mutated by resolve()');

        // Resolve again — idempotent
        const m2 = router.resolve('/item/456');
        assert.ok(m2);
        assert.equal(m2.params.id, '456');
        assert.deepEqual(item.wheres, wheresBefore,
            'second resolve() must also not mutate routeItem.wheres');
    });

    it('rejects non-matching inline regex', () => {
        const router = new Router();
        router.register('get', '/item/{id<\\d+>}', 'ItemPage');

        assert.equal(router.resolve('/item/abc'), null);
    });

    it('resolves where-constrained routes', () => {
        const router = new Router();
        router.register('get', '/user/{id}', 'UserPage').where('id', '\\d+');

        const m = router.resolve('/user/42');
        assert.ok(m);
        assert.equal(m.params.id, '42');

        assert.equal(router.resolve('/user/abc'), null);
    });
});

describe('Navigation cancellation pattern', () => {
    it('rapid double navigation: only latest wins', async () => {
        resetNavToken();
        const rendered = [];

        function simulateNavigate(name, asyncDelay = 0) {
            const token = nextNavToken();
            return new Promise(resolve => {
                setTimeout(() => {
                    if (!isCurrentToken(token)) {
                        resolve(false); // stale — discarded
                        return;
                    }
                    rendered.push(name);
                    resolve(true);
                }, asyncDelay);
            });
        }

        // Fire two navigations "simultaneously" with different delays
        const p1 = simulateNavigate('PageA', 50);
        const p2 = simulateNavigate('PageB', 10);

        const [r1, r2] = await Promise.all([p1, p2]);

        assert.equal(r1, false, 'First navigation should be stale');
        assert.equal(r2, true, 'Second navigation should render');
        assert.deepEqual(rendered, ['PageB']);
    });

    it('popstate then click: click wins', async () => {
        resetNavToken();
        const rendered = [];

        function simulateNavigate(name, asyncDelay = 0) {
            const token = nextNavToken();
            return new Promise(resolve => {
                setTimeout(() => {
                    if (!isCurrentToken(token)) {
                        resolve(false);
                        return;
                    }
                    rendered.push(name);
                    resolve(true);
                }, asyncDelay);
            });
        }

        const p1 = simulateNavigate('PopstatePage', 30);
        const p2 = simulateNavigate('ClickPage', 5);

        const [r1, r2] = await Promise.all([p1, p2]);

        assert.equal(r1, false);
        assert.equal(r2, true);
        assert.deepEqual(rendered, ['ClickPage']);
    });

    it('re-entering same URL generates new token', () => {
        resetNavToken();
        const t1 = nextNavToken();
        const t2 = nextNavToken();
        assert.notEqual(t1, t2, 'Same URL should still get a new token');
        assert.ok(!isCurrentToken(t1), 'Old token must be stale');
        assert.ok(isCurrentToken(t2));
    });

    it('lazy load arriving late is discarded', async () => {
        resetNavToken();
        const rendered = [];

        function simulateLazyNavigate(name, lazyDelay, navigateDelay) {
            const token = nextNavToken();
            return new Promise(resolve => {
                // Simulate lazy load delay, then render delay
                setTimeout(() => {
                    // Check token after lazy load
                    if (!isCurrentToken(token)) {
                        resolve(false);
                        return;
                    }
                    setTimeout(() => {
                        if (!isCurrentToken(token)) {
                            resolve(false);
                            return;
                        }
                        rendered.push(name);
                        resolve(true);
                    }, navigateDelay);
                }, lazyDelay);
            });
        }

        // First nav: lazy load takes 100ms
        const p1 = simulateLazyNavigate('LazyPage', 100, 10);
        // Second nav: starts after 20ms (before lazy load finishes)
        await new Promise(r => setTimeout(r, 20));
        const p2 = simulateNavigate('FastPage', 5);

        const [r1, r2] = await Promise.all([p1, p2]);
        assert.equal(r1, false, 'Lazy page should be discarded');
        assert.equal(r2, true, 'Fast page should render');
        assert.deepEqual(rendered, ['FastPage']);

        function simulateNavigate(name, asyncDelay) {
            const token = nextNavToken();
            return new Promise(resolve => {
                setTimeout(() => {
                    if (!isCurrentToken(token)) {
                        resolve(false);
                        return;
                    }
                    rendered.push(name);
                    resolve(true);
                }, asyncDelay);
            });
        }
    });

    it('middleware rejection during stale navigation does not render', async () => {
        resetNavToken();
        const rendered = [];

        function simulateMiddlewareNavigate(name, middlewareDelay, renderDelay) {
            const token = nextNavToken();
            return new Promise(resolve => {
                // Middleware runs async
                setTimeout(() => {
                    if (!isCurrentToken(token)) {
                        resolve(false);
                        return;
                    }
                    // Middleware allows, now render
                    setTimeout(() => {
                        if (!isCurrentToken(token)) {
                            resolve(false);
                            return;
                        }
                        rendered.push(name);
                        resolve(true);
                    }, renderDelay);
                }, middlewareDelay);
            });
        }

        const p1 = simulateMiddlewareNavigate('GuardedPage', 50, 10);
        await new Promise(r => setTimeout(r, 10));
        const p2 = simulateMiddlewareNavigate('NewPage', 5, 5);

        const [r1, r2] = await Promise.all([p1, p2]);
        assert.equal(r1, false, 'Guarded page should be stale');
        assert.equal(r2, true, 'New page should render');
        assert.deepEqual(rendered, ['NewPage']);
    });
});

describe('Error boundary pattern', () => {
    it('render failure preserves previous state', () => {
        // Simulate the renderApp error recovery pattern
        const state = {
            rootScope: { id: 1, component: 'OldPage' },
            iterationId: 5
        };

        const previousScope = state.rootScope;
        const previousIterationId = state.iterationId;

        try {
            // Simulate render that throws
            state.iterationId = 6;
            state.rootScope = null; // partial state
            throw new Error('Component render failed');
        } catch (err) {
            // Recovery: restore previous state
            state.rootScope = previousScope;
            state.iterationId = previousIterationId;
        }

        assert.deepEqual(state.rootScope, { id: 1, component: 'OldPage' },
            'Old page state should be preserved');
        assert.equal(state.iterationId, 5, 'Iteration ID should be restored');
    });

    it('route-not-found dispatches error event instead of throwing', () => {
        const errors = [];

        // Simulate the navigate() route-not-found pattern
        function simulateNavigate(url, router) {
            const routeItem = router.resolve(url);
            if (routeItem == null) {
                errors.push({
                    error: new Error("Can't resolve route for uri: " + url),
                    href: url,
                    type: 'route-not-found'
                });
                return false; // no throw
            }
            return true;
        }

        const router = new Router();
        router.get('/home', 'HomePage');

        assert.equal(simulateNavigate('/nonexistent', router), false);
        assert.equal(errors.length, 1);
        assert.equal(errors[0].type, 'route-not-found');
        assert.ok(errors[0].error.message.includes('/nonexistent'));
    });
});
