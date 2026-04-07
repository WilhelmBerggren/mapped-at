import {
  CompositeDidDocumentResolver,
  PlcDidDocumentResolver,
  WebDidDocumentResolver,
} from '@atcute/identity-resolver';

// ── Constants ─────────────────────────────────────────────────────
const MAPPED_AT_DID = 'did:plc:l5m5nuh5cvdatyn5fjxar2sh';
const MAPPED_AT_PDS = 'https://leccinum.us-west.host.bsky.network';
const MAPPED_AT_BASE_POST = 'at://did:plc:l5m5nuh5cvdatyn5fjxar2sh/at.mapped.post/3mitem4c3p727'
const CONSTELLATION_URL = 'https://constellation.microcosm.blue';

// ── decodePolyline ─────────────────────────────────────────────────
// Decodes a Google encoded polyline string into a GeoJSON Feature.
// GeoJSON uses [longitude, latitude] order; Leaflet's GeoJSON layer expects this.
function decodePolyline(encoded) {
  const coords = [];
  let index = 0, lat = 0, lng = 0;
  while (index < encoded.length) {
    let b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);

    shift = 0; result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);

    coords.push([lat / 1e5, lng / 1e5]);
  }
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: coords.map(([la, lo]) => [lo, la]),
    },
  };
}

// ── normaliseStats ─────────────────────────────────────────────────
// Converts wire units (metres/seconds) to display units (km/minutes).
function normaliseStats(stats) {
  if (!stats) return null;
  return {
    distance: stats.distance != null ? Math.round(stats.distance / 100) / 10 : null,
    duration: stats.duration != null ? Math.round(stats.duration / 60) : null,
    elevation: stats.elevation ?? null,
  };
}

// ── Author helpers ─────────────────────────────────────────────────
function toInitials(str) {
  const parts = str.split(/[.\-]/);
  return parts.slice(0, 2).map(p => (p[0] ?? '').toUpperCase()).join('');
}

// Extracts { handle, initials } from a resolved DID document.
// Falls back to a truncated DID if alsoKnownAs is absent.
function authorFromDidDoc(did, doc) {
  const raw = doc?.alsoKnownAs?.[0];
  if (raw) {
    const handle = raw.replace(/^at:\/\//, '');
    return { handle, initials: toInitials(handle) };
  }
  // fallback: first 4 chars of the method-specific part
  const short = did.split(':').slice(2).join(':').slice(0, 4);
  return { handle: did, initials: short.slice(0, 2).toUpperCase() };
}

// Extracts the PDS endpoint URL from a DID document.
function pdsFromDidDoc(doc) {
  const svc = doc?.service?.find(s => s.type === 'AtprotoPersonalDataServer');
  return svc?.serviceEndpoint ?? null;
}

// ── listRecords ────────────────────────────────────────────────────
// Fetches all records in a collection from the mapped.at service account PDS.
async function listRecords(collection) {
  const url = `${MAPPED_AT_PDS}/xrpc/com.atproto.repo.listRecords` +
    `?repo=${MAPPED_AT_DID}&collection=${collection}&limit=100`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`listRecords(${collection}) HTTP ${res.status}`);
  return (await res.json()).records ?? [];
}

// ── fetchServiceData ───────────────────────────────────────────────
// Fetches trails, locations, activities from the service account and returns
// URI→record lookup maps plus normalised arrays for public consumption.
// Uses a build-time snapshot for instant load, then revalidates in background.
let _cachedServiceData = null;
let _serviceInflight = null;

export function fetchServiceData() {
  if (_cachedServiceData) return Promise.resolve(_cachedServiceData);
  if (!_serviceInflight) _serviceInflight = _fetchServiceData();
  return _serviceInflight;
}

// Builds the service data object from raw PDS record arrays.
// Each record is { uri, value } as returned by com.atproto.repo.listRecords.
function _buildFromRecs(trailRecs, locationRecs, activityRecs) {
  const activityMap = new Map();
  for (const { uri, value } of activityRecs) {
    const rkey = uri.split('/').pop();
    activityMap.set(uri, { uri, rkey, name: value.name });
  }

  const locationMap = new Map();
  for (const { uri, value } of locationRecs) {
    const rkey = uri.split('/').pop();
    locationMap.set(uri, {
      uri, rkey,
      name: value.name ?? null,
      lat: parseFloat(value.latitude),
      lng: parseFloat(value.longitude),
    });
  }

  const trailMap = new Map();
  for (const { uri, value } of trailRecs) {
    const rkey = uri.split('/').pop();
    const activityType = value.activityType?.uri
      ? activityMap.get(value.activityType.uri) ?? null
      : null;
    const locations = (value.locations ?? [])
      .map(ref => locationMap.get(ref.uri))
      .filter(Boolean);
    trailMap.set(uri, {
      uri, rkey,
      name: value.name,
      activityType,
      locations,
      geo: value.polyline ? decodePolyline(value.polyline) : null,
    });
  }

  const trails = [...trailMap.values()];
  const locations = [...locationMap.values()];
  const activities = [...activityMap.values()];

  return { trailMap, locationMap, activityMap, trails, locations, activities };
}

async function _fetchServiceData() {
  // Try bundled snapshot first (generated at build time)
  try {
    const res = await fetch('/data/service.json');
    if (res.ok) {
      const { trails, locations, activities } = await res.json();
      const data = _buildFromRecs(trails, locations, activities);
      _cachedServiceData = data;
      // Revalidate from live PDS in background
      _revalidateServiceData();
      return data;
    }
  } catch (_) {
    // 404 on local dev or network error — fall through to live fetch
  }

  // Live fetch (local dev or first-ever deploy)
  return _fetchLiveServiceData();
}

async function _fetchLiveServiceData() {
  const [trailRecs, locationRecs, activityRecs] = await Promise.all([
    listRecords('at.mapped.trail'),
    listRecords('at.mapped.location'),
    listRecords('at.mapped.activity'),
  ]);
  const data = _buildFromRecs(trailRecs, locationRecs, activityRecs);
  _cachedServiceData = data;
  return data;
}

async function _revalidateServiceData() {
  try {
    const prev = _cachedServiceData;
    const fresh = await _fetchLiveServiceData();
    _serviceInflight = null;
    if (_serviceDataChanged(prev, fresh)) {
      document.dispatchEvent(new CustomEvent('mapped:servicedata'));
    }
  } catch (_) {
    // Silently ignore — stale data is fine
  }
}

function _serviceDataChanged(prev, next) {
  if (!prev) return true;
  return prev.trails.map(t => t.uri).join() !== next.trails.map(t => t.uri).join();
}

// ── collectPostRefs ────────────────────────────────────────────────
// Discovers all user posts that reference the mapped.at base post via basePost.
// Returns an array of { did, rkey } unique post references.
async function collectPostRefs() {
  const url = `${CONSTELLATION_URL}/xrpc/blue.microcosm.links.getBacklinks` +
    `?subject=${encodeURIComponent(MAPPED_AT_BASE_POST)}&source=at.mapped.post:basePost.uri&limit=100`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const links = (await res.json()).records ?? [];

  const seen = new Set();
  const refs = [];
  for (const { did, rkey } of links) {
    const uri = `at://${did}/at.mapped.post/${rkey}`;
    if (seen.has(uri)) continue;
    seen.add(uri);
    refs.push({ did, rkey });
  }
  return refs;
}

// ── DID resolver ───────────────────────────────────────────────────
const _didResolver = new CompositeDidDocumentResolver({
  methods: {
    plc: new PlcDidDocumentResolver(),
    web: new WebDidDocumentResolver(),
  },
});

// ── resolveDidInfo ─────────────────────────────────────────────────
// Resolves a DID to { author, pds }.
// Gets the PDS endpoint from the DID document, then fetches the handle
// from com.atproto.repo.describeRepo (more reliable than alsoKnownAs).
// Returns null if resolution fails (post will be skipped).
async function resolveDidInfo(did) {
  try {
    const didDoc = await _didResolver.resolve(did);
    const doc = didDoc?.document ?? didDoc;
    const pds = pdsFromDidDoc(doc);
    if (!pds) return null;

    // describeRepo returns the account's current handle directly
    const repoRes = await fetch(
      `${pds}/xrpc/com.atproto.repo.describeRepo?repo=${encodeURIComponent(did)}`
    );
    const handle = repoRes.ok ? (await repoRes.json()).handle ?? null : null;

    const author = handle
      ? { handle, initials: toInitials(handle) }
      : authorFromDidDoc(did, doc); // fallback to alsoKnownAs parsing

    return { author, pds };
  } catch (err) {
    console.warn(`DID resolution failed for ${did}:`, err);
    return null;
  }
}

// ── fetchPostRecord ────────────────────────────────────────────────
// Fetches a single at.mapped.post record from its author's PDS.
// Returns the raw record value, or null on failure.
async function fetchPostRecord(pds, did, rkey) {
  try {
    const url = `${pds}/xrpc/com.atproto.repo.getRecord` +
      `?repo=${encodeURIComponent(did)}&collection=at.mapped.post&rkey=${rkey}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()).value ?? null;
  } catch (err) {
    console.warn(`fetchPostRecord failed for at://${did}/at.mapped.post/${rkey}:`, err);
    return null;
  }
}

// ── _hydratePost ───────────────────────────────────────────────────
// Builds the normalised Post object from raw PDS value + lookup maps + author.
function _hydratePost(did, rkey, value, author, { trailMap, locationMap, activityMap }) {
  const uri = `at://${did}/at.mapped.post/${rkey}`;
  const activityType = value.activity?.uri
    ? activityMap.get(value.activity.uri) ?? null
    : null;
  const location = value.location?.uri
    ? locationMap.get(value.location.uri) ?? null
    : null;
  const trail = value.trail?.uri
    ? trailMap.get(value.trail.uri) ?? null
    : null;

  return {
    uri,
    rkey,
    author,
    title: value.title ?? null,
    text: value.text ?? null,
    timestamp: new Date(value.timestamp),
    activityType,
    location,
    trail,
    stats: normaliseStats(value.stats ?? null),
  };
}

// ── Post cache helpers ─────────────────────────────────────────────
const POST_CACHE_KEY = 'mapped_cache';
const POST_CACHE_TTL_MS = 60_000;

function _readPostsCache() {
  try {
    const raw = localStorage.getItem(POST_CACHE_KEY);
    if (!raw) return null;
    const { posts, cachedAt } = JSON.parse(raw);
    if (Date.now() - cachedAt > POST_CACHE_TTL_MS) return null;
    // Revive Date objects (JSON serialises them as strings)
    return posts.map(p => ({ ...p, timestamp: new Date(p.timestamp) }));
  } catch (_) {
    return null;
  }
}

function _writePostsCache(posts) {
  try {
    localStorage.setItem(POST_CACHE_KEY, JSON.stringify({ posts, cachedAt: Date.now() }));
  } catch (_) {
    // localStorage may be unavailable (private browsing, quota exceeded) — ignore
  }
}

// ── fetchAll ───────────────────────────────────────────────────────
// Main entry point. Returns cached data instantly when available.
// Revalidates posts in background; dispatches 'mapped:posts' on update.
let _cachedResult = null;
let _fetchAllInflight = null;

export function fetchAll() {
  if (_cachedResult) return Promise.resolve(_cachedResult);
  if (!_fetchAllInflight) _fetchAllInflight = _fetchAll();
  return _fetchAllInflight;
}

async function _fetchAll() {
  const serviceData = await fetchServiceData();
  const { trails, locations, activities } = serviceData;

  // Serve from localStorage cache if fresh
  const cached = _readPostsCache();
  if (cached) {
    _cachedResult = { trails, locations, activities, posts: cached };
    _fetchAllInflight = null;
    _revalidatePosts(serviceData);
    return _cachedResult;
  }

  // Cold fetch
  const posts = await _fetchPosts(serviceData);
  _writePostsCache(posts);
  _cachedResult = { trails, locations, activities, posts };
  return _cachedResult;
}

// Extracted post-fetching logic (constellation + user PDSs).
async function _fetchPosts(serviceData) {
  const postRefs = await collectPostRefs();

  const uniqueDids = [...new Set(postRefs.map(r => r.did))];
  const didInfoMap = new Map();
  await Promise.all(uniqueDids.map(async did => {
    const info = await resolveDidInfo(did);
    if (info) didInfoMap.set(did, info);
  }));

  const posts = (await Promise.all(postRefs.map(async ({ did, rkey }) => {
    const info = didInfoMap.get(did);
    if (!info) return null;
    const value = await fetchPostRecord(info.pds, did, rkey);
    if (!value) return null;
    return _hydratePost(did, rkey, value, info.author, serviceData);
  }))).filter(Boolean);

  posts.sort((a, b) => b.timestamp - a.timestamp);
  return posts;
}

async function _revalidatePosts(serviceData) {
  try {
    const prevPosts = _cachedResult?.posts ?? [];
    const posts = await _fetchPosts(serviceData);
    _writePostsCache(posts);
    const { trails, locations, activities } = serviceData;
    _cachedResult = { trails, locations, activities, posts };
    if (_postsChanged(prevPosts, posts)) {
      document.dispatchEvent(new CustomEvent('mapped:posts'));
    }
  } catch (_) {
    // Silently ignore — stale data is fine
  }
}

function _postsChanged(prev, next) {
  if (prev.length !== next.length) return true;
  return prev.some((p, i) => p.uri !== next[i].uri || p.timestamp.getTime() !== next[i].timestamp.getTime());
}
