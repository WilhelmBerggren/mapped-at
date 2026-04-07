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
import { fetchAll, fetchServiceData } from './api.js';

// ── ATProto OAuth configuration ───────────────────────────────────
configureOAuth({
  metadata: {
    client_id: 'https://mapped.at/oauth-client-metadata.json',
    redirect_uri: 'https://mapped.at',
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

  async connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="detail-page">
        <button class="back-btn">← Back</button>
        <div class="skeleton-map" style="border-radius:12px;margin-top:12px"></div>
      </div>
    `;
    shadow.querySelector('.back-btn').addEventListener('click', () => history.back());

    let data;
    try {
      data = await fetchAll();
    } catch {
      shadow.querySelector('.skeleton-map').outerHTML =
        '<p class="not-found">Failed to load post.</p>';
      return;
    }

    const post = data.posts.find(p => p.rkey === this._postId);
    shadow.querySelector('.skeleton-map')?.remove();

    if (!post) {
      shadow.querySelector('.detail-page').insertAdjacentHTML(
        'beforeend', '<p class="not-found">Post not found.</p>'
      );
      return;
    }

    const card = document.createElement('activity-card');
    card.post = post;
    card.hideLink = true;
    shadow.querySelector('.detail-page').appendChild(card);
  }
}

customElements.define('post-detail', PostDetail);

// ── <activity-card> ───────────────────────────────────────────────
// Usage: const el = document.createElement('activity-card');
//        el.post = postObject;   // set before appending to DOM
//        container.appendChild(el);
class ActivityCard extends HTMLElement {
  set post(value) { this._post = value; }
  set hideLink(value) { this._hideLink = value; }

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
    const avatarColor = getColorForString(post.author.handle);
    const title = post.title || `${activityName} Activity`;
    return /*html*/`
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
          ${!this._hideLink ? `<a class="view-link" href="?view=post&id=${post.rkey}">View post →</a>` : ''}
        </div>
      </div>
    `;
  }

  _renderTravel(post) {
    // Generate a color based on location name
    const locationName = post.location?.name ?? 'Other';
    const bgColor = getColorForString(locationName);
    const bg = `linear-gradient(to bottom, ${bgColor}88, ${bgColor})`;
    const avatarColor = getColorForString(post.author.handle);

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
              <div class="travel-author-name">${post.author.handle}</div>
              <div class="travel-author-meta">Travel · ${relativeTime(post.timestamp)}</div>
            </div>
          </div>
          <p class="caption">${post.text ?? 'No description'}</p>
          ${!this._hideLink ? `<a class="view-link" href="?view=post&id=${post.rkey}">View post →</a>` : ''}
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
    this._onServiceData = () => this._update(getRoute());
    document.addEventListener('mapped:servicedata', this._onServiceData);
  }

  disconnectedCallback() {
    this._unsubscribe?.();
    document.removeEventListener('mapped:servicedata', this._onServiceData);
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

    const select = this.shadowRoot.querySelector('select');
    select.innerHTML = '';
    select.disabled = true;

    if (route.view === 'trails') {
      fetchServiceData().then(({ locations }) => {
        select.disabled = false;
        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = 'All Locations';
        select.appendChild(defaultOpt);

        const seen = new Set();
        for (const loc of locations) {
          if (seen.has(loc.rkey)) continue;
          seen.add(loc.rkey);
          const opt = document.createElement('option');
          opt.value = loc.rkey;
          opt.textContent = loc.name ?? loc.rkey;
          select.appendChild(opt);
        }
        select.value = route.filter ?? '';
      }).catch(() => { select.disabled = false; });
    } else {
      select.disabled = false;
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
      select.value = route.filter ?? '';
    }
  }
}

customElements.define('tab-switcher', TabSwitcher);

// ── <trail-detail> ───────────────────────────────────────────────
// Detail page for a single trail. Receives trailId as a property.
class TrailDetail extends HTMLElement {
  set trailId(value) { this._trailId = value; }

  async connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="detail-page">
        <button class="back-btn">← Back</button>
        <div class="skeleton-map" style="border-radius:12px;margin-top:12px"></div>
      </div>
    `;
    shadow.querySelector('.back-btn').addEventListener('click', () => history.back());

    let data;
    try {
      data = await fetchAll();
    } catch {
      shadow.querySelector('.skeleton-map').outerHTML =
        '<p class="not-found">Failed to load trail.</p>';
      return;
    }

    const trail = data.trails.find(t => t.rkey === this._trailId);
    shadow.querySelector('.skeleton-map')?.remove();

    if (!trail) {
      shadow.querySelector('.detail-page').insertAdjacentHTML(
        'beforeend', '<p class="not-found">Trail not found.</p>'
      );
      return;
    }

    const card = document.createElement('trail-card');
    card.trail = trail;
    card.trailKey = trail.rkey;
    card.hideLink = true;
    shadow.querySelector('.detail-page').appendChild(card);

    const relatedPosts = data.posts.filter(p => p.trail?.rkey === this._trailId);
    if (relatedPosts.length > 0) {
      const heading = document.createElement('h3');
      heading.className = 'detail-section-heading';
      heading.textContent = 'Posts on this trail';
      shadow.querySelector('.detail-page').appendChild(heading);

      for (const post of relatedPosts) {
        const postCard = document.createElement('activity-card');
        postCard.post = post;
        shadow.querySelector('.detail-page').appendChild(postCard);
      }
    }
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
  set hideLink(value) { this._hideLink = value; }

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
            ${!this._hideLink ? `<a class="view-link" href="?view=trail&id=${this._trailKey}">View trail →</a>` : ''}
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
        <div class="trails-list">${_skeletonCards(3)}</div>
      </div>
    `;
    this._load(shadow);

    const observer = new MutationObserver(() => this._load(shadow));
    observer.observe(this, { attributes: true, attributeFilter: ['data-filter'] });

    this._onServiceData = () => this._load(shadow);
    document.addEventListener('mapped:servicedata', this._onServiceData);
  }

  disconnectedCallback() {
    document.removeEventListener('mapped:servicedata', this._onServiceData);
  }

  async _load(shadow) {
    let data;
    try {
      data = await fetchServiceData();
    } catch (err) {
      shadow.querySelector('.trails-list').innerHTML =
        `<p style="text-align:center;color:#999;padding:32px">Failed to load trails.</p>`;
      return;
    }
    const filter = this.getAttribute('data-filter');
    const trails = filter
      ? data.trails.filter(t => t.locations.some(l => l.rkey === filter))
      : data.trails;

    const container = shadow.querySelector('.trails-list');
    container.innerHTML = '';
    for (const trail of trails) {
      const card = document.createElement('trail-card');
      card.trailKey = trail.rkey;
      card.trail = trail;
      container.appendChild(card);
    }
  }
}

customElements.define('trails-list', TrailsList);

// ── <activity-feed> ───────────────────────────────────────────────
class ActivityFeed extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="feed">${_skeletonCards(3)}</div>
    `;
    this._load(shadow);

    const observer = new MutationObserver(() => this._load(shadow));
    observer.observe(this, { attributes: true, attributeFilter: ['data-filter'] });

    this._onPosts = () => this._load(shadow);
    document.addEventListener('mapped:posts', this._onPosts);
  }

  disconnectedCallback() {
    document.removeEventListener('mapped:posts', this._onPosts);
  }

  async _load(shadow) {
    let data;
    try {
      data = await fetchAll();
    } catch (err) {
      shadow.querySelector('.feed').innerHTML =
        `<p style="text-align:center;color:#999;padding:32px">Failed to load posts.</p>`;
      return;
    }
    const feed = shadow.querySelector('.feed');
    feed.innerHTML = '';
    const filter = this.getAttribute('data-filter') || 'all';
    for (const post of _filterPosts(data.posts, filter)) {
      const card = document.createElement('activity-card');
      card.post = post;
      feed.appendChild(card);
    }
  }
}

customElements.define('activity-feed', ActivityFeed);

function _filterPosts(posts, filter) {
  if (filter === 'all') return posts;
  if (filter === 'other') return posts.filter(p => p.activityType === null);
  return posts.filter(p => p.activityType?.name?.toLowerCase() === filter);
}

function _skeletonCards(n) {
  return Array.from({ length: n }, () => /*html*/`
    <div class="card">
      <div class="card-header">
        <div class="skeleton-circle"></div>
        <div class="skeleton-lines">
          <div class="skeleton-line w60"></div>
          <div class="skeleton-line w40"></div>
        </div>
      </div>
      <div class="skeleton-map"></div>
      <div class="card-body">
        <div class="skeleton-line w80" style="margin-bottom:8px"></div>
        <div class="skeleton-line w50"></div>
      </div>
    </div>
  `).join('');
}
