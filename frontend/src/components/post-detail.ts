import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { sharedStyles } from "./shared-styles.ts";
import { fetchPostByUri, type PostRecord } from "../api.ts";

@customElement("post-detail")
export class PostDetail extends LitElement {
  static styles = [sharedStyles];

  @property() postId: string | null = null;

  @state() private _post: PostRecord | null = null;
  @state() private _loading = true;
  @state() private _error = false;

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  private async _load() {
    this._loading = true;
    this._error = false;
    if (!this.postId) {
      this._loading = false;
      return;
    }
    try {
      this._post = await fetchPostByUri(this.postId);
    } catch {
      this._loading = false;
      this._error = true;
      return;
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
            ? html`<p class="not-found">Failed to load post.</p>`
            : this._post
              ? html`<activity-card
                  .post=${this._post}
                  .hideLink=${true}
                ></activity-card>`
              : html`<p class="not-found">Post not found.</p>`}
      </div>
    `;
  }
}
