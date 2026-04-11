import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { fetchAll, type Post } from "../api.ts";
import { sharedStyles } from "./shared-styles.ts";

@customElement("trail-detail")
export class TrailDetail extends LitElement {
  static styles = [sharedStyles];

  @property() trailId: string | null = null;

  @state() private _trail: any = null;
  @state() private _relatedPosts: Post[] = [];
  @state() private _loading = true;
  @state() private _error = false;

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  private async _load() {
    this._loading = true;
    this._error = false;
    let data;
    try {
      data = await fetchAll();
    } catch {
      this._loading = false;
      this._error = true;
      return;
    }
    this._trail = data.trails.find((t: any) => t.rkey === this.trailId) ?? null;
    this._relatedPosts = data.posts.filter((p) => p.trail?.rkey === this.trailId);
    this._loading = false;
  }

  render() {
    return html`
      <div class="detail-page">
        <button class="back-btn" @click=${() => history.back()}>← Back</button>
        ${this._loading
          ? html`<div class="skeleton-map" style="border-radius:12px;margin-top:12px"></div>`
          : this._error
            ? html`<p class="not-found">Failed to load trail.</p>`
            : this._trail
              ? html`
                  <trail-card
                    .trail=${this._trail}
                    .trailKey=${this._trail.rkey}
                    .hideLink=${true}
                  ></trail-card>
                  ${this._relatedPosts.length > 0
                    ? html`
                        <h3 class="detail-section-heading">Posts on this trail</h3>
                        ${this._relatedPosts.map(
                          (post) => html`<activity-card .post=${post}></activity-card>`,
                        )}
                      `
                    : ""}
                `
              : html`<p class="not-found">Trail not found.</p>`}
      </div>
    `;
  }
}
