import { Client, ok } from "@atcute/client";
import {
  CompositeDidDocumentResolver,
  PlcDidDocumentResolver,
  WebDidDocumentResolver,
} from "@atcute/identity-resolver";
import type { OAuthUserAgent } from "@atcute/oauth-browser-client";

// ── Constants ─────────────────────────────────────────────────────
const MAPPED_AT_DID = "did:plc:l5m5nuh5cvdatyn5fjxar2sh";
const MAPPED_AT_PDS = "https://leccinum.us-west.host.bsky.network";
const MAPPED_AT_BASE_POST_URI =
  "at://did:plc:l5m5nuh5cvdatyn5fjxar2sh/at.mapped.post/3mitem4c3p727";
const MAPPED_AT_BASE_POST_CID =
  "bafyreie4cz5gwb7ogcabmomr4wjkoici7eem5yfctzxdm342zkcq5r4hnq";
const CONSTELLATION_URL = "https://constellation.microcosm.blue";

// ── decodePolyline ─────────────────────────────────────────────────
// Decodes a Google encoded polyline string into a GeoJSON Feature.
// GeoJSON uses [longitude, latitude] order; Leaflet's GeoJSON layer expects this.
function decodePolyline(encoded: string) {
  const coords = [];
  let index = 0,
    lat = 0,
    lng = 0;
  while (index < encoded.length) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coords.push([lat / 1e5, lng / 1e5]);
  }
  return {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: coords.map(([la, lo]) => [lo, la]),
    },
  };
}

// ── normaliseStats ─────────────────────────────────────────────────
// Converts wire units (metres/seconds) to display units (km/minutes).
function normaliseStats(
  stats: { distance?: number; duration?: number; elevation?: number } | null,
) {
  if (!stats) return null;
  return {
    distance:
      stats.distance != null
        ? Math.round(stats.distance / 100) / 10
        : undefined,
    duration:
      stats.duration != null ? Math.round(stats.duration / 60) : undefined,
    elevation: stats.elevation ?? undefined,
  };
}

// ── Author helpers ─────────────────────────────────────────────────
function toInitials(str: string) {
  const parts = str.split(/[.\-]/);
  return parts
    .slice(0, 2)
    .map((p) => (p[0] ?? "").toUpperCase())
    .join("");
}

// Extracts { handle, initials } from a resolved DID document.
// Falls back to a truncated DID if alsoKnownAs is absent.
function authorFromDidDoc(did: string, doc: { alsoKnownAs?: string[] }) {
  const raw = doc?.alsoKnownAs?.[0];
  if (raw) {
    const handle = raw.replace(/^at:\/\//, "");
    return { handle, initials: toInitials(handle) };
  }
  // fallback: first 4 chars of the method-specific part
  const short = did.split(":").slice(2).join(":").slice(0, 4);
  return { handle: did, initials: short.slice(0, 2).toUpperCase() };
}

// Extracts the PDS endpoint URL from a DID document.
function pdsFromDidDoc(doc: {
  service?: { type: string; serviceEndpoint: string }[];
}) {
  const svc = doc?.service?.find((s) => s.type === "AtprotoPersonalDataServer");
  return svc?.serviceEndpoint ?? null;
}

// ── listRecords ────────────────────────────────────────────────────
// Fetches all records in a collection from the mapped.at service account PDS.
async function listRecords(collection: string) {
  const url =
    `${MAPPED_AT_PDS}/xrpc/com.atproto.repo.listRecords` +
    `?repo=${MAPPED_AT_DID}&collection=${collection}&limit=100`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`listRecords(${collection}) HTTP ${res.status}`);
  return (await res.json()).records ?? [];
}

// ── fetchServiceData ───────────────────────────────────────────────
// Fetches trails, locations, activities from the service account and returns
// URI→record lookup maps plus normalised arrays for public consumption.
let _cachedServiceData: ReturnType<typeof _buildFromRecs> | null = null;
let _serviceInflight: Promise<ReturnType<typeof _buildFromRecs>> | null = null;

export function fetchServiceData() {
  if (_cachedServiceData) return Promise.resolve(_cachedServiceData);
  if (!_serviceInflight) _serviceInflight = _fetchLiveServiceData();
  return _serviceInflight;
}

// Builds the service data object from raw PDS record arrays.
// Each record is { uri, value } as returned by com.atproto.repo.listRecords.
function _buildFromRecs(
  trailRecs: any[],
  locationRecs: any[],
  activityRecs: any[],
) {
  const activityMap = new Map();
  for (const { uri, cid, value } of activityRecs) {
    const rkey = uri.split("/").pop();
    activityMap.set(uri, { uri, cid, rkey, name: value.name });
  }

  const locationMap = new Map();
  for (const { uri, value } of locationRecs) {
    const rkey = uri.split("/").pop();
    locationMap.set(uri, {
      uri,
      rkey,
      name: value.name ?? null,
      lat: parseFloat(value.latitude),
      lng: parseFloat(value.longitude),
    });
  }

  const trailMap = new Map();
  for (const { uri, cid, value } of trailRecs) {
    const rkey = uri.split("/").pop();
    const activityType = value.activityType?.uri
      ? (activityMap.get(value.activityType.uri) ?? null)
      : null;
    const locations = (value.locations ?? [])
      .map((ref: { uri: string }) => locationMap.get(ref.uri))
      .filter(Boolean);
    trailMap.set(uri, {
      uri,
      cid,
      rkey,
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

async function _fetchLiveServiceData() {
  const [trailRecs, locationRecs, activityRecs] = await Promise.all([
    listRecords("at.mapped.trail"),
    listRecords("at.mapped.location"),
    listRecords("at.mapped.activity"),
  ]);
  const data = _buildFromRecs(trailRecs, locationRecs, activityRecs);
  _cachedServiceData = data;
  return data;
}


// ── collectPostRefs ────────────────────────────────────────────────
// Discovers all user posts that reference the mapped.at base post via basePost.
// Returns an array of { did, rkey } unique post references.
async function collectPostRefs() {
  const url =
    `${CONSTELLATION_URL}/xrpc/blue.microcosm.links.getBacklinks` +
    `?subject=${encodeURIComponent(MAPPED_AT_BASE_POST_URI)}&source=at.mapped.post:basePost.uri&limit=100`;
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
async function resolveDidInfo(did: Parameters<typeof _didResolver.resolve>[0]) {
  try {
    const didDoc = (await _didResolver.resolve(did)) as { document: any } | any;
    const doc = didDoc?.document ?? didDoc;
    const pds = pdsFromDidDoc(doc);
    if (!pds) return null;

    // describeRepo returns the account's current handle directly
    const repoRes = await fetch(
      `${pds}/xrpc/com.atproto.repo.describeRepo?repo=${encodeURIComponent(did)}`,
    );
    const handle = repoRes.ok ? ((await repoRes.json()).handle ?? null) : null;

    const author = handle
      ? { handle, initials: toInitials(handle) }
      : authorFromDidDoc(did, doc); // fallback to alsoKnownAs parsing

    return { author, pds };
  } catch (err) {
    console.warn(`DID resolution failed for ${did}:`, err);
    return null;
  }
}

export async function fetchPds(did: string): Promise<string | null> {
  const info = await resolveDidInfo(did as Parameters<typeof _didResolver.resolve>[0]);
  return info?.pds ?? null;
}

// ── fetchPostRecord ────────────────────────────────────────────────
// Fetches a single at.mapped.post record from its author's PDS.
// Returns the raw record value, or null on failure.
async function fetchPostRecord(pds: string, did: string, rkey: string) {
  try {
    const url =
      `${pds}/xrpc/com.atproto.repo.getRecord` +
      `?repo=${encodeURIComponent(did)}&collection=at.mapped.post&rkey=${rkey}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return ((await res.json()).value as Post) ?? null;
  } catch (err) {
    console.warn(
      `fetchPostRecord failed for at://${did}/at.mapped.post/${rkey}:`,
      err,
    );
    return null;
  }
}

export type Post = {
  uri: string;
  rkey: string;
  pds: string;
  author: any;
  title: string | null;
  text: string | null;
  timestamp: number;
  activityType: any | null;
  location: any | null;
  trail: any | null;
  stats: {
    distance?: number;
    duration?: number;
    elevation?: number;
  } | null;
  images: Array<{ image: BlobRef; alt?: string }> | null;
};

// ── _hydratePost ───────────────────────────────────────────────────
// Builds the normalised Post object from raw PDS value + lookup maps + author.
function _hydratePost(
  did: string,
  rkey: string,
  value: any,
  author: any,
  {
    trails,
    locations,
    activities,
  }: { trails: any; locations: any; activities: any },
  pds: string,
): Post {
  const uri = `at://${did}/at.mapped.post/${rkey}`;
  const activityType = value.activity?.uri
    ? (activities.find((a: any) => a.uri === value.activity.uri) ?? null)
    : null;
  const location = value.location?.uri
    ? (locations.find((a: any) => a.uri === value.location.uri) ?? null)
    : null;
  const trail = value.trail?.uri
    ? (trails.find((a: any) => a.uri === value.trail.uri) ?? null)
    : null;

  return {
    uri,
    rkey,
    pds,
    author,
    title: value.title ?? null,
    text: value.text ?? null,
    timestamp: value.timestamp,
    activityType,
    location,
    trail,
    stats: normaliseStats(value.stats ?? null),
    images: value.images ?? null,
  };
}

// ── Post cache helpers ─────────────────────────────────────────────
const POST_CACHE_KEY = "mapped_cache";
const POST_CACHE_TTL_MS = 60_000;

function _readPostsCache() {
  try {
    const raw = localStorage.getItem(POST_CACHE_KEY);
    if (!raw) return null;
    const { posts, cachedAt } = JSON.parse(raw) as {
      posts: Post[];
      cachedAt: number;
    };
    if (Date.now() - cachedAt > POST_CACHE_TTL_MS) return null;
    // Revive Date objects (JSON serialises them as strings)
    return posts; //posts.map((p) => ({ ...p, timestamp: new Date(p.timestamp) }));
  } catch (_) {
    return null;
  }
}

function _writePostsCache(posts: Post[]) {
  try {
    localStorage.setItem(
      POST_CACHE_KEY,
      JSON.stringify({ posts, cachedAt: Date.now() }),
    );
  } catch (_) {
    // localStorage may be unavailable (private browsing, quota exceeded) — ignore
  }
}

// ── fetchAll ───────────────────────────────────────────────────────
// Main entry point. Returns cached data instantly when available.
// Revalidates posts in background; dispatches 'mapped:posts' on update.
let _cachedResult: {
  trails: any;
  locations: any;
  activities: any;
  posts: Post[];
} | null = null;
let _fetchAllInflight: Promise<{
  trails: any;
  locations: any;
  activities: any;
  posts: Post[];
}> | null = null;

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
async function _fetchPosts(serviceData: ReturnType<typeof _buildFromRecs>) {
  const postRefs = await collectPostRefs();

  const uniqueDids = [...new Set(postRefs.map((r) => r.did))];
  const didInfoMap = new Map();
  await Promise.all(
    uniqueDids.map(async (did) => {
      const info = await resolveDidInfo(did);
      if (info) didInfoMap.set(did, info);
    }),
  );

  const posts = (
    await Promise.all(
      postRefs.map(async ({ did, rkey }) => {
        const info = didInfoMap.get(did);
        if (!info) return null;
        const value = await fetchPostRecord(info.pds, did, rkey);
        if (!value) return null;
        return _hydratePost(did, rkey, value, info.author, serviceData, info.pds);
      }),
    )
  ).filter((p): p is Post => p !== null);

  posts.sort((a, b) => b!.timestamp - a!.timestamp);
  return posts;
}

async function _revalidatePosts(
  serviceData: ReturnType<typeof _buildFromRecs>,
) {
  try {
    const prevPosts = _cachedResult?.posts ?? [];
    const posts = await _fetchPosts(serviceData);
    _writePostsCache(posts);
    const { trails, locations, activities } = serviceData;
    _cachedResult = { trails, locations, activities, posts };
    if (_postsChanged(prevPosts, posts)) {
      document.dispatchEvent(new CustomEvent("mapped:posts"));
    }
  } catch (_) {
    // Silently ignore — stale data is fine
  }
}

function _postsChanged(prev: Post[], next: Post[]) {
  if (prev.length !== next.length) return true;
  return prev.some(
    (p, i) => p.uri !== next[i].uri || p.timestamp !== next[i].timestamp,
  );
}

export type BlobRef = {
  $type: "blob";
  ref: { $link: string };
  mimeType: string;
  size: number;
};

// ── uploadBlob ────────────────────────────────────────────────────
async function uploadBlob(agent: OAuthUserAgent, file: File): Promise<BlobRef> {
  const rpc = new Client<
    {},
    {
      "com.atproto.repo.uploadBlob": {
        input: Blob;
      };
    }
  >({ handler: agent });
  const result = await ok(
    rpc.post("com.atproto.repo.uploadBlob", {
      input: file,
      headers: { "Content-Type": file.type },
      as: "json",
    })
  ) as unknown as { blob: BlobRef };
  return result.blob;
}

// ── createPost ────────────────────────────────────────────────────
// Writes an at.mapped.post record to the user's PDS and optimistically
// prepends it to the feed cache.
// agent         — OAuthUserAgent instance (from @atcute/oauth-browser-client)
// did           — the user's DID string
// handle        — the user's handle string (for display in the optimistic post)
// activityEntry — entry from serviceData.activityMap with { uri, cid, name }
// trailEntry    — entry from serviceData.trailMap with { uri, cid, name, ... }
// title         — optional string (max 100 chars)
// text          — optional string (max 500 chars)
export async function createPost(
  agent: OAuthUserAgent,
  {
    did,
    handle,
    pds,
    activityEntry,
    trailEntry,
    title,
    text,
    images,
    stats,
  }: {
    did: string;
    handle: string;
    pds: string;
    activityEntry: { uri: string; cid: string; name: string };
    trailEntry: { uri: string; cid: string; name: string };
    title?: string;
    text?: string;
    images?: { file: File; alt?: string }[];
    stats?: { distance?: number; duration?: number; elevation?: number };
  },
) {
  // Upload images in parallel before creating the record
  let imageRefs: Array<{ image: BlobRef; alt?: string }> | undefined;
  if (images && images.length > 0) {
    const blobRefs = await Promise.all(images.map(({ file }) => uploadBlob(agent, file)));
    imageRefs = blobRefs.map((image, i) => ({
      image,
      ...(images[i].alt ? { alt: images[i].alt } : {}),
    }));
  }
  const rpc = new Client<
    {},
    {
      "com.atproto.repo.createRecord": {
        input: {
          repo: string;
          collection: string;
          record: any;
        };
      };
    }
  >({ handler: agent });

  const record: {
    title?: string;
    text?: string;
    $type: string;
    timestamp: string;
    activity: { uri: string; cid: string };
    trail: { uri: string; cid: string };
    basePost: { uri: string; cid: string };
    images?: Array<{ image: BlobRef; alt?: string }>;
    stats?: { distance?: number; duration?: number; elevation?: number };
  } = {
    $type: "at.mapped.post",
    timestamp: new Date().toISOString(),
    activity: { uri: activityEntry.uri, cid: activityEntry.cid },
    trail: { uri: trailEntry.uri, cid: trailEntry.cid },
    basePost: { uri: MAPPED_AT_BASE_POST_URI, cid: MAPPED_AT_BASE_POST_CID },
  };
  if (title) record.title = title;
  if (text) record.text = text;
  if (imageRefs) record.images = imageRefs;
  if (stats && Object.values(stats).some((v) => v !== undefined)) record.stats = stats;

  const res = (await ok(
    rpc.post("com.atproto.repo.createRecord", {
      input: { repo: did, collection: "at.mapped.post", record },
      as: "json",
    }),
  )) as { uri: string };

  const rkey = res.uri.split("/").pop()!;
  const author = { handle, initials: toInitials(handle) };

  // Optimistic update: prepend to in-memory cache
  if (_cachedResult) {
    const post = _hydratePost(did, rkey, record, author, _cachedResult, pds);
    _cachedResult.posts.unshift(post);
    _writePostsCache(_cachedResult.posts);
    document.dispatchEvent(new CustomEvent("mapped:posts"));
  }
}
