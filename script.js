import L, { GeoJSON } from 'leaflet';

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
        <div class="nav-avatar" title="Profile"></div>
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

// ── <activity-feed> ───────────────────────────────────────────────
class ActivityFeed extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = /*html*/`
      <link rel="stylesheet" href="styles.css">
      <div class="feed"></div>
    `;
    const feed = shadow.querySelector('.feed');
    for (const post of POSTS) {
      const card = document.createElement('activity-card');
      card.post = post;
      feed.appendChild(card);
    }
  }
}

customElements.define('activity-feed', ActivityFeed);
