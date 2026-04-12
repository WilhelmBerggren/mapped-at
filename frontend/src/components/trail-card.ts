import { LitElement, html, css, unsafeCSS } from "lit";
import { customElement, property } from "lit/decorators.js";
import * as L from "leaflet";
import { GeoJSON } from "leaflet";
import leafletCss from "leaflet/dist/leaflet.css?inline";
import { decodePolyline } from "../utils.ts";
import { sharedStyles } from "./shared-styles.ts";
import type { TrailRecord } from "../api.ts";

@customElement("trail-card")
export class TrailCard extends LitElement {
  static styles = [
    sharedStyles,
    unsafeCSS(leafletCss),
    css`
      .trail-map {
        height: 200px;
        width: 100%;
      }
      .trail-title {
        font-size: 16px;
        font-weight: 600;
        color: var(--color-text-primary);
        line-height: 1.3;
      }
      .trail-header-content {
        display: flex;
        align-items: center;
        gap: 10px;
        flex: 1;
        min-width: 0;
      }
      .trail-info {
        display: flex;
        gap: 16px;
        flex-wrap: wrap;
      }
      .trail-info span {
        font-size: 13px;
        color: var(--color-text-secondary);
      }
    `,
  ];

  @property({ attribute: false }) trail: TrailRecord | null = null;
  @property() trailKey: string = "";
  @property({ type: Boolean }) hideLink = false;

  firstUpdated() {
    console.log("TrailCard firstUpdated with trail:", this.trail);
    if (!this.trail?.polyline) {
      console.log(
        "Trail has no polyline, skipping map initialization",
        this.trail,
      );
      return;
    }
    const mapEl = this.renderRoot.querySelector(
      ".trail-map",
    ) as HTMLDivElement | null;
    if (!mapEl) return;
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
    const layer = new GeoJSON(decodePolyline(this.trail.polyline), {
      style: { color: "#4a7c59", weight: 3, opacity: 0.85 },
      pointToLayer: (_feature, latlng) =>
        L.circleMarker(latlng, {
          radius: 6,
          fillColor: "#4a7c59",
          color: "#fff",
          weight: 2,
          opacity: 1,
          fillOpacity: 0.8,
        }),
    }).addTo(lMap);
    lMap.fitBounds(layer.getBounds(), { maxZoom: 12, padding: [16, 16] });
  }

  render() {
    if (!this.trail || !this.trailKey) return html``;
    // const pill = this.trail.activity ? getPillConfig(this.trail.activityType.name) : null;
    return html`
      <div class="card">
        <div class="card-header">
          <div class="trail-header-content">
            <div class="trail-title">${this.trail.name || "Unknown Trail"}</div>
          </div>
        </div>
        <div class="trail-map"></div>
        <div class="card-body">
          <div class="trail-info">
            ${!this.hideLink
              ? html`<a class="view-link" href="?view=trail&id=${this.trailKey}"
                  >View trail →</a
                >`
              : ""}
          </div>
        </div>
      </div>
    `;
  }
}
