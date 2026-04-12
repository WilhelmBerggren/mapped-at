import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { sharedStyles } from "./shared-styles.ts";
import {
  collectPostRefs,
  fetchPosts,
  fetchTrails,
  MAPPED_AT_DID,
  type PostRecord,
  type TrailRecord,
} from "../api.ts";

@customElement("trail-detail")
export class TrailDetail extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .related-posts {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
    `,
  ];

  @property() trailId: string | null = null;

  @state() private _trail: TrailRecord | null = null;
  @state() private _relatedPosts: PostRecord[] = [];
  @state() private _loading = true;
  @state() private _error = false;

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  private async _load() {
    this._loading = true;
    this._error = false;
    if (!this.trailId) {
      this._loading = false;
      this._error = true;
      return;
    }
    try {
      const [data] = await fetchTrails([
        { did: MAPPED_AT_DID, rkey: this.trailId },
      ]);
      this._trail = data;
      const backlinks = await collectPostRefs(this._trail.uri);
      console.log("Backlinks for trail", this._trail.uri, backlinks);
      const posts = await fetchPosts(backlinks);
      console.log("Fetched posts for backlinks:", posts);
      this._relatedPosts = posts;
    } catch {
      this._loading = false;
      this._error = true;
    }

    this._loading = false;
  }

  render() {
    return html`
      <div class="detail-page">
        <button class="back-btn" @click=${() => history.back()}>← Back</button>
        ${this._loading
          ? html`<div
              class="skeleton-map"
              style="border-radius:12px;margin-top:12px"
            ></div>`
          : this._error
            ? html`<p class="not-found">Failed to load trail.</p>`
            : this._trail
              ? html`
                  <trail-card
                    .trail=${this._trail}
                    .trailKey=${this._trail.uri.split("/").slice(-1)[0]}
                    .hideLink=${true}
                  ></trail-card>
                  <div class="related-posts">
                    ${this._relatedPosts.length > 0
                      ? html`
                          <h3 class="detail-section-heading">
                            Posts on this trail
                          </h3>
                          ${this._relatedPosts.map(
                            (post) =>
                              html`<activity-card
                                .post=${post}
                              ></activity-card>`,
                          )}
                        `
                      : ""}
                  </div>
                `
              : html`<p class="not-found">Trail not found.</p>`}
      </div>
    `;
  }
}
