import { LitElement, html, css } from "lit";
import { customElement } from "lit/decorators.js";

@customElement("app-nav")
export class AppNav extends LitElement {
  static styles = css`
    .nav {
      position: sticky;
      top: 0;
      z-index: 1001;
      background: var(--color-card);
      border-bottom: 1px solid var(--color-border);
      height: 56px;
      display: flex;
      align-items: center;
      padding: 0 24px;
      justify-content: space-between;
    }

    .nav-logo {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.3px;
      color: var(--color-text-primary);
      text-decoration: none;
    }

    .nav-logo-icon {
      width: 28px;
      height: 28px;
      background: var(--color-accent-green);
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
    }
  `;

  render() {
    return html`
      <nav class="nav">
        <a class="nav-logo" href=".">
          <div class="nav-logo-icon">🚵</div>
          mapped.at
        </a>
        <atproto-login></atproto-login>
      </nav>
    `;
  }
}
