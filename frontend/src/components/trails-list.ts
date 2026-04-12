import { LitElement, html, css } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { sharedStyles } from "./shared-styles";
import { fetchServiceData } from "../api";
import { skeletonCards } from "../utils";

type Trail = Awaited<ReturnType<typeof fetchServiceData>>["trails"][number];

@customElement("trails-list")
export class TrailsList extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .trails-container {
        max-width: var(--feed-max-width);
        margin: 0 auto;
        padding: 24px 16px;
      }

      .trails-list {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
    `,
  ];

  @property({ attribute: "data-filter" }) filter = "";
  @state() private _trails: Trail[] | null = null;
  @state() private _error = false;

  private _onServiceData: () => void = () => {};

  connectedCallback() {
    super.connectedCallback();
    this._onServiceData = () => this._load();
    document.addEventListener("mapped:servicedata", this._onServiceData);
    this._load();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener("mapped:servicedata", this._onServiceData);
  }

  updated(changedProperties: Map<string, unknown>) {
    if (
      changedProperties.has("filter") &&
      changedProperties.get("filter") !== undefined
    ) {
      this._load();
    }
  }

  private async _load() {
    this._error = false;
    let data: Awaited<ReturnType<typeof fetchServiceData>>;
    try {
      data = await fetchServiceData();
    } catch {
      this._error = true;
      return;
    }
    const filter = this.filter;
    this._trails = filter
      ? data.trails.filter((t) =>
          t.locations.some((l: { rkey: string }) => l.rkey === filter),
        )
      : data.trails;
  }

  render() {
    let content;
    if (this._error) {
      content = html`<p style="text-align:center;color:#999;padding:32px">
        Failed to load trails.
      </p>`;
    } else if (this._trails === null) {
      content = html`${unsafeHTML(skeletonCards(3))}`;
    } else {
      content = this._trails.map(
        (trail) =>
          html`<trail-card
            .trailKey=${trail.rkey}
            .trail=${trail}
          ></trail-card>`,
      );
    }

    return html`
      <div class="trails-container">
        <div class="trails-list">${content}</div>
      </div>
    `;
  }
}
