import { LitElement, html, css, unsafeCSS } from "lit";
import { customElement, property } from "lit/decorators.js";
import * as L from "leaflet";
import { GeoJSON } from "leaflet";
import leafletCss from "leaflet/dist/leaflet.css?inline";
import {
  formatDuration,
  decodePolyline,
} from "../utils.ts";
import { sharedStyles } from "./shared-styles.ts";
import { fetchTrails, MAPPED_AT_DID, type PostRecord } from "../api.ts";

@customElement("activity-card")
export class ActivityCard extends LitElement {
  static styles = [
    sharedStyles,
    unsafeCSS(leafletCss),
    css`
      .user-info {
        flex: 1;
        min-width: 0;
      }
      .user-name {
        font-weight: 600;
        font-size: 14px;
        color: var(--color-text-primary);
      }
      .user-meta {
        font-size: 12px;
        color: var(--color-text-secondary);
        display: flex;
        align-items: center;
        gap: 4px;
        margin-top: 2px;
      }
      .distance {
        margin-left: auto;
        font-size: 18px;
        font-weight: 800;
        color: var(--color-text-primary);
        white-space: nowrap;
      }
      .distance span {
        font-size: 12px;
        font-weight: 500;
        color: var(--color-text-secondary);
      }
      .gallery-map {
        height: 160px;
        width: 240px;
        flex-shrink: 0;
        border-radius: 6px;
        overflow: hidden;
      }
      .activity-title {
        padding: 0 16px 12px;
        font-size: 16px;
        font-weight: 600;
        color: var(--color-text-primary);
        line-height: 1.3;
      }
      .travel-cover {
        height: 160px;
        display: flex;
        align-items: flex-end;
        padding: 14px 16px;
      }
      .travel-cover-location {
        color: rgba(255, 255, 255, 0.8);
        font-size: 11px;
        margin-bottom: 2px;
      }
      .travel-cover-title {
        color: #fff;
        font-size: 17px;
        font-weight: 700;
      }
      .travel-author {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 10px;
      }
      .travel-author .avatar {
        width: 28px;
        height: 28px;
        font-size: 11px;
      }
      .travel-author-name {
        font-weight: 600;
        font-size: 13px;
        color: var(--color-text-primary);
      }
      .travel-author-meta {
        font-size: 11px;
        color: var(--color-text-secondary);
      }
      .gallery {
        display: flex;
        gap: 4px;
        overflow-x: auto;
        padding: 0 16px 12px;
      }
      .gallery img {
        height: 160px;
        width: auto;
        max-width: 240px;
        border-radius: 6px;
        object-fit: cover;
        flex-shrink: 0;
      }
    `,
  ];

  @property({ attribute: false }) post!: PostRecord;
  @property({ type: Boolean }) hideLink = false;

  private _renderGallery() {
    const { images, uri, pds } = this.post;
    const did = uri.split("/")[2];
    return html`
      <div class="gallery">
        <div class="activity-map gallery-map"></div>
        ${(images ?? []).map(
          ({ image, alt }) => html`
            <img
              src="${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(
                did,
              )}&cid=${encodeURIComponent(image.ref.$link)}"
              alt="${alt ?? ""}"
            />
          `,
        )}
      </div>
    `;
  }

  async firstUpdated() {
    if (this.post?.trail) {
      const [trail] = await fetchTrails([
        { did: MAPPED_AT_DID, rkey: this.post.trail.uri.split("/").pop()! },
      ]);
      const mapEl = this.renderRoot.querySelector(
        ".activity-map",
      ) as HTMLDivElement | null;
      if (!mapEl || !trail?.polyline) return;
      const lMap = new L.Map(mapEl, {
        zoomControl: false,
        scrollWheelZoom: false,
        dragging: false,
        doubleClickZoom: false,
      });
      new L.TileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(lMap);
      const layer = new GeoJSON(decodePolyline(trail.polyline), {
        style: { color: "#4a7c59", weight: 3, opacity: 0.85 },
      }).addTo(lMap);
      lMap.fitBounds(layer.getBounds(), { maxZoom: 12, padding: [16, 16] });
    }
  }

  render() {
    const post = this.post;
    const activityName = post.activity || "Activity";
    // const pill = getPillConfig(activityName);
    const showElevation = (post.stats?.elevation || 0) > 0;
    // const avatarColor = getColorForString(post.author.handle);
    const title = post.title || `${activityName} Activity`;
    return html`
      <div class="card">
        <div class="card-header">
          <!-- <div class="avatar" style="background:$ {avatarColor}">
            $ {post.author.initials}
          </div>
          <div class="user-info">
            <div class="user-name">$ {post.author.handle}</div>
            <div class="user-meta">
              <span class="pill $ {pill.cls}">${activityName}</span>
              <span>· $ {relativeTime(post.timestamp)}</span>
            </div>
          </div>
          <div class="distance">
            ${post.stats?.distance ?? "—"} <span>km</span>
          </div> -->
        </div>
        <div class="activity-title">${title}</div>
        ${this._renderGallery()}
        <div class="card-body">
          ${post.text ? html`<p class="caption">${post.text}</p>` : ""}
          <div class="stats">
            <span>⏱ ${formatDuration(post.stats?.duration ?? null)}</span>
            ${showElevation
              ? html`<span>📈 ${post.stats?.elevation}m elev</span>`
              : ""}
            <span>📍 ${post.location?.name ?? "—"}</span>
          </div>
          ${!this.hideLink
            ? html`<a
                class="view-link"
                href="?view=post&id=${encodeURIComponent(post.uri)}"
                >View post →</a
              >`
            : ""}
        </div>
      </div>
    `;
  }
}
