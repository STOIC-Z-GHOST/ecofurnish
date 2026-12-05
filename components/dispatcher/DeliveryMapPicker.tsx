"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { DeliveryMapPickerMapbox } from "@/components/dispatcher/DeliveryMapPickerMapbox";

// The backup map is only downloaded if it is needed.
const DeliveryMapPickerLeaflet = dynamic(
  () => import("@/components/dispatcher/DeliveryMapPickerLeaflet").then((m) => m.DeliveryMapPickerLeaflet),
  { ssr: false }
);

// A public Mapbox token starts with "pk.". A secret one ("sk.") must never be
// sent to a browser, so it is refused here instead of being used.
function publicToken(): string | null {
  const t = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim();
  if (!t) return null;
  if (!t.startsWith("pk.")) {
    console.error("NEXT_PUBLIC_MAPBOX_TOKEN must be a public token (starts with pk.). Using the backup map.");
    return null;
  }
  return t;
}

/**
 * The dispatcher's delivery pin picker. Uses Mapbox when NEXT_PUBLIC_MAPBOX_TOKEN
 * is set, and the OpenStreetMap map when it isn't, or if Mapbox can't start
 * (token refused, no WebGL, blocked, offline). Either way the pin, the click
 * and the coordinates work the same.
 */
export function DeliveryMapPicker(props: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const token = publicToken();
  const [mapboxFailed, setMapboxFailed] = useState(false);

  if (!token) return <DeliveryMapPickerLeaflet {...props} />;
  if (mapboxFailed) {
    return (
      <div className="space-y-2">
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          The Mapbox map couldn&apos;t start, so this is the backup map.
        </p>
        <DeliveryMapPickerLeaflet {...props} />
      </div>
    );
  }
  return <DeliveryMapPickerMapbox token={token} {...props} onFail={() => setMapboxFailed(true)} />;
}
