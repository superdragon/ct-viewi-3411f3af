import { navigate } from "./navigate";
import { locationScope } from "./locationScope";
import { componentsMeta } from "../component/componentsMeta";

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
                navigate({ href: nextTarget.href, source: 'link', forward: true });
            }
        }
    }, false);

    // handle back button
    window.addEventListener('popstate', function (event) {
        const href = event.state ? event.state.href : location.href;
        navigate({ href, source: 'popstate', forward: false });
    });

    // handle form submissions (opt-in)
    document.addEventListener('submit', function (event: Event) {
        if (event.defaultPrevented) return;
        const form = event.target as HTMLFormElement;
        if (!form || form.tagName !== 'FORM') return;

        // Opt-in: data-viewi attribute or global config
        const shouldIntercept = form.hasAttribute('data-viewi')
            || componentsMeta.config.interceptForms;
        if (!shouldIntercept) return;

        const method = (form.method || 'get').toLowerCase();
        const action = form.action || location.href;

        if (method !== 'get') {
            // POST forms are not intercepted for navigation;
            // dispatch event so user code can handle it
            document.dispatchEvent(new CustomEvent('viewi:form-submit', {
                detail: { form, method, action },
                cancelable: true
            }));
            return;
        }

        // GET form → build URL → navigate
        const formData = new FormData(form);
        const params = new URLSearchParams(formData as any);
        const url = new URL(action, location.origin);
        url.search = params.toString();
        if (url.origin !== location.origin) return; // external form

        event.preventDefault();
        locationScope.scrollTo = null;
        locationScope.skipRender = false;
        navigate({ href: url.toString(), source: 'form', forward: true });
    }, false);
}
