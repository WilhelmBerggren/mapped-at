import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { fetchAll, type Post } from "../api.ts";
import { sharedStyles } from "./shared-styles.ts";

@customElement("post-detail")
export class PostDetail extends LitElement {
  static styles = [sharedStyles];

  @property() postId: string | null = null;

  @state() private _post: Post | null = null;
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
    this._post = data.posts.find((p) => p.rkey === this.postId) ?? null;
    this._loading = false;
  }

  render() {
    return html`
      <div class="detail-page">
        <button class="back-btn" @click=${() => history.back()}>← Back</button>
        ${this._loading
          ? html`<div class="skeleton-map" style="border-radius:12px;margin-top:12px"></div>`
          : this._error
            ? html`<p class="not-found">Failed to load post.</p>`
            : this._post
              ? html`<activity-card .post=${this._post} .hideLink=${true}></activity-card>`
              : html`<p class="not-found">Post not found.</p>`}
      </div>
    `;
  }
}
