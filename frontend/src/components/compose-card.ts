import { LitElement, html, css } from "lit";
import { customElement, state } from "lit/decorators.js";
import { getSession, OAuthUserAgent } from "@atcute/oauth-browser-client";
import { fetchServiceData, fetchPds, createPost } from "../api.ts";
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
      .stats-row {
        display: flex;
        gap: 8px;
      }
      .stats-row label {
        display: flex;
        flex-direction: column;
        gap: 2px;
        flex: 1;
        font-size: 11px;
        color: var(--color-text-secondary);
      }
      .stats-row input {
        width: 100%;
        box-sizing: border-box;
      }
      .image-previews {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .image-preview-item {
        display: flex;
        flex-direction: column;
        gap: 4px;
        width: 80px;
      }
      .image-preview-item img {
        width: 80px;
        height: 60px;
        object-fit: cover;
        border-radius: 4px;
        border: 1px solid var(--color-border);
      }
      .image-preview-item input {
        font-size: 11px;
        padding: 2px 4px;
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

  @state() private _serviceData: Awaited<
    ReturnType<typeof fetchServiceData>
  > | null = null;
  @state() private _submitting = false;
  @state() private _errorMessage = "";
  @state() private _activityType = "";
  @state() private _trail = "";
  @state() private _images: Array<{
    file: File;
    alt: string;
    previewUrl: string;
  }> = [];
  @state() private _userPds: string | null = null;

  connectedCallback() {
    super.connectedCallback();
    fetchServiceData()
      .then((data) => {
        this._serviceData = data;
      })
      .catch(() => {
        this._errorMessage = "Failed to load activities.";
      });

    const did = localStorage.getItem("atproto-did");
    if (did) {
      fetchPds(did).then((pds) => {
        this._userPds = pds;
      });
    }
  }

  private _onFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    for (const img of this._images) URL.revokeObjectURL(img.previewUrl);
    this._images = Array.from(input.files ?? []).map((file) => ({
      file,
      alt: "",
      previewUrl: URL.createObjectURL(file),
    }));
  }

  private _onAltChange(index: number, value: string) {
    this._images = this._images.map((img, i) =>
      i === index ? { ...img, alt: value } : img,
    );
  }

  private async _handleSubmit(e: Event) {
    e.preventDefault();
    if (this._submitting || !this._serviceData) return;

    const form = e.target as HTMLFormElement;
    const titleInput = form.querySelector<HTMLInputElement>('[name="title"]');
    const textInput = form.querySelector<HTMLTextAreaElement>('[name="text"]');
    const distanceKm = parseFloat(
      form.querySelector<HTMLInputElement>('[name="distance"]')?.value ?? "",
    );
    const durationMin = parseFloat(
      form.querySelector<HTMLInputElement>('[name="duration"]')?.value ?? "",
    );
    const elevationM = parseFloat(
      form.querySelector<HTMLInputElement>('[name="elevation"]')?.value ?? "",
    );
    const stats = {
      distance:
        !isNaN(distanceKm) && distanceKm > 0
          ? Math.round(distanceKm * 1000)
          : undefined,
      duration:
        !isNaN(durationMin) && durationMin > 0
          ? Math.round(durationMin * 60)
          : undefined,
      elevation:
        !isNaN(elevationM) && elevationM !== 0
          ? Math.round(elevationM)
          : undefined,
    };

    this._submitting = true;
    this._errorMessage = "";

    try {
      const did = localStorage.getItem(
        "atproto-did",
      )! as `did:${string}:${string}`;
      const handle = localStorage.getItem("atproto-handle") ?? did;
      const session = await getSession(did, { allowStale: false });
      const agent = new OAuthUserAgent(session);

      const activityEntry = this._serviceData.activityMap.get(
        this._activityType,
      );
      const trailEntry = this._serviceData.trailMap.get(this._trail);

      if (!this._userPds) {
        this._errorMessage = "Could not determine your PDS. Please try again.";
        return;
      }
      if (!activityEntry || !trailEntry) {
        this._errorMessage = "Could not find selected activity or trail.";
        return;
      }

      await createPost(agent, {
        did,
        handle,
        pds: this._userPds,
        activityEntry,
        trailEntry,
        title: titleInput?.value.trim() || undefined,
        text: textInput?.value.trim() || undefined,
        images:
          this._images.length > 0
            ? this._images.map(({ file, alt }) => ({
                file,
                alt: alt || undefined,
              }))
            : undefined,
        stats: Object.values(stats).some((v) => v !== undefined)
          ? stats
          : undefined,
      });

      for (const img of this._images) URL.revokeObjectURL(img.previewUrl);

      form.reset();
      this._activityType = "";
      this._trail = "";
      this._images = [];
    } catch (err: any) {
      this._errorMessage =
        err.description ?? err.message ?? "Failed to post. Please try again.";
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
    const submitDisabled =
      !this._activityType || !this._trail || this._submitting;

    return html`
      <div class="card">
        <form class="compose-form" @submit=${this._handleSubmit}>
          <div class="compose-top-row">
            <div class="avatar" style="background:${avatarColor}">
              ${initials}
            </div>
            <div class="compose-selects">
              <select
                name="activityType"
                required
                .value=${this._activityType}
                @change=${(e: Event) => {
                  this._activityType = (e.target as HTMLSelectElement).value;
                }}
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
                @change=${(e: Event) => {
                  this._trail = (e.target as HTMLSelectElement).value;
                }}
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
          <div class="stats-row">
            <label>
              Distance (km)
              <input
                name="distance"
                type="number"
                min="0"
                step="0.1"
                placeholder="0.0"
                ?disabled=${this._submitting}
              />
            </label>
            <label>
              Duration (min)
              <input
                name="duration"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                ?disabled=${this._submitting}
              />
            </label>
            <label>
              Elevation (m)
              <input
                name="elevation"
                type="number"
                step="1"
                placeholder="0"
                ?disabled=${this._submitting}
              />
            </label>
          </div>
          <input
            type="file"
            accept="image/*"
            multiple
            ?disabled=${this._submitting}
            @change=${this._onFileChange}
          />
          ${this._images.length > 0
            ? html`
                <div class="image-previews">
                  ${this._images.map(
                    (img, i) => html`
                      <div class="image-preview-item">
                        <img src="${img.previewUrl}" alt="${img.alt}" />
                        <input
                          type="text"
                          placeholder="Alt text"
                          maxlength="1000"
                          .value=${img.alt}
                          @input=${(e: Event) =>
                            this._onAltChange(
                              i,
                              (e.target as HTMLInputElement).value,
                            )}
                          ?disabled=${this._submitting}
                        />
                      </div>
                    `,
                  )}
                </div>
              `
            : ""}
          <div class="compose-footer">
            ${this._errorMessage
              ? html`<p class="compose-error-msg">${this._errorMessage}</p>`
              : ""}
            <button
              type="submit"
              class="compose-submit"
              ?disabled=${submitDisabled}
            >
              ${this._submitting ? "Posting…" : "Post activity"}
            </button>
          </div>
        </form>
      </div>
    `;
  }
}
