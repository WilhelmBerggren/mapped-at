import L, { GeoJSON } from 'leaflet';
import {
  configureOAuth,
  createAuthorizationUrl,
  finalizeAuthorization,
  getSession,
  deleteStoredSession,
  OAuthUserAgent,
} from '@atcute/oauth-browser-client';
import {
  CompositeDidDocumentResolver,
  LocalActorResolver,
  PlcDidDocumentResolver,
  WebDidDocumentResolver,
  XrpcHandleResolver,
} from '@atcute/identity-resolver';

// ── ATProto OAuth configuration ───────────────────────────────────
configureOAuth({
  metadata: {
    client_id: 'https://wilb.tngl.io/oauth-client-metadata.json',
    redirect_uri: 'https://wilb.tngl.io',
  },
  identityResolver: new LocalActorResolver({
    handleResolver: new XrpcHandleResolver({
      serviceUrl: 'https://public.api.bsky.app',
    }),
    didDocumentResolver: new CompositeDidDocumentResolver({
      methods: {
        plc: new PlcDidDocumentResolver(),
        web: new WebDidDocumentResolver(),
      },
    }),
  }),
});

// ── Placeholder data ──────────────────────────────────────────────
const POSTS = [
  {
    id: '1',
    type: 'activity',
    user: { name: 'Sam K.', initials: 'SK', color: '#4a7c59' },
    activity: 'Hiking',
    location: 'Blue Ridge, VA',
    timestamp: new Date(Date.now() - 5 * 3600 * 1000),
    caption: 'Perfect morning on the ridge trail. The fog was rolling in just as I reached the summit.',
    stats: { distance: 12.4, duration: '3h 42m', elevation: 480 },
    geo: { type: 'Feature', geometry: { type: 'Point', coordinates: [-80.02, 37.17] } },
  },
  {
    id: '2',
    type: 'activity',
    user: { name: 'Alex R.', initials: 'AR', color: '#8b5e3c' },
    activity: 'Cycling',
    location: "Alpe d'Huez, FR",
    timestamp: new Date(Date.now() - 26 * 3600 * 1000),
    caption: null,
    stats: { distance: 62.4, duration: '2h 18m', elevation: 820 },
    geo: {
      type: 'Feature', geometry: {
        type: 'LineString', coordinates: [
          [6.027, 45.055],
          [6.034, 45.061],
          [6.042, 45.067],
          [6.051, 45.073],
          [6.060, 45.080],
          [6.071, 45.091],
        ]
      }
    },
  },
  {
    id: '3',
    type: 'travel',
    user: { name: 'Maria L.', initials: 'ML', color: '#6b8f71' },
    activity: 'Travel',
    location: 'Torres del Paine, Chile',
    timestamp: new Date(Date.now() - 3 * 24 * 3600 * 1000),
    caption: 'Woke up to frost on the tent and an absolutely still lake. The kind of morning that makes you forget what day it is.',
    coverColor: '#4a7c59',
    tripTitle: 'Week 2 in Patagonia',
    stats: null,
  },
  {
    id: '4',
    type: 'activity',
    user: { name: 'Jordan P.', initials: 'JP', color: '#2e7d8a' },
    activity: 'Kayaking',
    location: 'Puget Sound, WA',
    timestamp: new Date(Date.now() - 2 * 24 * 3600 * 1000),
    caption: 'Spotted a seal colony on the eastern shore. Paddled for 3 hours without checking my phone once.',
    stats: { distance: 18.2, duration: '3h 05m', elevation: 0 },
    geo: { type: 'Feature', geometry: { type: 'Point', coordinates: [-122.42, 47.65] } },
  },
  {
    id: '5',
    type: 'activity',
    user: { name: 'Sam K.', initials: 'SK', color: '#4a7c59' },
    activity: 'Running',
    location: 'Shenandoah NP, VA',
    timestamp: new Date(Date.now() - 4 * 24 * 3600 * 1000),
    caption: null,
    stats: { distance: 9.2, duration: '52m', elevation: 320 },
    geo: { type: 'Feature', geometry: { type: 'Point', coordinates: [-78.35, 38.53] } },
  },
  {
    id: '6',
    type: 'travel',
    user: { name: 'Alex R.', initials: 'AR', color: '#8b5e3c' },
    activity: 'Travel',
    location: 'Dolomites, Italy',
    timestamp: new Date(Date.now() - 7 * 24 * 3600 * 1000),
    caption: 'Three passes in two days. My legs are destroyed but the views were worth every metre of climbing.',
    coverColor: '#5a6e8a',
    tripTitle: 'Dolomites Traverse',
    stats: null,
  },
  {
    id: '7',
    type: 'activity',
    user: { name: 'Jordan P.', initials: 'JP', color: '#2e7d8a' },
    activity: 'Hiking',
    location: 'Olympic NP, WA',
    timestamp: new Date(Date.now() - 9 * 24 * 3600 * 1000),
    caption: 'Hoh Rainforest to Hurricane Ridge in one push. Absolutely brutal. Would do again.',
    stats: { distance: 28.7, duration: '9h 15m', elevation: 1240 },
    geo: { type: 'Feature', geometry: { type: 'Point', coordinates: [-123.60, 47.80] } },
  },
];

// ── relativeTime helper ───────────────────────────────────────────
// Uses Intl.RelativeTimeFormat to produce "5 hours ago", "yesterday", etc.
function relativeTime(date) {
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const diffSeconds = (date - Date.now()) / 1000;
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return rtf.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return 'just now';
}

// ── Activity type pill configuration ─────────────────────────────
const PILL_CONFIG = {
  Hiking: { emoji: '🥾', cls: 'pill-green' },
  Running: { emoji: '🏃', cls: 'pill-green' },
  Cycling: { emoji: '🚴', cls: 'pill-brown' },
  Kayaking: { emoji: '🛶', cls: 'pill-teal' },
  Travel: { emoji: '✈️', cls: 'pill-gray' },
};

// ── <atproto-login> ───────────────────────────────────────────────
class AtprotoLogin extends HTMLElement {
  _handle = null; // null = logged out; handle string = logged in

  connectedCallback() {
    this.attachShadow({ mode: 'open' });
    this._render();
    this._init();
  }

  // ── Rendering ────────────────────────────────────────────────────

  _render() {
    this.shadowRoot.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      ${this._handle
        ? `<button class="login-handle">@${this._handle}</button>`
        : `<button class="login-btn">Sign in</button>`
      }
      <dialog class="login-dialog">
        ${this._handle ? /*html*/`
          <div class="login-logout">
            <p class="login-logout-handle">@${this._handle}</p>
            <button class="login-logout-btn">Sign out</button>
          </div>
        ` : /*html*/`
          <form>
            <h2>Sign in</h2>
            <label>
              Handle
              <input name="handle" type="text" placeholder="you.bsky.social"
                     autocomplete="username" spellcheck="false" autofocus>
            </label>
            <button type="submit" class="login-dialog-submit">Continue</button>
            <p class="login-error"></p>
          </form>
        `}
      </dialog>
    `;
    this._attachListeners();
    if (!this._handle) {
      this.shadowRoot.querySelector('input[name="handle"]')?.focus();
    }
  }

  // ── Event wiring ─────────────────────────────────────────────────

  _attachListeners() {
    const dialog = this.shadowRoot.querySelector('dialog');

    this.shadowRoot.querySelector(this._handle ? '.login-handle' : '.login-btn')
      .addEventListener('click', () => dialog.showModal());

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });

    if (this._handle) {
      this.shadowRoot.querySelector('.login-logout-btn')
        .addEventListener('click', () => this._logout());
    } else {
      const form = this.shadowRoot.querySelector('form');
      const errorEl = this.shadowRoot.querySelector('.login-error');

      dialog.addEventListener('close', () => {
        errorEl.style.display = 'none';
        errorEl.textContent = '';
        form.reset();
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const identifier = form.handle.value.trim().replace(/^@/, '');
        const submitBtn = form.querySelector('.login-dialog-submit');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Redirecting…';
        errorEl.style.display = 'none';
        try {
          sessionStorage.setItem('atproto-pending-handle', identifier);
          const authUrl = await createAuthorizationUrl({
            target: { type: 'account', identifier },
            scope: 'atproto',
          });
          await new Promise(r => setTimeout(r, 200));
          window.location.assign(authUrl);
        } catch (err) {
          sessionStorage.removeItem('atproto-pending-handle');
          errorEl.textContent = err.message ?? 'Authorization failed';
          errorEl.style.display = 'block';
          submitBtn.disabled = false;
          submitBtn.textContent = 'Continue';
        }
      });
    }
  }

  // ── Auth ─────────────────────────────────────────────────────────

  async _init() {
    const params = new URLSearchParams(location.hash.slice(1));

    if (params.has('code') && params.has('state')) {
      // Returning from OAuth authorization server
      history.replaceState(null, '', location.pathname + location.search);
      try {
        const { session } = await finalizeAuthorization(params);
        const did = session.info.sub;
        const handle = sessionStorage.getItem('atproto-pending-handle') ?? did;
        sessionStorage.removeItem('atproto-pending-handle');
        localStorage.setItem('atproto-did', did);
        localStorage.setItem('atproto-handle', handle);
        this._handle = handle;
        this._render();
      } catch (err) {
        // Finalization failed — show error in the login dialog
        this._render();
        const errorEl = this.shadowRoot.querySelector('.login-error');
        if (errorEl) {
          errorEl.textContent = err.message ?? 'Authorization failed';
          errorEl.style.display = 'block';
          this.shadowRoot.querySelector('dialog').showModal();
        }
      }
      return;
    }

    // Resume existing session
    const did = localStorage.getItem('atproto-did');
    if (!did) return;
    try {
      await getSession(did, { allowStale: true });
      this._handle = localStorage.getItem('atproto-handle') ?? did;
      this._render();
    } catch {
      localStorage.removeItem('atproto-did');
      localStorage.removeItem('atproto-handle');
    }
  }

  async _logout() {
    const did = localStorage.getItem('atproto-did');
    const btn = this.shadowRoot.querySelector('.login-logout-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Signing out…'; }
    try {
      const session = await getSession(did, { allowStale: true });
      const agent = new OAuthUserAgent(session);
      await agent.signOut();
    } catch {
      if (did) deleteStoredSession(did);
    }
    localStorage.removeItem('atproto-did');
    localStorage.removeItem('atproto-handle');
    this._handle = null;
    this._render();
  }
}

customElements.define('atproto-login', AtprotoLogin);

// ── <app-nav> ─────────────────────────────────────────────────────
class AppNav extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <nav class="nav">
        <a class="nav-logo" href="#">
          <div class="nav-logo-icon">🚵</div>
          mapped.at
        </a>
        <atproto-login></atproto-login>
      </nav>
    `;
  }
}

customElements.define('app-nav', AppNav);

// ── <activity-card> ───────────────────────────────────────────────
// Usage: const el = document.createElement('activity-card');
//        el.post = postObject;   // set before appending to DOM
//        container.appendChild(el);
class ActivityCard extends HTMLElement {
  set post(value) { this._post = value; }

  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    const isActivity = this._post.type !== 'travel';
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      ${isActivity ? '<link rel="stylesheet" href="https://unpkg.com/leaflet@2.0.0-alpha.1/dist/leaflet.css">' : ''}
      ${isActivity ? this._renderActivity(this._post) : this._renderTravel(this._post)}
    `;
    if (isActivity && this._post.geo) {
      const mapEl = shadow.querySelector('.activity-map');
      requestAnimationFrame(() => {
        const lMap = new L.Map(mapEl, {
          zoomControl: false,
          scrollWheelZoom: false,
          dragging: false,
          doubleClickZoom: false,
        });
        new L.TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(lMap);
        const layer = new GeoJSON(this._post.geo, {
          style: { color: '#4a7c59', weight: 3, opacity: 0.85 },
        }).addTo(lMap);
        lMap.fitBounds(layer.getBounds(), { maxZoom: 12, padding: [16, 16] });
      });
    }
  }

  _renderActivity(post) {
    const pill = PILL_CONFIG[post.activity] ?? PILL_CONFIG.Travel;
    const showElevation = post.stats.elevation > 0;
    return /*html*/`
      <div class="card">
        <div class="card-header">
          <div class="avatar" style="background:${post.user.color}">${post.user.initials}</div>
          <div class="user-info">
            <div class="user-name">${post.user.name}</div>
            <div class="user-meta">
              <span class="pill ${pill.cls}">${pill.emoji} ${post.activity}</span>
              <span>· ${relativeTime(post.timestamp)}</span>
            </div>
          </div>
          <div class="distance">${post.stats.distance} <span>km</span></div>
        </div>
        <div class="activity-map"></div>
        <div class="card-body">
          ${post.caption ? `<p class="caption">${post.caption}</p>` : ''}
          <div class="stats">
            <span>⏱ ${post.stats.duration}</span>
            ${showElevation ? `<span>📈 ${post.stats.elevation}m elev</span>` : ''}
            <span>📍 ${post.location}</span>
          </div>
        </div>
      </div>
    `;
  }

  _renderTravel(post) {
    const bg = `linear-gradient(to bottom, ${post.coverColor}88, ${post.coverColor})`;
    return /*html*/`
      <div class="card">
        <div class="travel-cover" style="background:${bg}">
          <div>
            <div class="travel-cover-location">📍 ${post.location}</div>
            <div class="travel-cover-title">${post.tripTitle}</div>
          </div>
        </div>
        <div class="card-body">
          <div class="travel-author">
            <div class="avatar" style="background:${post.user.color}">${post.user.initials}</div>
            <div>
              <div class="travel-author-name">${post.user.name}</div>
              <div class="travel-author-meta">Travel · ${relativeTime(post.timestamp)}</div>
            </div>
          </div>
          <p class="caption">${post.caption}</p>
        </div>
      </div>
    `;
  }
}

customElements.define('activity-card', ActivityCard);

// ── Tab switcher ──────────────────────────────────────────────────
class TabSwitcher extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    this.shadowRoot.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="tabs-container">
        <div role="tablist" class="tabs">
          <button role="tab" aria-selected="true" class="tab active" data-tab="all">
            All Activity
          </button>
          <button role="tab" aria-selected="false" class="tab" data-tab="hiking">
            Hiking
          </button>
          <button role="tab" aria-selected="false" class="tab" data-tab="cycling">
            Cycling
          </button>
          <button role="tab" aria-selected="false" class="tab" data-tab="travel">
            Travel
          </button>
        </div>
      </div>
    `;

    const tabButtons = this.shadowRoot.querySelectorAll('[role="tab"]');
    tabButtons.forEach(button => {
      button.addEventListener('click', (e) => {
        this._switchTab(e.currentTarget);
      });
    });
  }

  _switchTab(button) {
    const previousTab = this.shadowRoot.querySelector('[role="tab"][aria-selected="true"]');
    previousTab.setAttribute('aria-selected', 'false');
    previousTab.classList.remove('active');

    button.setAttribute('aria-selected', 'true');
    button.classList.add('active');

    const tabType = button.dataset.tab;

    // Dispatch event for external listeners
    this.dispatchEvent(new CustomEvent('tab-changed', {
      detail: { tab: tabType },
      bubbles: true,
      composed: true
    }));

    // Update activity feed
    document.querySelector('activity-feed')?.setAttribute('data-filter', tabType);
  }
}

customElements.define('tab-switcher', TabSwitcher);

// ── Tab switcher ──────────────────────────────────────────────────
class ActivityFeed extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="feed"></div>
    `;
    this._render();

    // Watch for filter changes
    const observer = new MutationObserver(() => this._render());
    observer.observe(this, { attributes: true, attributeFilter: ['data-filter'] });
  }

  _getFilteredPosts() {
    const filter = this.getAttribute('data-filter') || 'all';

    if (filter === 'all') return POSTS;

    return POSTS.filter(post => {
      const activityLower = post.activity?.toLowerCase();
      return activityLower === filter;
    });
  }

  _render() {
    const shadow = this.shadowRoot;
    const feed = shadow.querySelector('.feed');
    feed.innerHTML = '';

    const filtered = this._getFilteredPosts();
    for (const post of filtered) {
      const card = document.createElement('activity-card');
      card.post = post;
      feed.appendChild(card);
    }
  }
}

customElements.define('activity-feed', ActivityFeed);
