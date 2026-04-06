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
let _servicePromise = null;
export function fetchServiceData() {
  if (!_servicePromise) _servicePromise = _fetchServiceData();
  return _servicePromise;
}

async function _fetchServiceData() {
  const [trailRecs, locationRecs, activityRecs] = await Promise.all([
    listRecords('at.mapped.trail'),
    listRecords('at.mapped.location'),
    listRecords('at.mapped.activity'),
  ]);

  // Activity map: uri → { uri, rkey, name }
  const activityMap = new Map();
  for (const { uri, value } of activityRecs) {
    const rkey = uri.split('/').pop();
    activityMap.set(uri, { uri, rkey, name: value.name });
  }

  // Location map: uri → { uri, rkey, name, lat, lng }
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

  // Trail map: uri → { uri, rkey, name, activityType, locations, geo }
  // locations is an array of resolved location objects (used for the filter dropdown).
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

// ── fetchAll ───────────────────────────────────────────────────────
// Main entry point. Fetches all mapped.at data and returns normalised arrays.
// Returns a cached Promise — safe to call from multiple components simultaneously.
let _promise = null;
export function fetchAll() {
  if (!_promise) _promise = _fetchAll();
  return _promise;
}

async function _fetchAll() {
  // Step 1: Service account data (cached — shared with TrailsList/TabSwitcher)
  const serviceData = await fetchServiceData();
  const { trails, locations, activities } = serviceData;

  // Step 2: Discover posts via basePost backlinks on the mapped.at base post
  const postRefs = await collectPostRefs();

  // Step 3: Resolve each unique DID (parallel)
  const uniqueDids = [...new Set(postRefs.map(r => r.did))];
  const didInfoMap = new Map();
  await Promise.all(uniqueDids.map(async did => {
    const info = await resolveDidInfo(did);
    if (info) didInfoMap.set(did, info);
  }));

  // Step 4: Fetch each post record from its author's PDS (parallel)
  const posts = (await Promise.all(postRefs.map(async ({ did, rkey }) => {
    const info = didInfoMap.get(did);
    if (!info) return null; // DID resolution failed — skip this post
    const value = await fetchPostRecord(info.pds, did, rkey);
    if (!value) return null;
    return _hydratePost(did, rkey, value, info.author, serviceData);
  }))).filter(Boolean);

  // Sort posts newest first
  posts.sort((a, b) => b.timestamp - a.timestamp);

  return { trails, locations, activities, posts };
}
