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
const MAPPED_AT_BACKEND_URL = "https://mapped-at-backend.val.run";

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
  memberRecs: any[],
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
  const memberDids = new Set<string>(
    memberRecs.map((r: any) => r.value?.did).filter(Boolean),
  );

  return {
    trailMap,
    locationMap,
    activityMap,
    trails,
    locations,
    activities,
    memberDids,
  };
}

async function _fetchLiveServiceData() {
  const [trailRecs, locationRecs, activityRecs, memberRecs] = await Promise.all(
    [
      listRecords("at.mapped.trail"),
      listRecords("at.mapped.location"),
      listRecords("at.mapped.activity"),
      listRecords("at.mapped.member"),
    ],
  );
  const data = _buildFromRecs(
    trailRecs,
    locationRecs,
    activityRecs,
    memberRecs,
  );
  _cachedServiceData = data;
  return data;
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
  const info = await resolveDidInfo(
    did as Parameters<typeof _didResolver.resolve>[0],
  );
  return info?.pds ?? null;
}

// ── createProfile ──────────────────────────────────────────────────
// Creates an at.mapped.profile singleton in the user's repo (if absent),
// then registers the user with the backend so a member record is written
// to the service account. Safe to call on every login — both are idempotent.
async function _profileExists(pds: string, did: string): Promise<boolean> {
  try {
    const res = await fetch(
      `${pds}/xrpc/com.atproto.repo.getRecord?` +
        `repo=${encodeURIComponent(did)}&collection=at.mapped.profile&rkey=self`,
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function createProfile(
  agent: OAuthUserAgent,
  { did, pds }: { did: string; pds: string },
): Promise<void> {
  const exists = await _profileExists(pds, did);

  if (!exists) {
    const rpc = new Client<
      {},
      {
        "com.atproto.repo.createRecord": {
          input: {
            repo: string;
            collection: string;
            rkey: string;
            record: unknown;
          };
        };
      }
    >({ handler: agent });
    await ok(
      rpc.post("com.atproto.repo.createRecord", {
        input: {
          repo: did,
          rkey: "self",
          collection: "at.mapped.profile",
          record: {
            createdAt: new Date().toISOString(),
          },
        },
        as: "json",
      }),
    );
  }
  setTimeout(() => {
    // Register with backend — idempotent, non-blocking
    fetch(`${MAPPED_AT_BACKEND_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ did }),
    }).catch((err) => console.warn("Registration backend call failed:", err));
  }, 500);
}

// ── submitTrail ────────────────────────────────────────────────────
// Submits a new trail to the service account via the backend.
// Returns the service account's { uri, cid } for use in createPost.
export async function submitTrail(
  did: string,
  trail: {
    name: string;
    polyline?: string;
    activityType?: { uri: string; cid: string };
    locations?: { uri: string; cid: string }[];
  },
): Promise<{ uri: string; cid: string }> {
  const res = await fetch(`${MAPPED_AT_BACKEND_URL}/submit-trail`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ did, trail }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(
      (err as { error?: string }).error ?? "Trail submission failed",
    );
  }
  return res.json();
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

function _readPostsCache(did: string) {
  try {
    const raw = localStorage.getItem(`${POST_CACHE_KEY}_${did}`);
    if (!raw) return null;
    const { posts, cachedAt } = JSON.parse(raw) as {
      posts: Post[];
      cachedAt: number;
    };
    if (Date.now() - cachedAt > POST_CACHE_TTL_MS) return null;
    return posts;
  } catch (_) {
    return null;
  }
}

function _writePostsCache(did: string, posts: Post[]) {
  try {
    localStorage.setItem(
      `${POST_CACHE_KEY}_${did}`,
      JSON.stringify({ posts, cachedAt: Date.now() }),
    );
  } catch (_) {
    // localStorage may be unavailable (private browsing, quota exceeded) — ignore
  }
}

// ── fetchAll ───────────────────────────────────────────────────────
// Returns posts for the logged-in user based on their follow graph.
// When called without opts (logged-out), returns service data with empty posts.
const _cachedResults = new Map<
  string,
  { trails: any; locations: any; activities: any; posts: Post[] }
>();
const _fetchAllInflights = new Map<
  string,
  Promise<{ trails: any; locations: any; activities: any; posts: Post[] }>
>();

export function fetchAll(opts?: { did?: string; pds?: string }) {
  const did = opts?.did;
  const pds = opts?.pds ?? "";

  if (!did) {
    return fetchServiceData().then(({ trails, locations, activities }) => ({
      trails,
      locations,
      activities,
      posts: [] as Post[],
    }));
  }

  const cached = _cachedResults.get(did);
  if (cached) return Promise.resolve(cached);

  const inflight = _fetchAllInflights.get(did);
  if (inflight) return inflight;

  const promise = _fetchAll(did, pds);
  _fetchAllInflights.set(did, promise);
  return promise;
}

async function _fetchAll(did: string, pds: string) {
  const serviceData = await fetchServiceData();
  const { trails, locations, activities } = serviceData;

  // Serve from localStorage cache if fresh
  const cached = _readPostsCache(did);
  if (cached) {
    const result = { trails, locations, activities, posts: cached };
    _cachedResults.set(did, result);
    _fetchAllInflights.delete(did);
    _revalidatePosts(serviceData, did, pds);
    return result;
  }

  // Cold fetch
  const posts = await _fetchPosts(serviceData, did, pds);
  _writePostsCache(did, posts);
  const result = { trails, locations, activities, posts };
  _cachedResults.set(did, result);
  _fetchAllInflights.delete(did);
  return result;
}

// Fetches the DIDs that `did` follows, from their PDS.
// Only retrieves the first 100 follows (no pagination — sufficient for MVP).
async function getFollows(did: string, pds: string): Promise<string[]> {
  try {
    const url =
      `${pds}/xrpc/com.atproto.repo.listRecords` +
      `?repo=${encodeURIComponent(did)}&collection=app.bsky.graph.follow&limit=100`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const { records } = await res.json();
    return (records ?? [])
      .map((r: any) => r.value?.subject)
      .filter((s: unknown): s is string => typeof s === "string");
  } catch {
    return [];
  }
}

// Lists all at.mapped.post records for a user from their PDS.
async function listUserPosts(pds: string, did: string): Promise<any[]> {
  try {
    const url =
      `${pds}/xrpc/com.atproto.repo.listRecords` +
      `?repo=${encodeURIComponent(did)}&collection=at.mapped.post&limit=100`;
    const res = await fetch(url);
    if (!res.ok) return [];
    return (await res.json()).records ?? [];
  } catch {
    return [];
  }
}

async function _fetchPosts(
  serviceData: ReturnType<typeof _buildFromRecs>,
  loggedInDid: string,
  loggedInPds: string,
) {
  // Get who the logged-in user follows
  const followedDids = await getFollows(loggedInDid, loggedInPds);

  // Keep only follows who are mapped.at members
  const memberFollows = followedDids.filter((did) =>
    serviceData.memberDids.has(did),
  );

  // Resolve DID info (author + PDS) for each member-follow in parallel
  const didInfoMap = new Map<string, { author: any; pds: string }>();
  await Promise.all(
    memberFollows.map(async (did) => {
      const info = await resolveDidInfo(
        did as Parameters<typeof _didResolver.resolve>[0],
      );
      if (info) didInfoMap.set(did, info);
    }),
  );

  // Fetch all posts from each member-follow in parallel
  const allPosts = (
    await Promise.all(
      memberFollows.map(async (did) => {
        const info = didInfoMap.get(did);
        if (!info) return [];
        const records = await listUserPosts(info.pds, did);
        return records.map((r: any) =>
          _hydratePost(
            did,
            r.uri.split("/").pop()!,
            r.value,
            info.author,
            serviceData,
            info.pds,
          ),
        );
      }),
    )
  ).flat();

  allPosts.sort((a, b) => b.timestamp - a.timestamp);
  return allPosts;
}

async function _revalidatePosts(
  serviceData: ReturnType<typeof _buildFromRecs>,
  did: string,
  pds: string,
) {
  try {
    const prevPosts = _cachedResults.get(did)?.posts ?? [];
    const posts = await _fetchPosts(serviceData, did, pds);
    _writePostsCache(did, posts);
    const { trails, locations, activities } = serviceData;
    _cachedResults.set(did, { trails, locations, activities, posts });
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
  const result = (await ok(
    rpc.post("com.atproto.repo.uploadBlob", {
      input: file,
      headers: { "Content-Type": file.type },
      as: "json",
    }),
  )) as unknown as { blob: BlobRef };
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
    const blobRefs = await Promise.all(
      images.map(({ file }) => uploadBlob(agent, file)),
    );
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
    images?: Array<{ image: BlobRef; alt?: string }>;
    stats?: { distance?: number; duration?: number; elevation?: number };
  } = {
    $type: "at.mapped.post",
    timestamp: new Date().toISOString(),
    activity: { uri: activityEntry.uri, cid: activityEntry.cid },
    trail: { uri: trailEntry.uri, cid: trailEntry.cid },
  };
  if (title) record.title = title;
  if (text) record.text = text;
  if (imageRefs) record.images = imageRefs;
  if (stats && Object.values(stats).some((v) => v !== undefined))
    record.stats = stats;

  const res = (await ok(
    rpc.post("com.atproto.repo.createRecord", {
      input: { repo: did, collection: "at.mapped.post", record },
      as: "json",
    }),
  )) as { uri: string };

  const rkey = res.uri.split("/").pop()!;
  const author = { handle, initials: toInitials(handle) };

  // Optimistic update: prepend to in-memory cache
  const cached = _cachedResults.get(did);
  if (cached) {
    const post = _hydratePost(did, rkey, record, author, cached, pds);
    cached.posts.unshift(post);
    _writePostsCache(did, cached.posts);
    document.dispatchEvent(new CustomEvent("mapped:posts"));
  }
}
