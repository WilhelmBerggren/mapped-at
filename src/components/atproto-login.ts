import { LitElement, html, css } from "lit";
import { customElement, state, query } from "lit/decorators.js";
import {
  createAuthorizationUrl,
  finalizeAuthorization,
  getSession,
  deleteStoredSession,
  OAuthUserAgent,
} from "@atcute/oauth-browser-client";
import metadata from "../oauth-client-metadata.json" with { type: "json" };
import { createProfile, fetchPds } from "../api.ts";

@customElement("atproto-login")
export class AtprotoLogin extends LitElement {
  static styles = css`
    :host {
      margin-left: auto;
      flex-shrink: 0;
      display: flex;
      align-items: center;
    }

    .login-btn {
      background: none;
      border: none;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
      cursor: pointer;
      padding: 6px 10px;
      border-radius: 6px;
      font-family: inherit;
    }

    .login-btn:hover {
      color: var(--color-text-primary);
      background: var(--color-border);
    }

    .login-handle {
      background: none;
      border: none;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
      cursor: pointer;
      padding: 4px 8px;
      border-radius: 6px;
      font-family: inherit;
    }

    .login-handle:hover {
      color: var(--color-text-primary);
      text-decoration: underline;
    }

    dialog {
      border: none;
      border-radius: var(--radius-card);
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.18);
      padding: 24px;
      width: min(320px, 90vw);
      background: var(--color-card);
      color: var(--color-text-primary);
      font-family: inherit;
    }

    dialog::backdrop {
      background: rgba(0, 0, 0, 0.35);
    }

    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    h2 {
      font-size: 16px;
      font-weight: 700;
      margin-bottom: 4px;
    }

    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }

    input {
      padding: 8px 10px;
      border: 1px solid var(--color-border);
      border-radius: 6px;
      font-size: 14px;
      background: var(--color-bg);
      color: var(--color-text-primary);
      font-family: inherit;
    }

    input:focus {
      outline: 2px solid var(--color-accent-green);
      outline-offset: -1px;
      border-color: transparent;
    }

    .login-dialog-submit {
      padding: 9px 16px;
      background: var(--color-accent-green);
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      font-family: inherit;
    }

    .login-dialog-submit:hover:not(:disabled) {
      filter: brightness(1.08);
    }

    .login-dialog-submit:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .login-error {
      font-size: 12px;
      color: #c0392b;
    }

    .login-logout {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .login-logout-handle {
      font-size: 14px;
      font-weight: 600;
      color: var(--color-text-primary);
    }

    .login-logout-btn {
      padding: 8px 12px;
      background: none;
      border: 1px solid var(--color-border);
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
      cursor: pointer;
      font-family: inherit;
      text-align: left;
    }

    .login-logout-btn:hover {
      background: var(--color-border);
      color: var(--color-text-primary);
    }
  `;

  @state() private _handle: string | null = null;
  @state() private _errorMessage = "";
  @state() private _submitting = false;

  @query("dialog") private _dialog!: HTMLDialogElement;

  connectedCallback() {
    super.connectedCallback();
    this._init();
  }

  private _openDialog() {
    this._dialog.showModal();
  }

  private _onDialogClick(e: MouseEvent) {
    if (e.target === this._dialog) this._dialog.close();
  }

  private _onDialogClose() {
    this._errorMessage = "";
  }

  private async _onSubmit(e: SubmitEvent) {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const identifier = (form.handle as HTMLInputElement).value
      .trim()
      .replace(/^@/, "") as `${string}.${string}`;
    this._submitting = true;
    this._errorMessage = "";
    try {
      sessionStorage.setItem("atproto-pending-handle", identifier);
      const authUrl = await createAuthorizationUrl({
        target: { type: "account", identifier },
        scope: metadata.scope,
      });
      await new Promise((r) => setTimeout(r, 200));
      window.location.assign(authUrl);
    } catch (err: any) {
      sessionStorage.removeItem("atproto-pending-handle");
      this._errorMessage = err.message ?? "Authorization failed";
      this._submitting = false;
    }
  }

  private async _logout() {
    const did = localStorage.getItem("atproto-did") as
      | `did:${string}:${string}`
      | null;
    try {
      if (!did) return;
      const session = await getSession(did, { allowStale: true });
      const agent = new OAuthUserAgent(session);
      await agent.signOut();
    } catch {
      if (did) deleteStoredSession(did);
    }
    localStorage.removeItem("atproto-did");
    localStorage.removeItem("atproto-handle");
    localStorage.removeItem("atproto-pds");
    this._handle = null;
    this._dispatchAuthChange();
  }

  private async _init() {
    const params = new URLSearchParams(location.hash.slice(1));

    if (params.has("code") && params.has("state")) {
      history.replaceState(null, "", location.pathname + location.search);
      try {
        const { session } = await finalizeAuthorization(params);
        const did = session.info.sub;
        const handle = sessionStorage.getItem("atproto-pending-handle") ?? did;
        sessionStorage.removeItem("atproto-pending-handle");
        localStorage.setItem("atproto-did", did);
        localStorage.setItem("atproto-handle", handle);
        this._handle = handle;

        // Resolve PDS, store it, then create profile + register (non-blocking)
        fetchPds(did).then((pds) => {
          if (!pds) return;
          localStorage.setItem("atproto-pds", pds);
          const agent = new OAuthUserAgent(session);
          createProfile(agent, { did, pds }).catch((err) =>
            console.warn("createProfile failed:", err),
          );
        });

        this._dispatchAuthChange();
      } catch (err: any) {
        await this.updateComplete;
        this._errorMessage = err.message ?? "Authorization failed";
        this._dialog.showModal();
      }
      return;
    }

    const did = localStorage.getItem("atproto-did") as
      | `did:${string}:${string}`
      | null;
    if (!did) return;
    try {
      await getSession(did, { allowStale: true });
      this._handle = localStorage.getItem("atproto-handle") ?? did;
      this._dispatchAuthChange();
    } catch {
      localStorage.removeItem("atproto-did");
      localStorage.removeItem("atproto-handle");
    }
  }

  private _dispatchAuthChange() {
    document.dispatchEvent(
      new CustomEvent("mapped:authchange", {
        detail: { handle: this._handle },
      }),
    );
  }

  render() {
    return html`
      ${this._handle
        ? html`<button class="login-handle" @click=${this._openDialog}>
            @${this._handle}
          </button>`
        : html`<button class="login-btn" @click=${this._openDialog}>
            Sign in
          </button>`}
      <dialog @click=${this._onDialogClick} @close=${this._onDialogClose}>
        ${this._handle
          ? html`
              <div class="login-logout">
                <p class="login-logout-handle">@${this._handle}</p>
                <button class="login-logout-btn" @click=${this._logout}>
                  Sign out
                </button>
              </div>
            `
          : html`
              <form @submit=${this._onSubmit}>
                <h2>Sign in</h2>
                <label>
                  Handle
                  <input
                    name="handle"
                    type="text"
                    placeholder="you.bsky.social"
                    autocomplete="username"
                    spellcheck="false"
                    autofocus
                  />
                </label>
                <button
                  type="submit"
                  class="login-dialog-submit"
                  ?disabled=${this._submitting}
                >
                  ${this._submitting ? "Redirecting…" : "Continue"}
                </button>
                ${this._errorMessage
                  ? html`<p class="login-error">${this._errorMessage}</p>`
                  : ""}
              </form>
            `}
      </dialog>
    `;
  }
}
