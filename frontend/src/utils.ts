export function decodePolyline(encoded: string) {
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
  } as const;
}

export function relativeTime(date: number) {
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const diffSeconds = (date - Date.now()) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return rtf.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return "just now";
}

export function formatDuration(minutes: number | null) {
  if (!minutes || minutes <= 0) return "—";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0) {
    return `${hours}h ${mins.toString().padStart(2, "0")}m`;
  }
  return `${mins}m`;
}

// ── Color from string ─────────────────────────────────────────────
export function getColorForString(str: string | null) {
  if (!str) return "#999999";
  const hash = str.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const hue = hash % 360;
  return `hsl(${hue}, 65%, 50%)`;
}

const PILL_CONFIG = {
  Hiking: { cls: "pill-green" },
  Running: { cls: "pill-green" },
  Cycling: { cls: "pill-brown" },
  Kayaking: { cls: "pill-teal" },
} as const;

export function getPillConfig(activityName: string) {
  return (
    PILL_CONFIG[activityName as keyof typeof PILL_CONFIG] ?? {
      cls: "pill-gray",
    }
  );
}

export function skeletonCards(n: number) {
  return Array.from(
    { length: n },
    () => /*html*/ `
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
  `,
  ).join("");
}
