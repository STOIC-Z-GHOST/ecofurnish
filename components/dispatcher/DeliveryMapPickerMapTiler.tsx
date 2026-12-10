"use client";

import { useMemo } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { DeliveryMapPickerGL, type GLLib, type GLProvider } from "@/components/dispatcher/DeliveryMapPickerGL";

// MapTiler map ids. Streets is the default road map; "hybrid" is satellite photos
// with road names and place labels on top. Set NEXT_PUBLIC_MAPTILER_STYLE to use a
// different street map id (for example "basic-v2"), or one of your own from MapTiler Cloud.
const STREETS_ID = process.env.NEXT_PUBLIC_MAPTILER_STYLE?.trim() || "streets-v2";
const SATELLITE_ID = "hybrid";

const styleUrl = (id: string, key: string) => `https://api.maptiler.com/maps/${id}/style.json?key=${encodeURIComponent(key)}`;

/**
 * MapLibre GL JS (free, open source, no token or licence of its own) drawing
 * MapTiler's maps. The key is public by design: restrict it to your site's
 * addresses in the MapTiler dashboard.
 *
 * MapTiler's terms ask for their logo to be shown on the map on the free plan,
 * so it is here.
 */
export function DeliveryMapPickerMapTiler({
  mapKey,
  lat,
  lng,
  onChange,
  onFail,
}: {
  mapKey: string;
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  onFail: () => void;
}) {
  const provider = useMemo<GLProvider>(
    () => ({
      label: "MapTiler",
      loadLibrary: async () => (await import("maplibre-gl")).default as unknown as GLLib,
      streetsStyle: styleUrl(STREETS_ID, mapKey),
      satelliteStyle: styleUrl(SATELLITE_ID, mapKey),
      // MapTiler's vector maps use the OpenMapTiles layout: a "building" layer with render_height.
      buildings: {
        source: "openmaptiles",
        sourceLayer: "building",
        minzoom: 14,
        height: ["coalesce", ["get", "render_height"], 0],
        base: ["coalesce", ["get", "render_min_height"], 0],
      },
      corner: (
        <a
          href="https://www.maptiler.com/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="MapTiler"
          className="absolute bottom-2 left-2 z-10"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler logo" width={88} height={20} />
        </a>
      ),
    }),
    [mapKey]
  );
  return <DeliveryMapPickerGL provider={provider} lat={lat} lng={lng} onChange={onChange} onFail={onFail} />;
}
