import { LitElement, html, css } from "lit";
import { customElement, state } from "lit/decorators.js";
import { getSession, OAuthUserAgent } from "@atcute/oauth-browser-client";
import { fetchServiceData, createPost } from "../api.ts";
import { getColorForString } from "../utils.ts";
import { sharedStyles } from "./shared-styles.ts";

@customElement("compose-card")
export class ComposeCard extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .compose-form {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px 16px;
      }
      .compose-top-row {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .compose-selects {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex: 1;
      }
      .compose-selects select {
        appearance: none;
        background: var(--color-card);
        border: 1px solid var(--color-border);
        border-radius: 6px;
        color: var(--color-text-primary);
        font-size: 13px;
        padding: 6px 10px;
        cursor: pointer;
        width: 100%;
      }
      .compose-selects select:focus {
        outline: none;
        border-color: var(--color-accent-green);
      }
      input[type="text"],
      textarea {
        background: var(--color-card);
        border: 1px solid var(--color-border);
        border-radius: 6px;
        color: var(--color-text-primary);
        font-size: 13px;
        padding: 8px 10px;
        font-family: inherit;
        resize: vertical;
      }
      input[type="text"]:focus,
      textarea:focus {
        outline: none;
        border-color: var(--color-accent-green);
      }
      .compose-footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
      }
      .compose-error-msg {
        font-size: 12px;
        color: #c0392b;
        flex: 1;
      }
      .compose-submit {
        padding: 8px 16px;
        background: var(--color-accent-green);
        color: #fff;
        border: none;
        border-radius: 6px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }
      .compose-submit:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .compose-loading {
        padding: 16px;
        color: var(--color-text-secondary);
        font-size: 13px;
      }
    `,
  ];

  @state() private _serviceData: Awaited<ReturnType<typeof fetchServiceData>> | null = null;
  @state() private _submitting = false;
  @state() private _errorMessage = "";
  @state() private _activityType = "";
  @state() private _trail = "";

  connectedCallback() {
    super.connectedCallback();
    fetchServiceData()
      .then((data) => {
        this._serviceData = data;
      })
      .catch(() => {
        this._errorMessage = "Failed to load activities.";
      });
  }

  private async _handleSubmit(e: Event) {
    e.preventDefault();
    if (this._submitting || !this._serviceData) return;

    const form = e.target as HTMLFormElement;
    const titleInput = form.querySelector<HTMLInputElement>('[name="title"]');
    const textInput = form.querySelector<HTMLTextAreaElement>('[name="text"]');

    this._submitting = true;
    this._errorMessage = "";

    try {
      const did = localStorage.getItem("atproto-did")! as `did:${string}:${string}`;
      const handle = localStorage.getItem("atproto-handle") ?? did;
      const session = await getSession(did, { allowStale: false });
      const agent = new OAuthUserAgent(session);

      const activityEntry = this._serviceData.activityMap.get(this._activityType);
      const trailEntry = this._serviceData.trailMap.get(this._trail);

      await createPost(agent, {
        did,
        handle,
        activityEntry,
        trailEntry,
        title: titleInput?.value.trim() || undefined,
        text: textInput?.value.trim() || undefined,
      });

      form.reset();
      this._activityType = "";
      this._trail = "";
    } catch (err: any) {
      this._errorMessage = err.description ?? err.message ?? "Failed to post. Please try again.";
    } finally {
      this._submitting = false;
    }
  }

  render() {
    if (!this._serviceData && !this._errorMessage) {
      return html`
        <div class="card">
          <div class="compose-loading">Loading…</div>
        </div>
      `;
    }

    if (!this._serviceData) {
      return html`
        <div class="card">
          <p class="compose-error-msg">${this._errorMessage}</p>
        </div>
      `;
    }

    const handle = localStorage.getItem("atproto-handle") ?? "";
    const avatarColor = getColorForString(handle);
    const initials = handle
      .split(/[.\-]/)
      .slice(0, 2)
      .map((p) => (p[0] ?? "").toUpperCase())
      .join("");
    const submitDisabled = !this._activityType || !this._trail || this._submitting;

    return html`
      <div class="card">
        <form class="compose-form" @submit=${this._handleSubmit}>
          <div class="compose-top-row">
            <div class="avatar" style="background:${avatarColor}">${initials}</div>
            <div class="compose-selects">
              <select
                name="activityType"
                required
                .value=${this._activityType}
                @change=${(e: Event) => { this._activityType = (e.target as HTMLSelectElement).value; }}
              >
                <option value="">Select type…</option>
                ${this._serviceData.activities.map(
                  (a) => html`<option value="${a.uri}">${a.name}</option>`,
                )}
              </select>
              <select
                name="trail"
                required
                .value=${this._trail}
                @change=${(e: Event) => { this._trail = (e.target as HTMLSelectElement).value; }}
              >
                <option value="">Select trail…</option>
                ${this._serviceData.trails.map(
                  (t) => html`<option value="${t.uri}">${t.name}</option>`,
                )}
              </select>
            </div>
          </div>
          <input
            name="title"
            type="text"
            placeholder="Title (optional)"
            maxlength="100"
            autocomplete="off"
            ?disabled=${this._submitting}
          />
          <textarea
            name="text"
            placeholder="What happened? (optional)"
            maxlength="500"
            rows="3"
            ?disabled=${this._submitting}
          ></textarea>
          <div class="compose-footer">
            ${this._errorMessage
              ? html`<p class="compose-error-msg">${this._errorMessage}</p>`
              : ""}
            <button type="submit" class="compose-submit" ?disabled=${submitDisabled}>
              ${this._submitting ? "Posting…" : "Post activity"}
            </button>
          </div>
        </form>
      </div>
    `;
  }
}
