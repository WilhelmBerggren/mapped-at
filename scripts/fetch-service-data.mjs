#!/usr/bin/env node
import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAPPED_AT_DID = 'did:plc:l5m5nuh5cvdatyn5fjxar2sh';
const MAPPED_AT_PDS = 'https://leccinum.us-west.host.bsky.network';
const OUT_PATH = join(dirname(fileURLToPath(import.meta.url)), '../public/data/service.json');

async function listRecords(collection) {
  const url = `${MAPPED_AT_PDS}/xrpc/com.atproto.repo.listRecords` +
    `?repo=${MAPPED_AT_DID}&collection=${collection}&limit=100`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`listRecords(${collection}) HTTP ${res.status}`);
  return (await res.json()).records ?? [];
}

const [trails, locations, activities] = await Promise.all([
  listRecords('at.mapped.trail'),
  listRecords('at.mapped.location'),
  listRecords('at.mapped.activity'),
]);

await mkdir(dirname(OUT_PATH), { recursive: true });
await writeFile(OUT_PATH, JSON.stringify({ trails, locations, activities, fetchedAt: new Date().toISOString() }));
console.log(`Wrote ${OUT_PATH} (${trails.length} trails, ${locations.length} locations, ${activities.length} activities)`);
