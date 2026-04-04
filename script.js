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
import { getRoute, navigate, onRouteChange } from './router.js';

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

// ── Test data ─────────────────────────────────────────────────────
// Activity types (at.mapped.test.activityType records)
function getActivityTypes() {
  return {
    hiking: { name: 'Hiking', description: 'Walking in natural terrain' },
    running: { name: 'Running', description: 'Running on trails or roads' },
    cycling: { name: 'Cycling', description: 'Riding a bicycle' },
    kayaking: { name: 'Kayaking', description: 'Paddling in water' },
  };
}

// Locations (at.mapped.test.location records)
function getLocations() {
  return {
    blueRidge: { name: 'Blue Ridge, VA', geo: { type: 'Point', coordinates: [-80.02, 37.17] } },
    alpeHuez: { name: "Alpe d'Huez, FR", geo: { type: 'Point', coordinates: [6.052, 45.073] } },
    torresdelPaine: { name: 'Torres del Paine, Chile', geo: { type: 'Point', coordinates: [-72.95, -51.00] } },
    pugetSound: { name: 'Puget Sound, WA', geo: { type: 'Point', coordinates: [-122.42, 47.65] } },
    shenandoah: { name: 'Shenandoah NP, VA', geo: { type: 'Point', coordinates: [-78.35, 38.53] } },
    dolomites: { name: 'Dolomites, Italy', geo: { type: 'Point', coordinates: [12.31, 46.41] } },
    olympicNP: { name: 'Olympic NP, WA', geo: { type: 'Point', coordinates: [-123.60, 47.80] } },
  };
}

// Trails (at.mapped.test.trail records)
function getTrails() {
  const activityTypes = getActivityTypes();
  const locations = getLocations();
  return {
    blueRidgeTrail: {
      name: 'Blue Ridge Trail',
      activityType: activityTypes.hiking,
      location: locations.blueRidge,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-80.05, 37.15],
            [-80.04, 37.16],
            [-80.02, 37.17],
            [-80.00, 37.18],
            [-79.99, 37.19],
          ],
        },
      },
    },
    alpeHuezRoute: {
      name: "Alpe d'Huez Route",
      activityType: activityTypes.cycling,
      location: locations.alpeHuez,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [6.027, 45.055],
            [6.034, 45.061],
            [6.042, 45.067],
            [6.051, 45.073],
            [6.060, 45.080],
            [6.071, 45.091],
          ],
        },
      },
    },
    pugetSoundRoute: {
      name: 'Puget Sound Route',
      activityType: activityTypes.kayaking,
      location: locations.pugetSound,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-122.45, 47.63],
            [-122.43, 47.64],
            [-122.42, 47.65],
            [-122.41, 47.66],
            [-122.40, 47.67],
          ],
        },
      },
    },
    shenandoahTrail: {
      name: 'Shenandoah Trail',
      activityType: activityTypes.running,
      location: locations.shenandoah,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-78.38, 38.51],
            [-78.36, 38.52],
            [-78.35, 38.53],
            [-78.34, 38.54],
            [-78.32, 38.55],
          ],
        },
      },
    },
    olympicRoute: {
      name: 'Olympic Route',
      activityType: activityTypes.hiking,
      location: locations.olympicNP,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-123.63, 47.78],
            [-123.61, 47.79],
            [-123.60, 47.80],
            [-123.59, 47.81],
            [-123.57, 47.82],
          ],
        },
      },
    },
  };
}

// Posts (at.mapped.test.post records)
function getPosts() {
  const activityTypes = getActivityTypes();
  const locations = getLocations();
  const trails = getTrails();

  return [
    {
      id: '1',
      uri: 'at://did:plc:samk/at.mapped.test.post/1',
      cid: 'bafy1',
      author: { name: 'Sam K.', initials: 'SK' },
      title: 'Ridge Trail Summit',
      text: 'Perfect morning on the ridge trail. The fog was rolling in just as I reached the summit.',
      timestamp: new Date(Date.now() - 5 * 3600 * 1000),
      activityType: activityTypes.hiking,
      location: locations.blueRidge,
      trail: trails.blueRidgeTrail,
      stats: { distance: 12.4, duration: 222, elevation: 480 },
    },
    {
      id: '2',
      uri: 'at://did:plc:alexr/at.mapped.test.post/2',
      cid: 'bafy2',
      author: { name: 'Alex R.', initials: 'AR' },
      title: 'Alpe d\'Huez Climb',
      text: null,
      timestamp: new Date(Date.now() - 26 * 3600 * 1000),
      activityType: activityTypes.cycling,
      location: locations.alpeHuez,
      trail: trails.alpeHuezRoute,
      stats: { distance: 62.4, duration: 138, elevation: 820 },
    },
    {
      id: '3',
      uri: 'at://did:plc:maria/at.mapped.test.post/3',
      cid: 'bafy3',
      author: { name: 'Maria L.', initials: 'ML' },
      title: 'Week 2 in Patagonia',
      text: 'Woke up to frost on the tent and an absolutely still lake. The kind of morning that makes you forget what day it is.',
      timestamp: new Date(Date.now() - 3 * 24 * 3600 * 1000),
      activityType: null, // Travel post (no activity type)
      location: locations.torresdelPaine,
      trail: null,
      stats: null,
    },
    {
      id: '4',
      uri: 'at://did:plc:jordanp/at.mapped.test.post/4',
      cid: 'bafy4',
      author: { name: 'Jordan P.', initials: 'JP' },
      title: 'Seal Colony Paddle',
      text: 'Spotted a seal colony on the eastern shore. Paddled for 3 hours without checking my phone once.',
      timestamp: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      activityType: activityTypes.kayaking,
      location: locations.pugetSound,
      trail: trails.pugetSoundRoute,
      stats: { distance: 18.2, duration: 185, elevation: 0 },
    },
    {
      id: '5',
      uri: 'at://did:plc:samk/at.mapped.test.post/5',
      cid: 'bafy5',
      author: { name: 'Sam K.', initials: 'SK' },
      title: 'Shenandoah Run',
      text: null,
      timestamp: new Date(Date.now() - 4 * 24 * 3600 * 1000),
      activityType: activityTypes.running,
      location: locations.shenandoah,
      trail: trails.shenandoahTrail,
      stats: { distance: 9.2, duration: 52, elevation: 320 },
    },
    {
      id: '6',
      uri: 'at://did:plc:alexr/at.mapped.test.post/6',
      cid: 'bafy6',
      author: { name: 'Alex R.', initials: 'AR' },
      title: 'Dolomites Traverse',
      text: 'Three passes in two days. My legs are destroyed but the views were worth every metre of climbing.',
      timestamp: new Date(Date.now() - 7 * 24 * 3600 * 1000),
      activityType: null, // Travel post
      location: locations.dolomites,
      trail: null,
      stats: null,
    },
    {
      id: '7',
      uri: 'at://did:plc:jordanp/at.mapped.test.post/7',
      cid: 'bafy7',
      author: { name: 'Jordan P.', initials: 'JP' },
      title: 'Olympic Ridge Push',
      text: 'Hoh Rainforest to Hurricane Ridge in one push. Absolutely brutal. Would do again.',
      timestamp: new Date(Date.now() - 9 * 24 * 3600 * 1000),
      activityType: activityTypes.hiking,
      location: locations.olympicNP,
      trail: trails.olympicRoute,
      stats: { distance: 28.7, duration: 555, elevation: 1240 },
    },
  ];
}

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
  'Hiking': { cls: 'pill-green' },
  'Running': { cls: 'pill-green' },
  'Cycling': { cls: 'pill-brown' },
  'Kayaking': { cls: 'pill-teal' },
};

function getPillConfig(activityName) {
  return PILL_CONFIG[activityName] ?? { cls: 'pill-gray' };
}

// Generate a consistent color based on a string (author name or activity type)
function getColorForString(str) {
  if (!str) return '#999999';
  const hash = str.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const hue = hash % 360;
  return `hsl(${hue}, 65%, 50%)`;
}

// Format duration in minutes to a readable string (e.g., "3h 42m")
function formatDuration(minutes) {
  if (!minutes || minutes <= 0) return '—';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0) {
    return `${hours}h ${mins.toString().padStart(2, '0')}m`;
  }
  return `${mins}m`;
}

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

// ── <about-view> ─────────────────────────────────────────────────
class AboutView extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="about-container">
        <div class="about-hero">
          <div class="about-hero-label">Welcome to</div>
          <div class="about-hero-title">mapped.at</div>
          <div class="about-hero-tagline">Trails and activities, built on the open AT protocol</div>
        </div>
        <div class="card">
          <div class="card-body">
            <p class="caption">Browse community trails, log your activities, and connect with other adventurers — all on a decentralised, open network.</p>
            <div class="about-ctas">
              <button class="about-cta-primary">Browse Trails →</button>
              <button class="about-cta-secondary">View Activity</button>
            </div>
          </div>
        </div>
      </div>
    `;

    shadow.querySelector('.about-cta-primary').addEventListener('click', () => {
      navigate({ view: 'trails' });
    });
    shadow.querySelector('.about-cta-secondary').addEventListener('click', () => {
      navigate({ view: 'feed' });
    });
  }
}

customElements.define('about-view', AboutView);

// ── <app-root> ────────────────────────────────────────────────────
// Reads the current route and renders the appropriate page component.
// Subscribes to route changes and re-renders on each transition.
class AppRoot extends HTMLElement {
  connectedCallback() {
    // Defer until all customElements.define calls in this module have run.
    // Without this, PostDetail/TrailDetail aren't defined yet when _render()
    // tries to create them, causing property setters to be missed on upgrade.
    Promise.resolve().then(() => {
      this._unsubscribe = onRouteChange(route => this._render(route));
      this._render(getRoute());
    });
  }

  disconnectedCallback() {
    this._unsubscribe?.();
  }

  _render(route) {
    this.innerHTML = '';

    if (route.view === 'trail') {
      const el = document.createElement('trail-detail');
      el.trailId = route.id;
      this.appendChild(el);
      return;
    }

    if (route.view === 'post') {
      const el = document.createElement('post-detail');
      el.postId = route.id;
      this.appendChild(el);
      return;
    }

    // Default: tabs + feed or trails list
    const tabs = document.createElement('tab-switcher');
    this.appendChild(tabs);

    if (route.view === 'about') {
      this.appendChild(document.createElement('about-view'));
    } else if (route.view === 'feed') {
      const feed = document.createElement('activity-feed');
      if (route.filter) feed.setAttribute('data-filter', route.filter);
      this.appendChild(feed);
    } else {
      // view === 'trails' (default)
      const trailsList = document.createElement('trails-list');
      if (route.filter) trailsList.setAttribute('data-filter', route.filter);
      this.appendChild(trailsList);
    }
  }
}

customElements.define('app-root', AppRoot);

// ── <app-nav> ─────────────────────────────────────────────────────
class AppNav extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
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

customElements.define('app-nav', AppNav);

// ── <post-detail> ────────────────────────────────────────────────
// Detail page for a single post. Receives postId as a property.
class PostDetail extends HTMLElement {
  set postId(value) { this._postId = value; }

  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    const post = getPosts().find(p => p.id === this._postId);

    if (!post) {
      shadow.innerHTML = /*html*/`
        <link rel="stylesheet" href="styles.css">
        <div class="detail-page">
          <p class="not-found">Post not found.</p>
        </div>
      `;
      return;
    }

    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="detail-page">
        <button class="back-btn">← Back</button>
      </div>
    `;

    const card = document.createElement('activity-card');
    card.post = post;
    shadow.querySelector('.detail-page').appendChild(card);

    shadow.querySelector('.back-btn').addEventListener('click', () => history.back());
  }
}

customElements.define('post-detail', PostDetail);

// ── <activity-card> ───────────────────────────────────────────────
// Usage: const el = document.createElement('activity-card');
//        el.post = postObject;   // set before appending to DOM
//        container.appendChild(el);
class ActivityCard extends HTMLElement {
  set post(value) { this._post = value; }

  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    const isActivity = this._post.activityType !== null;
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      ${isActivity ? '<link rel="stylesheet" href="https://unpkg.com/leaflet@2.0.0-alpha.1/dist/leaflet.css">' : ''}
      ${isActivity ? this._renderActivity(this._post) : this._renderTravel(this._post)}
    `;
    if (isActivity && this._post.trail) {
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
        const layer = new GeoJSON(this._post.trail.geo, {
          style: { color: '#4a7c59', weight: 3, opacity: 0.85 },
        }).addTo(lMap);
        lMap.fitBounds(layer.getBounds(), { maxZoom: 12, padding: [16, 16] });
      });
    }
  }

  _renderActivity(post) {
    const activityName = post.activityType?.name || 'Activity';
    const pill = getPillConfig(activityName);
    const showElevation = post.stats?.elevation > 0;
    const avatarColor = getColorForString(post.author.name);
    const title = post.title || `${activityName} Activity`;
    return /*html*/`
      <div class="card">
        <div class="card-header">
          <div class="avatar" style="background:${avatarColor}">${post.author.initials}</div>
          <div class="user-info">
            <div class="user-name">${post.author.name}</div>
            <div class="user-meta">
              <span class="pill ${pill.cls}">${activityName}</span>
              <span>· ${relativeTime(post.timestamp)}</span>
            </div>
          </div>
          <div class="distance">${post.stats?.distance ?? '—'} <span>km</span></div>
        </div>
        <div class="activity-title">${title}</div>
        <div class="activity-map"></div>
        <div class="card-body">
          ${post.text ? `<p class="caption">${post.text}</p>` : ''}
          <div class="stats">
            <span>⏱ ${formatDuration(post.stats?.duration)}</span>
            ${showElevation ? `<span>📈 ${post.stats.elevation}m elev</span>` : ''}
            <span>📍 ${post.location?.name ?? '—'}</span>
          </div>
          <a class="view-link" href="?view=post&id=${post.id}">View post →</a>
        </div>
      </div>
    `;
  }

  _renderTravel(post) {
    // Generate a color based on location name
    const locationName = post.location?.name ?? 'Other';
    const bgColor = getColorForString(locationName);
    const bg = `linear-gradient(to bottom, ${bgColor}88, ${bgColor})`;
    const avatarColor = getColorForString(post.author.name);

    return /*html*/`
      <div class="card">
        <div class="travel-cover" style="background:${bg}">
          <div>
            <div class="travel-cover-location">📍 ${post.location?.name ?? 'Travel'}</div>
            <div class="travel-cover-title">${post.title ?? 'Travel'}</div>
          </div>
        </div>
        <div class="card-body">
          <div class="travel-author">
            <div class="avatar" style="background:${avatarColor}">${post.author.initials}</div>
            <div>
              <div class="travel-author-name">${post.author.name}</div>
              <div class="travel-author-meta">Travel · ${relativeTime(post.timestamp)}</div>
            </div>
          </div>
          <p class="caption">${post.text ?? 'No description'}</p>
          <a class="view-link" href="?view=post&id=${post.id}">View post →</a>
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
    this._unsubscribe = onRouteChange(route => this._update(route));
    this._render(getRoute());
  }

  disconnectedCallback() {
    this._unsubscribe?.();
  }

  _render(route) {
    this.shadowRoot.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="tabs-container">
        <div role="tablist" class="tabs">
          <button role="tab" class="tab" data-view="about">About</button>
          <button role="tab" class="tab" data-view="trails">Trails</button>
          <button role="tab" class="tab" data-view="feed">All Activity</button>
        </div>
      </div>
      <div class="filter-row">
        <select></select>
      </div>
    `;

    this.shadowRoot.querySelectorAll('[role="tab"]').forEach(btn => {
      btn.addEventListener('click', () => {
        navigate({ view: btn.dataset.view });
      });
    });

    this.shadowRoot.querySelector('select').addEventListener('change', e => {
      const currentRoute = getRoute();
      navigate({ view: currentRoute.view, filter: e.target.value || undefined });
    });

    this._update(route);
  }

  _update(route) {
    // Sync active tab
    this.shadowRoot.querySelectorAll('[role="tab"]').forEach(btn => {
      const isActive = btn.dataset.view === route.view;
      btn.setAttribute('aria-selected', String(isActive));
      btn.classList.toggle('active', isActive);
    });

    // Hide filter row on about view
    const filterRow = this.shadowRoot.querySelector('.filter-row');
    filterRow.style.display = route.view === 'about' ? 'none' : '';

    // Rebuild dropdown options for current view
    const select = this.shadowRoot.querySelector('select');
    select.innerHTML = '';

    if (route.view === 'trails') {
      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = 'All Locations';
      select.appendChild(defaultOpt);

      const seen = new Set();
      for (const trail of Object.values(getTrails())) {
        if (!trail.location) continue;
        const locationKey = Object.entries(getLocations()).find(
          ([, loc]) => loc.name === trail.location.name
        )?.[0];
        if (!locationKey || seen.has(locationKey)) continue;
        seen.add(locationKey);
        const opt = document.createElement('option');
        opt.value = locationKey;
        opt.textContent = trail.location.name;
        select.appendChild(opt);
      }
    } else {
      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = 'All Activity';
      select.appendChild(defaultOpt);

      [['hiking', 'Hiking'], ['cycling', 'Cycling'], ['other', 'Other']].forEach(([val, label]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = label;
        select.appendChild(opt);
      });
    }

    select.value = route.filter ?? '';
  }
}

customElements.define('tab-switcher', TabSwitcher);

// ── <trail-detail> ───────────────────────────────────────────────
// Detail page for a single trail. Receives trailId as a property.
class TrailDetail extends HTMLElement {
  set trailId(value) { this._trailId = value; }

  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    const trail = getTrails()[this._trailId];

    if (!trail) {
      shadow.innerHTML = /*html*/`
        <link rel="stylesheet" href="styles.css">
        <div class="detail-page">
          <p class="not-found">Trail not found.</p>
        </div>
      `;
      return;
    }

    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="detail-page">
        <button class="back-btn">← Back</button>
      </div>
    `;

    const card = document.createElement('trail-card');
    card.trail = trail;
    card.trailKey = this._trailId;
    shadow.querySelector('.detail-page').appendChild(card);

    shadow.querySelector('.back-btn').addEventListener('click', () => history.back());
  }
}

customElements.define('trail-detail', TrailDetail);

// ── <trail-card> ────────────────────────────────────────────────
class TrailCard extends HTMLElement {
  set trail(value) {
    this._trail = value;
  }
  set trailKey(value) {
    this._trailKey = value;
  }

  connectedCallback() {
    this._render();
  }

  _render() {
    if (!this._trail || !this._trailKey) return;

    // Only create shadow if it doesn't exist
    let shadow = this.shadowRoot;
    if (!shadow) {
      shadow = this.attachShadow({ mode: 'open' });
    }

    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <link rel="stylesheet" href="https://unpkg.com/leaflet@2.0.0-alpha.1/dist/leaflet.css">
      <div class="card">
        <div class="card-header">
          <div class="trail-header-content">
            <div class="trail-title">${this._trail.name || 'Unknown Trail'}</div>
            ${this._trail.activityType ? `<span class="pill ${getPillConfig(this._trail.activityType.name).cls}">${this._trail.activityType.name}</span>` : ''}
          </div>
        </div>
        <div class="trail-map"></div>
        <div class="card-body">
          <div class="trail-info">
            <a class="view-link" href="?view=trail&id=${this._trailKey}">View trail →</a>
          </div>
        </div>
      </div>
    `;

    // Initialize map
    requestAnimationFrame(() => {
      const mapEl = shadow.querySelector('.trail-map');
      if (!mapEl) return;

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
      const layer = new GeoJSON(this._trail.geo, {
        style: { color: '#4a7c59', weight: 3, opacity: 0.85 },
        pointToLayer: (feature, latlng) => {
          return L.circleMarker?.(latlng, {
            radius: 6,
            fillColor: '#4a7c59',
            color: '#fff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.8
          });
        }
      }).addTo(lMap);
      lMap.fitBounds(layer.getBounds(), { maxZoom: 12, padding: [16, 16] });
    });
  }
}

customElements.define('trail-card', TrailCard);

// ── <trails-list> ────────────────────────────────────────────────
class TrailsList extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <link rel="stylesheet" href="https://unpkg.com/leaflet@2.0.0-alpha.1/dist/leaflet.css">
      <div class="trails-container">
        <div class="trails-list"></div>
      </div>
    `;
    this._render();

    const observer = new MutationObserver(() => this._render());
    observer.observe(this, { attributes: true, attributeFilter: ['data-filter'] });
  }

  _getFilteredTrails() {
    const filter = this.getAttribute('data-filter');
    const trails = Object.entries(getTrails());
    if (!filter) return trails;

    return trails.filter(([, trail]) => {
      if (!trail.location) return false;
      const locationKey = Object.entries(getLocations()).find(
        ([, loc]) => loc.name === trail.location.name
      )?.[0];
      return locationKey === filter;
    });
  }

  _render() {
    const container = this.shadowRoot.querySelector('.trails-list');
    container.innerHTML = '';

    for (const [key, trail] of this._getFilteredTrails()) {
      const card = document.createElement('trail-card');
      card.trailKey = key;
      card.trail = trail;
      container.appendChild(card);
    }
  }
}

customElements.define('trails-list', TrailsList);

// ── Activity Feed ──────────────────────────────────────────────────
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

    if (filter === 'all') return getPosts();
    if (filter === 'other') return getPosts().filter(post => post.activityType === null);

    // For specific activity filters, check the activity type name
    return getPosts().filter(post => {
      if (post.activityType === null) return false;
      const activityNameLower = post.activityType.name?.toLowerCase();
      return activityNameLower === filter;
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
