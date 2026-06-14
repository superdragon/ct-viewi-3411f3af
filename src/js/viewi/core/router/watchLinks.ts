import { navigate } from "./navigate";
import { locationScope } from "./locationScope";

export function watchLinks() {
    locationScope.scrollTo = location.hash;
    document.addEventListener('click', function (event: MouseEvent) {
        if (event.defaultPrevented) {
            return;
        }
        if (!event.target) {
            console.warn('Can not acquire event target at "watchLinks".');
        }
        const target = <HTMLAnchorElement>event.target!;
        let nextTarget: HTMLAnchorElement = target;
        while (nextTarget.parentElement && nextTarget.tagName !== 'A') {
            nextTarget = <HTMLAnchorElement>nextTarget.parentElement;
        }
        if (
            nextTarget.tagName === 'A'
            && nextTarget.href
            && nextTarget.href.indexOf(location.origin) === 0
            && (nextTarget.target === "_self" || !nextTarget.target)
        ) {
            locationScope.scrollTo = null;
            locationScope.skipRender = false;
            if (nextTarget.hash && nextTarget.pathname === location.pathname) {
                locationScope.scrollTo = nextTarget.hash;
                locationScope.skipRender = true;
            } else {
                event.preventDefault(); // Cancel native event
                // e.stopPropagation(); // Don't bubble/capture the event
                locationScope.scrollTo = nextTarget.hash;
                navigate(nextTarget.href, { forward: true, trigger: 'link' });
            }
        }
    }, false);

    // handle back button
    window.addEventListener('popstate', function (event) {
        if (event.state)
            navigate(event.state.href, { forward: false, trigger: 'popstate' });
        else
            navigate(location.href, { forward: false, trigger: 'popstate' });
    });

    // Opt-in SPA form submission. A form only participates when it explicitly
    // carries `data-viewi-navigate`; every other form submits natively, so this
    // is backward compatible and requires no template/compiler changes.
    document.addEventListener('submit', function (event: Event) {
        if (event.defaultPrevented) {
            return;
        }
        const form = <HTMLFormElement>event.target;
        if (!form || form.tagName !== 'FORM' || !form.hasAttribute('data-viewi-navigate')) {
            return;
        }
        // Action defaults to the current document URL (native browser behavior).
        const action = form.action || location.href;
        // Same-origin only; cross-origin posts fall back to a native submit.
        if (action.indexOf(location.origin) !== 0) {
            return;
        }
        // Read the raw attribute so methods beyond GET/POST (put/patch/delete)
        // are honored for SPA navigation even though native forms coerce them.
        const method = (form.getAttribute('method') || 'get').toLowerCase();
        const formData = new FormData(form);
        const fields: { [name: string]: string } = {};
        formData.forEach(function (value, key) {
            // File inputs aren't supported by SPA navigation; keep string fields.
            if (typeof value === 'string') {
                fields[key] = value;
            }
        });
        event.preventDefault(); // Cancel native submit.
        // Clear any hash-shortcut state left by a prior link click so navigate()
        // doesn't mistake this for a same-page scroll.
        locationScope.scrollTo = null;
        locationScope.skipRender = false;
        if (method === 'get') {
            // GET: serialize fields into the query string of the action URL.
            const search = new URLSearchParams(fields).toString();
            const base = action.split('#')[0].split('?')[0];
            const url = search ? base + '?' + search : base;
            navigate(url, { forward: true, trigger: 'form', method: 'get', query: fields });
        } else {
            // Non-GET: navigate to the action and carry the body in navigation
            // state (client router resolves by path only, not by method).
            navigate(action, { forward: true, trigger: 'form', method: method, body: fields });
        }
    }, false);
}
