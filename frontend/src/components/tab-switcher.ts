import { LitElement, html, css } from "lit";
import { customElement, state } from "lit/decorators.js";
import { sharedStyles } from "./shared-styles";
import { navigate, getRoute, onRouteChange } from "../router";
import { fetchServiceData } from "../api";

type Route = ReturnType<typeof getRoute>;

@customElement("tab-switcher")
export class TabSwitcher extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .tabs-container {
        background: var(--color-card);
        border-bottom: 1px solid var(--color-border);
        position: sticky;
        top: 56px;
        z-index: 1001;
      }

      .tabs {
        max-width: var(--feed-max-width);
        margin: 0 auto;
        padding: 0 16px;
        display: flex;
        gap: 8px;
        align-items: center;
      }

      .tab {
        flex: 1;
        padding: 12px 16px;
        background: transparent;
        border: none;
        color: var(--color-text-secondary);
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        position: relative;
        transition: color 0.2s ease;
        border-radius: 6px 6px 0 0;
        letter-spacing: -0.3px;
      }

      .tab:hover {
        color: var(--color-text-primary);
        background: rgba(45, 45, 45, 0.04);
      }

      .tab[aria-selected="true"],
      .tab.active {
        color: var(--color-text-primary);
        font-weight: 600;
      }

      .tab[aria-selected="true"]::after,
      .tab.active::after {
        content: "";
        position: absolute;
        bottom: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: var(--color-accent-green);
        border-radius: 2px 2px 0 0;
      }

      @media (prefers-color-scheme: dark) {
        .tab:hover {
          background: rgba(240, 236, 228, 0.06);
        }
      }

      .filter-row {
        max-width: var(--feed-max-width);
        margin: 0 auto;
        padding: 12px 16px 4px;
      }

      .filter-row select {
        appearance: none;
        background: var(--color-card);
        border: 1px solid var(--color-border);
        border-radius: 999px;
        color: var(--color-text-secondary);
        font-size: 13px;
        font-weight: 500;
        padding: 6px 30px 6px 14px;
        cursor: pointer;
        box-shadow: var(--shadow-card);
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 12 12'%3E%3Cpath fill='%23999' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 12px center;
        transition:
          color 0.2s ease,
          border-color 0.2s ease;
      }

      .filter-row select:focus {
        outline: none;
        border-color: var(--color-accent-green);
        color: var(--color-text-primary);
      }
    `,
  ];

  @state() private _route: Route = getRoute();
  @state() private _locations: Array<{ rkey: string; name: string | null }> =
    [];
  @state() private _filterOptions: Array<{ value: string; label: string }> = [];

  private _unsubscribe: (() => void) | null = null;
  private _onServiceData: () => void = () => {};

  connectedCallback() {
    super.connectedCallback();
    this._unsubscribe = onRouteChange((route) => {
      this._route = route;
      this._loadFilterOptions(route);
    });
    this._loadFilterOptions(this._route);
    this._onServiceData = () => this._loadFilterOptions(this._route);
    document.addEventListener("mapped:servicedata", this._onServiceData);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe?.();
    document.removeEventListener("mapped:servicedata", this._onServiceData);
  }

  private _loadFilterOptions(route: Route) {
    if (route.view === "trails") {
      fetchServiceData()
        .then(({ locations }) => {
          const seen = new Set<string>();
          const unique: Array<{ rkey: string; name: string | null }> = [];
          for (const loc of locations) {
            if (seen.has(loc.rkey)) continue;
            seen.add(loc.rkey);
            unique.push({ rkey: loc.rkey, name: loc.name });
          }
          this._locations = unique;
          this._filterOptions = [];
        })
        .catch(() => {
          this._locations = [];
          this._filterOptions = [];
        });
    } else {
      this._locations = [];
      this._filterOptions = [
        { value: "hiking", label: "Hiking" },
        { value: "cycling", label: "Cycling" },
        { value: "other", label: "Other" },
      ];
    }
  }

  private _onSelectChange(e: Event) {
    const value = (e.target as HTMLSelectElement).value;
    navigate({ view: this._route.view, filter: value || undefined });
  }

  render() {
    const route = this._route;
    const isTrails = route.view === "trails";
    const showFilter = route.view !== "about";

    const selectOptions = isTrails
      ? html`
          <option value="">All Locations</option>
          ${this._locations.map(
            (loc) =>
              html`<option
                value=${loc.rkey}
                ?selected=${route.filter === loc.rkey}
              >
                ${loc.name ?? loc.rkey}
              </option>`,
          )}
        `
      : html`
          <option value="" ?selected=${!route.filter}>All Activity</option>
          ${this._filterOptions.map(
            (opt) =>
              html`<option
                value=${opt.value}
                ?selected=${route.filter === opt.value}
              >
                ${opt.label}
              </option>`,
          )}
        `;

    return html`
      <div class="tabs-container">
        <div role="tablist" class="tabs">
          ${(
            [
              ["about", "About"],
              ["trails", "Trails"],
              ["feed", "All Activity"],
            ] as const
          ).map(
            ([view, label]) => html`
              <button
                role="tab"
                class="tab"
                aria-selected=${String(route.view === view)}
                data-view=${view}
                @click=${() => navigate({ view })}
              >
                ${label}
              </button>
            `,
          )}
        </div>
      </div>
      ${showFilter
        ? html`
            <div class="filter-row">
              <select
                ?disabled=${isTrails && this._locations.length === 0}
                @change=${this._onSelectChange}
              >
                ${selectOptions}
              </select>
            </div>
          `
        : ""}
    `;
  }
}
