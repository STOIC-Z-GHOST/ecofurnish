"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DeliveryMapPickerMapbox } from "@/components/dispatcher/DeliveryMapPickerMapbox";
import { DeliveryMapPickerMapTiler } from "@/components/dispatcher/DeliveryMapPickerMapTiler";

// The backup map is only downloaded if it is needed.
const DeliveryMapPickerLeaflet = dynamic(
  () => import("@/components/dispatcher/DeliveryMapPickerLeaflet").then((m) => m.DeliveryMapPickerLeaflet),
  { ssr: false }
);

type Choice = { kind: "maptiler"; key: string } | { kind: "mapbox"; token: string } | null;

/**
 * Which map to try. NEXT_PUBLIC_MAP_PROVIDER can force one ("maptiler",
 * "mapbox" or "osm"). Without it: MapTiler if NEXT_PUBLIC_MAPTILER_KEY is set,
 * else Mapbox if NEXT_PUBLIC_MAPBOX_TOKEN is set, else the OpenStreetMap map.
 */
function choose(): Choice {
  const key = process.env.NEXT_PUBLIC_MAPTILER_KEY?.trim();
  let token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim();
  // A public Mapbox token starts with "pk.". A secret one ("sk.") must never be
  // sent to a browser, so it is refused here instead of being used.
  if (token && !token.startsWith("pk.")) {
    console.error("NEXT_PUBLIC_MAPBOX_TOKEN must be a public token (starts with pk.). Ignoring it.");
    token = undefined;
  }
  const forced = process.env.NEXT_PUBLIC_MAP_PROVIDER?.trim().toLowerCase();
  if (forced === "osm") return null;
  if (forced === "mapbox") return token ? { kind: "mapbox", token } : null;
  if (forced === "maptiler") return key ? { kind: "maptiler", key } : null;
  if (key) return { kind: "maptiler", key };
  if (token) return { kind: "mapbox", token };
  return null;
}

/**
 * The dispatcher's delivery pin picker. Uses MapTiler or Mapbox when one is
 * set up, and the OpenStreetMap map when neither is, or if the chosen one
 * can't start (key refused, no WebGL, blocked, offline). Either way the pin,
 * the click and the coordinates work the same.
 */
export function DeliveryMapPicker(props: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const choice = choose();
  const [failed, setFailed] = useState(false);

  if (!choice) return <DeliveryMapPickerLeaflet {...props} />;
  if (failed) {
    return (
      <div className="space-y-2">
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          The main map couldn&apos;t start, so this is the backup map.
        </p>
        <DeliveryMapPickerLeaflet {...props} />
      </div>
    );
  }
  const onFail = () => setFailed(true);
  return choice.kind === "maptiler" ? (
    <DeliveryMapPickerMapTiler mapKey={choice.key} {...props} onFail={onFail} />
  ) : (
    <DeliveryMapPickerMapbox token={choice.token} {...props} onFail={onFail} />
  );
}
