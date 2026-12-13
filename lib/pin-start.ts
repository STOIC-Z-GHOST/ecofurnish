// Picks where the delivery pin starts when a dispatcher opens an order. Kept free of any server
// code so the assignment dialog can use it in the browser.

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PinCandidates {
  /** The buyer's own device location, captured at checkout if they allowed it. */
  gps: LatLng | null;
  /** Where the address they typed was found on the map, with what was matched. */
  address: (LatLng & { label?: string }) | null;
}

export type PinSource = "gps" | "geocoded" | "fallback";

export interface PinStart {
  pin: LatLng;
  source: PinSource;
  /** How far apart the two spots are, when there are two. */
  apartKm: number | null;
}

// Two spots closer than this agree: the device fix is the sharper one. Farther apart, the buyer was
// somewhere other than the delivery address when ordering (work, a trip, a gift), so the address wins.
export const FAR_APART_KM = 1.5;

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function choosePinStart(c: PinCandidates, fallback: LatLng): PinStart {
  if (c.gps && c.address) {
    const apartKm = distanceKm(c.gps, c.address);
    return apartKm <= FAR_APART_KM
      ? { pin: { lat: c.gps.lat, lng: c.gps.lng }, source: "gps", apartKm }
      : { pin: { lat: c.address.lat, lng: c.address.lng }, source: "geocoded", apartKm };
  }
  if (c.gps) return { pin: { lat: c.gps.lat, lng: c.gps.lng }, source: "gps", apartKm: null };
  if (c.address) return { pin: { lat: c.address.lat, lng: c.address.lng }, source: "geocoded", apartKm: null };
  return { pin: fallback, source: "fallback", apartKm: null };
}
