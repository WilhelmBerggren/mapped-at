import { LitElement, html, css } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { fetchAll, type Post } from "../api.ts";
import { filterPosts, skeletonCards } from "../utils.ts";
import { sharedStyles } from "./shared-styles.ts";

@customElement("activity-feed")
export class ActivityFeed extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .feed {
        max-width: var(--feed-max-width);
        margin: 0 auto;
        padding: 24px 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
    `,
  ];

  @property({ attribute: "data-filter" }) filter = "all";

  @state() private _posts: Post[] = [];
  @state() private _loading = true;
  @state() private _error = false;
  @state() private _loggedIn = false;

  private _onPosts = () => this._load();
  private _onAuthChange = () => this._load();

  connectedCallback() {
    super.connectedCallback();
    this._loggedIn = !!localStorage.getItem("atproto-did");
    document.addEventListener("mapped:posts", this._onPosts);
    document.addEventListener("mapped:authchange", this._onAuthChange);
    this._load();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener("mapped:posts", this._onPosts);
    document.removeEventListener("mapped:authchange", this._onAuthChange);
  }

  updated(changedProps: Map<string, unknown>) {
    if (
      changedProps.has("filter") &&
      changedProps.get("filter") !== undefined
    ) {
      this._load();
    }
  }

  private async _load() {
    this._loading = true;
    this._error = false;
    const did = localStorage.getItem("atproto-did") ?? undefined;
    const pds = localStorage.getItem("atproto-pds") ?? undefined;
    this._loggedIn = !!did;

    if (!did) {
      this._posts = [];
      this._loading = false;
      return;
    }

    let data;
    try {
      data = await fetchAll({ did, pds });
    } catch {
      this._loading = false;
      this._error = true;
      return;
    }
    this._posts = filterPosts(data.posts, this.filter);
    this._loading = false;
  }

  render() {
    if (this._loading) {
      return html`<div class="feed">${unsafeHTML(skeletonCards(3))}</div>`;
    }
    if (this._error) {
      return html`
        <div class="feed">
          <p style="text-align:center;color:#999;padding:32px">
            Failed to load posts.
          </p>
        </div>
      `;
    }
    if (!this._loggedIn) {
      return html`
        <div class="feed">
          <p style="text-align:center;color:#999;padding:32px">
            Sign in to see posts from people you follow.
          </p>
        </div>
      `;
    }
    return html`
      <div class="feed">
        <compose-card></compose-card>
        ${this._posts.map(
          (post) => html`<activity-card .post=${post}></activity-card>`,
        )}
      </div>
    `;
  }
}
