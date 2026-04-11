// val/backend.ts
// Val.town HTTP val — Deno-compatible TypeScript.
//
// Required val.town environment secrets:
//   MAPPED_AT_IDENTIFIER    service account handle, e.g. "mapped.at"
//   MAPPED_AT_APP_PASSWORD  service account app password (not the main password)
//   MAPPED_AT_PDS           service account PDS URL, e.g. "https://leccinum.us-west.host.bsky.network"
//   MAPPED_AT_DID           service account DID, e.g. "did:plc:l5m5nuh5cvdatyn5fjxar2sh"

const SERVICE_ACCOUNT_PDS = Deno.env.get("MAPPED_AT_PDS") ?? "";
const SERVICE_ACCOUNT_DID = Deno.env.get("MAPPED_AT_DID") ?? "";

// ── Routing ───────────────────────────────────────────────────────────────────

export function handler(req: Request) {
  const url = new URL(req.url);

  if (req.method === "GET") {
    return Response.json({ ok: true });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  if (url.pathname === "/register") return handleRegister(req);
  if (url.pathname === "/submit-trail") return handleSubmitTrail(req);

  return Response.json({ error: "Not found" }, { status: 404 });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// Resolves a DID to the PDS serviceEndpoint via the DID document.
// Supports did:plc (via plc.directory) and did:web.
async function resolvePds(did: string): Promise<string | null> {
  try {
    let docUrl: string;
    if (did.startsWith("did:plc:")) {
      docUrl = `https://plc.directory/${did}`;
    } else if (did.startsWith("did:web:")) {
      const domain = did.slice(8).replace(/:/g, "/");
      docUrl = `https://${domain}/.well-known/did.json`;
    } else {
      return null;
    }
    const res = await fetch(docUrl);
    if (!res.ok) return null;
    const doc = await res.json();
    const svc = (doc.service ?? []).find(
      (s: { type: string }) => s.type === "AtprotoPersonalDataServer",
    ) as { serviceEndpoint: string } | undefined;
    return svc?.serviceEndpoint ?? null;
  } catch {
    return null;
  }
}

// Authenticates as the service account and returns a short-lived access JWT.
// Re-authenticates on every call — acceptable for low-traffic usage.
async function getServiceAccountToken(): Promise<string> {
  const identifier = Deno.env.get("MAPPED_AT_IDENTIFIER")!;
  const password = Deno.env.get("MAPPED_AT_APP_PASSWORD")!;
  const res = await fetch(
    `${SERVICE_ACCOUNT_PDS}/xrpc/com.atproto.server.createSession`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    },
  );
  if (!res.ok) throw new Error(`Service account auth failed: ${res.status}`);
  const { accessJwt } = await res.json();
  return accessJwt;
}

// ── Handlers ──────────────────────────────────────────────────────────────────

async function handleRegister(req: Request): Promise<Response> {
  // Parse body
  let body: { did?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { did } = body;
  if (!did || typeof did !== "string") {
    return Response.json(
      { error: "Missing required field: did" },
      {
        status: 400,
      },
    );
  }
  if (!did.startsWith("did:")) {
    return Response.json({ error: "Invalid DID format" }, { status: 400 });
  }

  // Verify profile exists on the user's PDS
  const pds = await resolvePds(did);
  if (!pds) {
    return Response.json(
      { error: "Could not resolve DID to a PDS" },
      {
        status: 400,
      },
    );
  }

  const profileRes = await fetch(
    `${pds}/xrpc/com.atproto.repo.getRecord?` +
      `repo=${encodeURIComponent(did)}&collection=at.mapped.profile&rkey=self`,
  );
  if (!profileRes.ok) {
    return Response.json(
      { error: "at.mapped.profile not found on user PDS" },
      {
        status: 400,
      },
    );
  }

  // Idempotency: return early if already registered
  const membersRes = await fetch(
    `${SERVICE_ACCOUNT_PDS}/xrpc/com.atproto.repo.listRecords?` +
      `repo=${encodeURIComponent(
        SERVICE_ACCOUNT_DID,
      )}&collection=at.mapped.member&limit=100`,
  );
  if (membersRes.ok) {
    const { records } = (await membersRes.json()) as {
      records: { value: { did: string } }[];
    };
    if ((records ?? []).some((r) => r.value.did === did)) {
      return Response.json({ ok: true });
    }
  }

  // Create member record on service account
  const token = await getServiceAccountToken();
  const createRes = await fetch(
    `${SERVICE_ACCOUNT_PDS}/xrpc/com.atproto.repo.createRecord`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        repo: SERVICE_ACCOUNT_DID,
        collection: "at.mapped.member",
        record: {
          $type: "at.mapped.member",
          did,
          joinedAt: new Date().toISOString(),
        },
      }),
    },
  );

  if (!createRes.ok) {
    const err = await createRes.text();
    return Response.json(
      { error: `Failed to create member record: ${err}` },
      { status: 500 },
    );
  }

  return Response.json({ ok: true });
}

async function handleSubmitTrail(req: Request): Promise<Response> {
  // Parse body
  let body: {
    did?: unknown;
    trail?: {
      name?: unknown;
      polyline?: unknown;
      activityType?: unknown;
      locations?: unknown;
    };
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { did, trail } = body;
  if (!did || typeof did !== "string") {
    return Response.json(
      { error: "Missing required field: did" },
      {
        status: 400,
      },
    );
  }
  if (!did.startsWith("did:")) {
    return Response.json({ error: "Invalid DID format" }, { status: 400 });
  }
  if (!trail?.name || typeof trail.name !== "string") {
    return Response.json(
      { error: "Missing required field: trail.name" },
      {
        status: 400,
      },
    );
  }

  // Verify membership
  const membersRes = await fetch(
    `${SERVICE_ACCOUNT_PDS}/xrpc/com.atproto.repo.listRecords?` +
      `repo=${encodeURIComponent(
        SERVICE_ACCOUNT_DID,
      )}&collection=at.mapped.member&limit=100`,
  );
  if (!membersRes.ok) {
    return Response.json(
      { error: "Could not verify membership" },
      {
        status: 500,
      },
    );
  }
  const { records } = (await membersRes.json()) as {
    records: { value: { did: string } }[];
  };
  const isMember = (records ?? []).some((r) => r.value.did === did);
  if (!isMember) {
    return Response.json({ error: "Not a registered member" }, { status: 403 });
  }

  // Build trail record
  const trailRecord: Record<string, unknown> = {
    $type: "at.mapped.trail",
    name: trail.name,
    contributor: did,
  };
  if (typeof trail.polyline === "string") trailRecord.polyline = trail.polyline;
  if (trail.activityType) trailRecord.activityType = trail.activityType;
  if (Array.isArray(trail.locations)) trailRecord.locations = trail.locations;

  // Create trail on service account
  const token = await getServiceAccountToken();
  const createRes = await fetch(
    `${SERVICE_ACCOUNT_PDS}/xrpc/com.atproto.repo.createRecord`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        repo: SERVICE_ACCOUNT_DID,
        collection: "at.mapped.trail",
        record: trailRecord,
      }),
    },
  );

  if (!createRes.ok) {
    const err = await createRes.text();
    return Response.json(
      { error: `Failed to create trail: ${err}` },
      {
        status: 500,
      },
    );
  }

  const { uri, cid } = (await createRes.json()) as {
    uri: string;
    cid: string;
  };
  return Response.json({ uri, cid });
}
