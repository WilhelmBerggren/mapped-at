// ── Router ────────────────────────────────────────────────────────
// Query string router. Parses ?view=X&filter=Y&id=Z into a plain
// route object. Consumers call navigate() to push new routes and
// onRouteChange() to subscribe.

const _listeners = new Set<(route: ReturnType<typeof getRoute>) => void>();

export function getRoute() {
  const params = new URLSearchParams(location.search);
  return {
    view: params.get("view") ?? "about",
    filter: params.get("filter") ?? null,
    id: params.get("id") ?? null,
  };
}

export function navigate(params: {
  view?: string;
  filter?: string;
  id?: string;
}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null) qs.set(k, v);
  }
  const search = qs.toString();
  history.pushState(null, "", search ? `?${search}` : location.pathname);
  _notify();
}

export function onRouteChange(
  callback: (route: ReturnType<typeof getRoute>) => void,
) {
  _listeners.add(callback);
  return () => _listeners.delete(callback);
}

function _notify() {
  const route = getRoute();
  for (const fn of [..._listeners]) fn(route);
}

window.addEventListener("popstate", _notify);

// Intercept same-page link clicks (including those inside shadow DOM) and
// route them through navigate() instead of triggering a full page reload.
document.addEventListener("click", (e) => {
  const anchor = e
    .composedPath()
    .find(
      (el): el is HTMLAnchorElement =>
        el instanceof HTMLAnchorElement && el.tagName === "A",
    );
  if (!anchor || anchor.target) return;
  const url = new URL(anchor.href, location.href);
  if (url.origin !== location.origin || url.pathname !== location.pathname)
    return;
  e.preventDefault();
  navigate(Object.fromEntries(url.searchParams));
});
