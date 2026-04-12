import { Client, ok } from "@atcute/client";
import {
  CompositeDidDocumentResolver,
  PlcDidDocumentResolver,
  WebDidDocumentResolver,
} from "@atcute/identity-resolver";
import type { OAuthUserAgent } from "@atcute/oauth-browser-client";

const CONSTELLATION_URL = "https://constellation.microcosm.blue";
export const MAPPED_AT_DID = "did:plc:l5m5nuh5cvdatyn5fjxar2sh";
const MAPPED_AT_BACKEND_URL = "https://mapped-at-backend.val.run";

// ── DID resolver ───────────────────────────────────────────────────
const didResolver = new CompositeDidDocumentResolver({
  methods: {
    plc: new PlcDidDocumentResolver(),
    web: new WebDidDocumentResolver(),
  },
});

export type Did = `did:plc:${string}` | `did:web:${string}`;

const resolvedDidInfoCache = new Map<
  string,
  { handle: string | null; pds: { serviceEndpoint: string } } | null
>();

export async function resolveDidInfo(dids: Did[]) {
  // deduplicate
  const uniqueDids = Array.from(new Set(dids));
  const results = await Promise.all(
    uniqueDids.map(async (did) => {
      if (resolvedDidInfoCache.has(did)) {
        return resolvedDidInfoCache.get(did) ?? null;
      }

      try {
        const didDoc = await didResolver.resolve(did);
        const pds = didDoc.service?.find(
          (s) => s.type === "AtprotoPersonalDataServer",
        );
        if (!pds) return null;

        const url = `${pds.serviceEndpoint}/xrpc/com.atproto.repo.describeRepo?repo=${encodeURIComponent(did)}`;
        // describeRepo returns the account's current handle directly
        const repoRes = await fetch(url);
        const handle = repoRes.ok
          ? ((await repoRes.json()).handle ?? null)
          : null;

        return { handle, pds };
      } catch (err) {
        console.warn(`DID resolution failed for ${did}:`, err);
        return null;
      }
    }),
  );

  return results;
}

export async function fetchPds(did: string): Promise<string | null> {
  const [info] = await resolveDidInfo([did as Did]);
  const endpoint = info?.pds.serviceEndpoint;
  return typeof endpoint === "string" ? endpoint : null;
}

export async function collectPostRefs(
  subject: string,
): Promise<Array<{ did: Did; rkey: string }>> {
  const url =
    `${CONSTELLATION_URL}/xrpc/blue.microcosm.links.getBacklinks` +
    `?subject=${encodeURIComponent(subject)}&source=at.mapped.post:trail.uri&limit=100`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const links = (await res.json()).records ?? [];

  const seen = new Set();
  const refs: { did: Did; rkey: string }[] = [];
  for (const { did, rkey } of links) {
    const uri = `at://${did}/at.mapped.post/${rkey}`;
    if (seen.has(uri)) continue;
    seen.add(uri);
    refs.push({ did, rkey });
  }
  return refs;
}

export type TrailRecord = {
  uri: string;
  name?: string;
  text?: string;
  timestamp?: number;
  polyline?: string;
  activityType?: { uri: string; cid: string };
  locations?: { uri: string; cid: string }[];
  contributor?: string;
};

const resolvedTrailCache = new Map<string, any>();

export async function fetchTrails(refs: { did: Did; rkey: string }[]) {
  const uniqueDids = Array.from(new Set(refs.map((r) => r.did)));
  const didInfoMap = new Map(
    (await resolveDidInfo(uniqueDids)).map((info, i) => [uniqueDids[i], info]),
  );
  const trails: TrailRecord[] = [];
  for (const { did, rkey } of refs) {
    const cacheKey = `${did}/at.mapped.trail/${rkey}`;
    if (resolvedTrailCache.has(cacheKey)) {
      trails.push(resolvedTrailCache.get(cacheKey)!);
    }
    try {
      const didInfo = didInfoMap.get(did);
      if (!didInfo) {
        console.warn(`No DID info found for ${did}, skipping trail ${rkey}`);
        continue;
      }
      const { pds } = didInfo;
      const url =
        `${pds.serviceEndpoint}/xrpc/com.atproto.repo.getRecord?` +
        `repo=${encodeURIComponent(did)}&collection=at.mapped.trail&rkey=${encodeURIComponent(rkey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch trail record");
      const { value } = await res.json();
      const trail = {
        ...value,
        uri: `at://${did}/at.mapped.trail/${rkey}`,
      };
      resolvedTrailCache.set(cacheKey, trail);
      trails.push(trail);
    } catch (err) {
      console.warn(`Failed to fetch trail ${did}/${rkey}:`, err);
    }
  }
  return trails;
}

export type PostRecord = {
  uri: string;
  rkey?: string;
  author?: { did: string; handle: string | null };
  pds?: string;
  title?: string;
  text?: string;
  timestamp?: string;
  activity?: { uri: string; cid: string; name?: string };
  location?: { uri: string; cid: string; name?: string };
  trail?: { uri: string; cid: string };
  images?: Array<{ image: BlobRef; alt?: string }>;
  stats?: {
    distance?: number;
    duration?: number;
    elevation?: number;
  };
};

const resolvedPostCache = new Map<string, PostRecord>();

export async function fetchPosts(refs: { did: Did; rkey: string }[]) {
  const uniqueDids = Array.from(new Set(refs.map((r) => r.did)));
  const didInfoMap = new Map(
    (await resolveDidInfo(uniqueDids)).map((info, i) => [uniqueDids[i], info]),
  );
  const posts: PostRecord[] = [];
  for (const { did, rkey } of refs) {
    const cacheKey = `${did}/at.mapped.post/${rkey}`;
    if (resolvedPostCache.has(cacheKey)) {
      posts.push(resolvedPostCache.get(cacheKey)!);
    }
    const didInfo = didInfoMap.get(did);
    if (!didInfo) {
      console.warn(`No DID info found for ${did}, skipping post ${rkey}`);
      continue;
    }
    try {
      const { pds } = didInfo;
      // https://amanita.us-east.host.bsky.network
      // /xrpc/com.atproto.repo.getRecord?
      // repo=did%3Aplc%3Aoxdlsmnvpk2riyyuvq5jtdkd
      // &collection=at.mapped.post&rkey=3mja4d427qe2z
      const url =
        `${pds.serviceEndpoint}/xrpc/com.atproto.repo.getRecord?` +
        `repo=${encodeURIComponent(did)}&collection=at.mapped.post&rkey=${encodeURIComponent(rkey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch post record");
      const { value } = await res.json();
      const post = {
        author: {
          did,
          handle: didInfo.handle,
        },
        uri: `at://${did}/at.mapped.post/${rkey}`,
        rkey,
        pds: pds.serviceEndpoint,
        ...value,
      };
      resolvedPostCache.set(cacheKey, post);
      posts.push(post);
    } catch (err) {
      console.warn(`Failed to fetch post ${did}/${rkey}:`, err);
    }
  }

  return posts;
}

export async function fetchPostByUri(uri: string) {
  const match = uri.match(/^at:\/\/([^/]+)\/at\.mapped\.post\/([^/]+)$/);
  if (!match) {
    throw new Error(`Invalid post URI format: ${uri}`);
  }
  const [, did, rkey] = match;
  const posts = await fetchPosts([{ did: did as Did, rkey }]);
  return posts[0] ?? null;
}

export async function fetchTrailByUri(uri: string) {
  const match = uri.match(/^at:\/\/([^/]+)\/at\.mapped\.trail\/([^/]+)$/);
  if (!match) {
    throw new Error(`Invalid trail URI format: ${uri}`);
  }
  const [, did, rkey] = match;
  const trails = await fetchTrails([{ did: did as Did, rkey }]);
  return trails[0] ?? null;
}

export async function fetchActivityByUri(uri: string) {
  const match = uri.match(/^at:\/\/([^/]+)\/at\.mapped\.activity\/([^/]+)$/);
  if (!match) {
    throw new Error(`Invalid activity URI format: ${uri}`);
  }
  const [, did, rkey] = match;
  const activities = await fetchActivities([{ did: did as Did, rkey }]);
  return activities[0] ?? null;
}

export async function fetchLocationByUri(uri: string) {
  const match = uri.match(/^at:\/\/([^/]+)\/at\.mapped\.location\/([^/]+)$/);
  if (!match) {
    throw new Error(`Invalid location URI format: ${uri}`);
  }
  const [, did, rkey] = match;
  const locations = await fetchLocations([{ did: did as Did, rkey }]);
  return locations[0] ?? null;
}

export type ActivityRecord = {
  uri: string;
  name?: string;
};

const resolvedActivityCache = new Map<string, ActivityRecord[]>();
export async function fetchActivities(refs: { did: Did; rkey: string }[]) {
  const uniqueDids = Array.from(new Set(refs.map((r) => r.did)));
  const didInfoMap = new Map(
    (await resolveDidInfo(uniqueDids)).map((info, i) => [uniqueDids[i], info]),
  );
  const activities: ActivityRecord[] = [];
  for (const { did, rkey } of refs) {
    const cacheKey = `${did}/at.mapped.activity/${rkey}`;
    if (resolvedActivityCache.has(cacheKey)) {
      activities.push(...resolvedActivityCache.get(cacheKey)!);
      continue;
    }
    const didInfo = didInfoMap.get(did);
    if (!didInfo) {
      console.warn(`No DID info found for ${did}, skipping activity ${rkey}`);
      continue;
    }
    try {
      const { pds } = didInfo;
      const url =
        `${pds.serviceEndpoint}/xrpc/com.atproto.repo.getRecord?` +
        `repo=${encodeURIComponent(did)}&collection=at.mapped.activity&rkey=${encodeURIComponent(rkey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch activity record");
      const { value } = await res.json();
      const activity = {
        ...value,
        uri: `at://${did}/at.mapped.activity/${rkey}`,
      };
      activities.push(activity);
      resolvedActivityCache.set(cacheKey, [activity]);
    } catch (err) {
      console.warn(`Failed to fetch activity ${did}/${rkey}:`, err);
    }
  }
  return activities;
}

const resolvedLocationCache = new Map<string, any>();
export async function fetchLocations(refs: { did: Did; rkey: string }[]) {
  const uniqueDids = Array.from(new Set(refs.map((r) => r.did)));
  const didInfoMap = new Map(
    (await resolveDidInfo(uniqueDids)).map((info, i) => [uniqueDids[i], info]),
  );
  const locations: any[] = [];
  for (const { did, rkey } of refs) {
    const cacheKey = `${did}/at.mapped.location/${rkey}`;
    if (resolvedLocationCache.has(cacheKey)) {
      locations.push(resolvedLocationCache.get(cacheKey)!);
      continue;
    }
    const didInfo = didInfoMap.get(did);
    if (!didInfo) {
      console.warn(`No DID info found for ${did}, skipping location ${rkey}`);
      continue;
    }
    try {
      const { pds } = didInfo;
      const url =
        `${pds.serviceEndpoint}/xrpc/com.atproto.repo.getRecord?` +
        `repo=${encodeURIComponent(did)}&collection=at.mapped.location&rkey=${encodeURIComponent(rkey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch location record");
      const { value } = await res.json();
      const location = {
        ...value,
        uri: `at://${did}/at.mapped.location/${rkey}`,
      };
      locations.push(location);
      resolvedLocationCache.set(cacheKey, location);
    } catch (err) {
      console.warn(`Failed to fetch location ${did}/${rkey}:`, err);
    }
  }
  return locations;
}

export const fetchRecord = async (
  did: Did,
  collection: string,
  rkey: string,
) => {
  const didInfo = await resolveDidInfo([did]);
  if (!didInfo[0]) {
    throw new Error(`No DID info found for ${did}`);
  }
  const { pds } = didInfo[0];
  const url =
    `${pds.serviceEndpoint}/xrpc/com.atproto.repo.getRecord?` +
    `repo=${encodeURIComponent(did)}&collection=${encodeURIComponent(
      collection,
    )}&rkey=${encodeURIComponent(rkey)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch record ${did}/${collection}/${rkey}`);
  }
  const { value } = await res.json();
  return {
    ...value,
    uri: `at://${did}/${collection}/${rkey}`,
  };
};

export async function fetchRecordByUri(uri: string) {
  const match = uri.match(/^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (!match) {
    throw new Error(`Invalid URI format: ${uri}`);
  }
  const [, did, collection, rkey] = match;
  return await fetchRecord(did as Did, collection, rkey);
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
    handle: _handle,
    pds: _pds,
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

  return res;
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

// ── fetchServiceData ──────────────────────────────────────────────────────────
export type ServiceActivity = {
  uri: string;
  cid: string;
  rkey: string;
  name: string;
};
export type ServiceLocation = {
  uri: string;
  cid: string;
  rkey: string;
  name: string | null;
};
export type ServiceTrail = {
  uri: string;
  cid: string;
  rkey: string;
  name: string;
  polyline?: string;
  activityType?: { uri: string; cid: string };
  locations: ServiceLocation[];
};
export type ServiceData = {
  activityMap: Map<string, ServiceActivity>;
  locationMap: Map<string, ServiceLocation>;
  trailMap: Map<string, ServiceTrail>;
  activities: ServiceActivity[];
  locations: ServiceLocation[];
  trails: ServiceTrail[];
};

async function listRecords(
  collection: string,
): Promise<Array<{ uri: string; cid: string; value: any }>> {
  const didInfo = await resolveDidInfo([MAPPED_AT_DID]);
  if (!didInfo[0]) return [];
  const { pds } = didInfo[0];
  const records: Array<{ uri: string; cid: string; value: any }> = [];
  let cursor: string | undefined;
  do {
    const url =
      `${pds.serviceEndpoint}/xrpc/com.atproto.repo.listRecords?` +
      `repo=${encodeURIComponent(MAPPED_AT_DID)}&collection=${encodeURIComponent(collection)}&limit=100` +
      (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
    const res = await fetch(url);
    if (!res.ok) break;
    const { records: recs, cursor: next } = await res.json();
    records.push(...(recs ?? []));
    cursor = next;
  } while (cursor);
  return records;
}

function _buildFromRecs(
  trailRecs: Array<{ uri: string; cid: string; value: any }>,
  locationRecs: Array<{ uri: string; cid: string; value: any }>,
  activityRecs: Array<{ uri: string; cid: string; value: any }>,
): ServiceData {
  const activityMap = new Map<string, ServiceActivity>();
  for (const { uri, cid, value } of activityRecs) {
    const rkey = uri.split("/").pop()!;
    activityMap.set(uri, { uri, cid, rkey, name: value.name });
  }

  const locationMap = new Map<string, ServiceLocation>();
  for (const { uri, cid, value } of locationRecs) {
    const rkey = uri.split("/").pop()!;
    locationMap.set(uri, { uri, cid, rkey, name: value.name ?? null });
  }

  const trailMap = new Map<string, ServiceTrail>();
  for (const { uri, cid, value } of trailRecs) {
    const rkey = uri.split("/").pop()!;
    const locations = (value.locations ?? [])
      .map((ref: { uri: string }) => locationMap.get(ref.uri))
      .filter(
        (l: ServiceLocation | undefined): l is ServiceLocation =>
          l !== undefined,
      );
    trailMap.set(uri, {
      uri,
      cid,
      rkey,
      name: value.name,
      ...(value.polyline ? { polyline: value.polyline } : {}),
      ...(value.activityType ? { activityType: value.activityType } : {}),
      locations,
    });
  }

  return {
    activityMap,
    locationMap,
    trailMap,
    activities: [...activityMap.values()],
    locations: [...locationMap.values()],
    trails: [...trailMap.values()],
  };
}

let _cachedServiceData: ServiceData | null = null;
let _serviceInflight: Promise<ServiceData> | null = null;

export function fetchServiceData(): Promise<ServiceData> {
  if (_cachedServiceData) return Promise.resolve(_cachedServiceData);
  if (!_serviceInflight) _serviceInflight = _fetchLiveServiceData();
  return _serviceInflight;
}

async function _fetchLiveServiceData(): Promise<ServiceData> {
  const [trailRecs, locationRecs, activityRecs] = await Promise.all([
    listRecords("at.mapped.trail"),
    listRecords("at.mapped.location"),
    listRecords("at.mapped.activity"),
  ]);
  const data = _buildFromRecs(trailRecs, locationRecs, activityRecs);
  _cachedServiceData = data;
  return data;
}
