import { LitElement, html, css, unsafeCSS } from "lit";
import { customElement, property } from "lit/decorators.js";
import * as L from "leaflet";
import { GeoJSON } from "leaflet";
import leafletCss from "leaflet/dist/leaflet.css?inline";
import type { Post } from "../api.ts";
import { relativeTime, formatDuration, getColorForString, getPillConfig } from "../utils.ts";
import { sharedStyles } from "./shared-styles.ts";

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

  @property({ attribute: false }) post!: Post;
  @property({ type: Boolean }) hideLink = false;

  private _renderGallery() {
    const { images, uri, pds, trail, activityType } = this.post;
    const hasMap = activityType !== null && !!trail?.geo;
    const hasImages = images && images.length > 0;
    if (!hasMap && !hasImages) return html``;
    const did = uri.split("/")[2];
    return html`
      <div class="gallery">
        ${hasMap ? html`<div class="activity-map gallery-map"></div>` : ""}
        ${(images ?? []).map(
          ({ image, alt }) => html`
            <img
              src="${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(image.ref.$link)}"
              alt="${alt ?? ""}"
            />
          `
        )}
      </div>
    `;
  }

  firstUpdated() {
    if (this.post?.activityType !== null && this.post?.trail) {
      const mapEl = this.renderRoot.querySelector(".activity-map") as HTMLDivElement | null;
      if (!mapEl) return;
      const lMap = new L.Map(mapEl, {
        zoomControl: false,
        scrollWheelZoom: false,
        dragging: false,
        doubleClickZoom: false,
      });
      new L.TileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(lMap);
      const layer = new GeoJSON(this.post.trail.geo, {
        style: { color: "#4a7c59", weight: 3, opacity: 0.85 },
      }).addTo(lMap);
      lMap.fitBounds(layer.getBounds(), { maxZoom: 12, padding: [16, 16] });
    }
  }

  private _renderActivity() {
    const post = this.post;
    const activityName = post.activityType?.name || "Activity";
    const pill = getPillConfig(activityName);
    const showElevation = (post.stats?.elevation || 0) > 0;
    const avatarColor = getColorForString(post.author.handle);
    const title = post.title || `${activityName} Activity`;
    return html`
      <div class="card">
        <div class="card-header">
          <div class="avatar" style="background:${avatarColor}">${post.author.initials}</div>
          <div class="user-info">
            <div class="user-name">${post.author.handle}</div>
            <div class="user-meta">
              <span class="pill ${pill.cls}">${activityName}</span>
              <span>· ${relativeTime(post.timestamp)}</span>
            </div>
          </div>
          <div class="distance">${post.stats?.distance ?? "—"} <span>km</span></div>
        </div>
        <div class="activity-title">${title}</div>
        ${this._renderGallery()}
        <div class="card-body">
          ${post.text ? html`<p class="caption">${post.text}</p>` : ""}
          <div class="stats">
            <span>⏱ ${formatDuration(post.stats?.duration ?? null)}</span>
            ${showElevation ? html`<span>📈 ${post.stats?.elevation}m elev</span>` : ""}
            <span>📍 ${post.location?.name ?? "—"}</span>
          </div>
          ${!this.hideLink
            ? html`<a class="view-link" href="?view=post&id=${post.rkey}">View post →</a>`
            : ""}
        </div>
      </div>
    `;
  }

  private _renderTravel() {
    const post = this.post;
    const locationName = post.location?.name ?? "Other";
    const bgColor = getColorForString(locationName);
    const bg = `linear-gradient(to bottom, ${bgColor}88, ${bgColor})`;
    const avatarColor = getColorForString(post.author.handle);
    return html`
      <div class="card">
        <div class="travel-cover" style="background:${bg}">
          <div>
            <div class="travel-cover-location">📍 ${post.location?.name ?? "Travel"}</div>
            <div class="travel-cover-title">${post.title ?? "Travel"}</div>
          </div>
        </div>
        ${this._renderGallery()}
        <div class="card-body">
          <div class="travel-author">
            <div class="avatar" style="background:${avatarColor}">${post.author.initials}</div>
            <div>
              <div class="travel-author-name">${post.author.handle}</div>
              <div class="travel-author-meta">Travel · ${relativeTime(post.timestamp)}</div>
            </div>
          </div>
          <p class="caption">${post.text ?? "No description"}</p>
          ${!this.hideLink
            ? html`<a class="view-link" href="?view=post&id=${post.rkey}">View post →</a>`
            : ""}
        </div>
      </div>
    `;
  }

  render() {
    if (!this.post) return html``;
    return this.post.activityType !== null ? this._renderActivity() : this._renderTravel();
  }
}
