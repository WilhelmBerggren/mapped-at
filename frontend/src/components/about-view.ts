import { LitElement, html, css } from "lit";
import { customElement } from "lit/decorators.js";
import { sharedStyles } from "./shared-styles";
import { navigate } from "../router";

@customElement("about-view")
export class AboutView extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .about-container {
        max-width: var(--feed-max-width);
        margin: 0 auto;
        padding: 16px 16px 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .about-hero {
        background: linear-gradient(
          135deg,
          var(--color-accent-green),
          var(--color-accent-teal)
        );
        border-radius: var(--radius-card);
        padding: 24px 20px;
        color: #fff;
      }

      .about-hero-label {
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        opacity: 0.75;
        margin-bottom: 6px;
      }

      .about-hero-title {
        font-size: 28px;
        font-weight: 800;
        margin-bottom: 6px;
        letter-spacing: -0.5px;
      }

      .about-hero-tagline {
        font-size: 13px;
        opacity: 0.85;
        line-height: 1.5;
      }

      .about-ctas {
        display: flex;
        gap: 8px;
        margin-top: 16px;
      }

      .about-cta-primary {
        background: var(--color-accent-green);
        color: #fff;
        border: none;
        border-radius: 6px;
        padding: 8px 16px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }

      .about-cta-secondary {
        background: var(--color-bg);
        color: var(--color-text-primary);
        border: 1px solid var(--color-border);
        border-radius: 6px;
        padding: 8px 16px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
      }

      .about-cta-primary:hover {
        opacity: 0.9;
      }

      .about-cta-secondary:hover {
        background: var(--color-card);
      }
    `,
  ];

  private _goTrails() {
    navigate({ view: "trails" });
  }

  private _goFeed() {
    navigate({ view: "feed" });
  }

  render() {
    return html`
      <div class="about-container">
        <div class="about-hero">
          <div class="about-hero-label">Welcome to</div>
          <div class="about-hero-title">mapped.at</div>
          <div class="about-hero-tagline">
            Trails and activities, built on the open AT protocol
          </div>
        </div>
        <div class="card">
          <div class="card-body">
            <p class="caption">
              Browse community trails, log your activities, and connect with
              other adventurers — all on a decentralised, open network.
            </p>
            <div class="about-ctas">
              <button class="about-cta-primary" @click=${this._goTrails}>
                Browse Trails →
              </button>
              <button class="about-cta-secondary" @click=${this._goFeed}>
                View Activity
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
