import { resources } from "../../../app/main/resources";
import { anchors } from "../anchor/anchors";
import { componentsMeta } from "../component/componentsMeta";
import { delay } from "../di/delay";
import { globalScope } from "../di/globalScope";
import { resolve } from "../di/resolve";
import { injectScript } from "../http/injectScript";
import { dispose } from "../lifecycle/dispose";
import { IMiddleware } from "../lifecycle/imiddleware";
import { HtmlNodeType } from "../node/htmlNodeType";
import { delayRenderQueue } from "../portal/delayRenderQueue";
import { renderComponent } from "./renderComponent";
import { isCurrentToken } from "../router/navToken";
import { handleUrl } from "../router/handleUrl";

const lazyRecords = {};

export function renderApp(
    name: string,
    params: { [key: string]: any },
    target?: HtmlNodeType,
    onAccept?: { func: (href: string, forward: boolean) => void, href: string, forward: boolean, token?: number },
    skipMiddleware?: boolean
) {
    const token = onAccept?.token ?? 0;

    // Stale navigation check (critical for lazy load and middleware callbacks)
    if (token > 0 && !isCurrentToken(token)) {
        return;
    }

    globalScope.cancel = false;
    // console.time('renderApp');
    if (!(name in componentsMeta.list)) {
        throw new Error(`Component ${name} not found.`);
    }
    const info = componentsMeta.list[name];
    if (info.lazy && !(info.lazy in lazyRecords)) {
        const baseName = 'viewi' + (resources.name === 'default' ? '' : '.' + resources.name);
        const scriptUrl = resources.publicPath + baseName + '.' + info.lazy + (resources.minify ? '.min' : '') + '.js'
            + (resources.appendVersion ? '?' + resources.build : '');
        injectScript(scriptUrl);
        delay.postpone(info.lazy, function () {
            lazyRecords[info.lazy!] = true;
            // Stale check after lazy load completes
            if (token > 0 && !isCurrentToken(token)) {
                return;
            }
            renderApp(name, params, target, onAccept, skipMiddleware);
        });
        return;
    }
    const hydrate = globalScope.hydrate;
    const lastScope = globalScope.rootScope;
    if (onAccept) {
        if (lastScope && info.parent !== globalScope.layout) {
            // new html root, can't render, request from server
            location.href = onAccept.href;
            return;
        }
    }

    if (info.middleware && !skipMiddleware) {
        const total = info.middleware.length;
        let globalAllow = true;
        let current = -1;
        const context = {
            next: function (allow: boolean = true) {
                // Stale navigation check inside middleware chain
                if (token > 0 && !isCurrentToken(token)) {
                    return;
                }
                globalAllow = allow;
                current++;
                if (globalAllow && current < total) {
                    // run next middleware: either a bare guard name (string) or a
                    // parameterized { name, params } descriptor.
                    const entry = info.middleware![current];
                    const middleware: IMiddleware = typeof entry === 'string'
                        ? resolve(entry)
                        : resolve(entry.name, entry.params || {});
                    middleware.run(context);
                } else {
                    // render app
                    if (globalAllow) {
                        renderApp(name, params, target, onAccept, true);
                    } else {
                        // keep!
                    }
                }
            }
        };
        context.next(true);
        return;
    }
    if (onAccept) {
        onAccept.func(onAccept.href, onAccept.forward);
    }
    globalScope.layout = info.parent!;

    // Save state BEFORE render for error recovery
    const previousScope = globalScope.rootScope;
    const previousIteration = globalScope.lastIteration;
    const previousIterationId = globalScope.iterationId;

    try {
        globalScope.lastIteration = globalScope.iteration;
        globalScope.iteration = {};
        globalScope.scopedContainer = {};
        globalScope.located = {};
        globalScope.rootScope = renderComponent(target ?? document, name, undefined, {}, hydrate, false, params, token);
        let delayedRenderAction: Function | undefined = undefined;
        while ((delayedRenderAction = delayRenderQueue.pop())) {
            delayedRenderAction();
        }
        globalScope.hydrate = false; // TODO: scope managment function
        for (let name in globalScope.lastIteration) {
            if (!(name in globalScope.iteration)) {
                globalScope.lastIteration[name].scope.keep = false;
            }
        }
        lastScope && dispose(lastScope);
    } catch (err) {
        // RENDER FAILURE: restore previous state so old page remains visible
        globalScope.rootScope = previousScope;
        globalScope.lastIteration = previousIteration;
        globalScope.iterationId = previousIterationId;

        document.dispatchEvent(new CustomEvent('viewi:render-error', {
            detail: {
                error: err,
                component: name,
                href: onAccept?.href,
                retry: function () {
                    handleUrl(onAccept?.href ?? location.href, true, true);
                }
            }
        }));
        console.error('[Viewi] Render error for component:', name, err);

        // Optional: render error component if configured
        const errorComponent = componentsMeta.config.errorComponent;
        if (errorComponent && errorComponent in componentsMeta.list) {
            try {
                renderComponent(
                    target ?? document, errorComponent, undefined, {},
                    false, false,
                    { error: err, href: onAccept?.href },
                    token
                );
            } catch (e) {
                console.error('[Viewi] Error component also failed:', e);
            }
        }
        return;
    }
    // console.log(anchors);
    // return;

    // Clean up unhydrated content
    if (hydrate) {
        for (let a in anchors) {
            const anchor = anchors[a];
            // clean up what's left
            if (anchor.target.nodeName !== 'HEAD' && anchor.target.nodeName !== 'BODY') {
                for (let i = anchor.target.childNodes.length - 1; i >= anchor.current + 1; i--) {
                    anchor.target.childNodes[i].remove();
                }
            }
            // clean up not matched
            for (let i = anchor.invalid.length - 1; i >= 0; i--) {
                anchor.target.childNodes[anchor.invalid[i]].remove();
            }
        }
    }
    // console.timeEnd('renderApp');
    // console.timeLog('renderApp');
    // console.timeEnd('renderApp');
    // console.log(globalScope);
}
