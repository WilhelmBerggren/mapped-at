import { css } from "lit";

export const sharedStyles = css`
  /* ── Card shell ──────────────────────────────────────────────── */
  .card {
    background: var(--color-card);
    border-radius: var(--radius-card);
    overflow: hidden;
    box-shadow: var(--shadow-card);
  }

  .card-header {
    padding: 14px 16px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .card-body {
    padding: 12px 16px 14px;
  }

  /* ── Avatar ──────────────────────────────────────────────────── */
  .avatar {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font-weight: 700;
    font-size: 14px;
    flex-shrink: 0;
  }

  /* ── Activity type pills ─────────────────────────────────────── */
  .pill {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 20px;
    font-weight: 600;
    white-space: nowrap;
  }
  .pill-green {
    background: #eef5f0;
    color: var(--color-accent-green);
  }
  .pill-brown {
    background: #faf3ec;
    color: var(--color-accent-brown);
  }
  .pill-teal {
    background: #ecf5f7;
    color: var(--color-accent-teal);
  }
  .pill-gray {
    background: #f0f0f0;
    color: #666;
  }

  @media (prefers-color-scheme: dark) {
    .pill-green {
      background: #1e3528;
    }
    .pill-brown {
      background: #2e1e10;
    }
    .pill-teal {
      background: #0e2428;
    }
    .pill-gray {
      background: #2a2826;
      color: #8a8480;
    }
  }

  /* ── Text utilities ──────────────────────────────────────────── */
  .caption {
    font-size: 13px;
    color: var(--color-text-primary);
    line-height: 1.5;
    margin-bottom: 10px;
  }

  @media (prefers-color-scheme: dark) {
    .caption {
      color: #a09890;
    }
  }

  .stats {
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
  }
  .stats span {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .view-link {
    display: inline-block;
    margin-top: 0.5rem;
    font-size: 0.85rem;
    color: var(--color-text-secondary);
    text-decoration: none;
  }
  .view-link:hover {
    text-decoration: underline;
  }

  /* ── Skeleton loading ────────────────────────────────────────── */
  @keyframes shimmer {
    0% {
      background-position: 200% 0;
    }
    100% {
      background-position: -200% 0;
    }
  }

  .skeleton-circle {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    flex-shrink: 0;
    background: linear-gradient(90deg, #ece8e2 25%, #f5f2ee 50%, #ece8e2 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  .skeleton-lines {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .skeleton-line {
    height: 12px;
    border-radius: 4px;
    background: linear-gradient(90deg, #ece8e2 25%, #f5f2ee 50%, #ece8e2 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  .skeleton-line.w80 {
    width: 80%;
  }
  .skeleton-line.w60 {
    width: 60%;
  }
  .skeleton-line.w50 {
    width: 50%;
  }
  .skeleton-line.w40 {
    width: 40%;
  }

  .skeleton-map {
    height: 140px;
    background: linear-gradient(90deg, #ece8e2 25%, #f5f2ee 50%, #ece8e2 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  /* ── Detail pages ────────────────────────────────────────────── */
  .detail-page {
    max-width: 480px;
    margin: 0 auto;
    padding: 1rem;
  }

  .back-btn {
    background: none;
    border: none;
    color: var(--color-text-secondary);
    cursor: pointer;
    font-size: 0.9rem;
    margin-bottom: 1rem;
    padding: 0;
  }

  .back-btn:hover {
    color: var(--color-text-primary);
  }

  .not-found {
    color: var(--color-text-secondary);
    text-align: center;
    margin-top: 2rem;
  }

  .detail-section-heading {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--color-text-secondary);
    margin: 1.5rem 0 0.75rem;
    padding: 0;
  }
`;
