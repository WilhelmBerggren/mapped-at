import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { getRoute, onRouteChange } from "../router";

type Route = ReturnType<typeof getRoute>;

@customElement("app-root")
export class AppRoot extends LitElement {
  // Light DOM: no shadow root — renders directly into the element.
  override createRenderRoot() {
    return this;
  }

  @state() private _route: Route = getRoute();

  private _unsubscribe: (() => void) | null = null;

  connectedCallback() {
    super.connectedCallback();
    // Defer to ensure all custom elements defined in main.ts are registered
    // before the first render attempts to create trail-detail / post-detail.
    Promise.resolve().then(() => {
      this._unsubscribe = onRouteChange((route) => {
        this._route = route;
      });
      this._route = getRoute();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe?.();
  }

  render() {
    const route = this._route;

    if (route.view === "trail") {
      return html`<trail-detail .trailId=${route.id!}></trail-detail>`;
    }

    if (route.view === "post") {
      return html`<post-detail .postId=${route.id}></post-detail>`;
    }

    return html`
      <tab-switcher></tab-switcher>
      ${route.view === "about"
        ? html`<about-view></about-view>`
        : route.view === "feed"
          ? html`<activity-feed
              data-filter=${ifDefined(route.filter)}
            ></activity-feed>`
          : html`<trails-list
              data-filter=${ifDefined(route.filter)}
            ></trails-list>`}
    `;
  }
}
