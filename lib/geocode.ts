/**
 * Free, keyless geocoding via OpenStreetMap's Nominatim. It gives the
 * dispatcher a starting pin when assigning a delivery, which they then
 * drag to correct. Ethiopian shipping addresses are often informal
 * enough that auto-geocoding alone isn't reliable, so this is
 * deliberately a starting point rather than the final delivery
 * coordinate (see deliveryAssignments.deliveryLat/Lng in db/schema.ts).
 * Nominatim's usage policy requires a descriptive User-Agent and caps
 * requests around 1/second, so the follow-up searches below wait a
 * little between each other.
 */

export interface GeocodeHit {
  lat: number;
  lng: number;
  /** The first few parts of the place Nominatim matched, so the dispatcher can see what it found. */
  label: string;
}

// Nominatim's usage policy asks apps to identify themselves; we give the site's address.
const USER_AGENT = `EcoFurnish/1.0 (${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"})`;

// Roughly the built-up area of Addis Ababa (west, north, east, south), used to look for
// informal place names such as "Mexico" or "Bole" only inside the city.
const ADDIS_VIEWBOX = "38.62,9.12,38.92,8.84";

// Ethiopia, a little generously. Anything outside is a wrong match, not a close one.
function insideEthiopia(lat: number, lng: number) {
  return lat > 3 && lat < 15.5 && lng > 32.5 && lng < 48.5;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Buyers often type the city into the address too ("Addis Ababa, Mexico"), and the order
 * then adds the city a second time. A search for "Addis Ababa, Mexico, Addis Ababa,
 * Ethiopia" finds nothing, so the repeats are dropped before searching.
 */
export function cleanAddress(address: string, city: string): string {
  const drop = new Set([city.trim().toLowerCase(), "ethiopia"]);
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const raw of address.split(",")) {
    const part = raw.trim();
    const key = part.toLowerCase();
    if (!part || drop.has(key) || seen.has(key)) continue;
    seen.add(key);
    parts.push(part);
  }
  return parts.join(", ");
}

async function search(params: Record<string, string>): Promise<GeocodeHit | null> {
  const qs = new URLSearchParams({ format: "json", limit: "1", ...params });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${qs.toString()}`, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!res.ok) return null;

  const results = await res.json();
  if (!Array.isArray(results) || results.length === 0) return null;

  const { lat, lon, display_name } = results[0];
  const parsedLat = parseFloat(lat);
  const parsedLng = parseFloat(lon);
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) return null;
  if (!insideEthiopia(parsedLat, parsedLng)) return null;

  const label = typeof display_name === "string" ? display_name.split(",").slice(0, 3).join(",").trim() : "";
  return { lat: parsedLat, lng: parsedLng, label };
}

export async function geocodeAddress(address: string, city: string): Promise<GeocodeHit | null> {
  const cleaned = cleanAddress(address, city);
  if (!cleaned) return null;

  try {
    // 1. The whole address with the city and country, as before.
    const first = await search({ q: `${cleaned}, ${city}, Ethiopia` });
    if (first) return first;

    // 2. In Addis Ababa, informal names ("Mexico") are found by searching just that name, but only
    //    inside the city's box. Searching the name across Ethiopia would find the wrong place.
    if (/addis/i.test(city)) {
      await sleep(1100);
      const local = await search({ q: cleaned, viewbox: ADDIS_VIEWBOX, bounded: "1", countrycodes: "et" });
      if (local) return local;
    }
    return null;
  } catch (err) {
    console.error("Geocoding failed:", err);
    return null;
  }
}
