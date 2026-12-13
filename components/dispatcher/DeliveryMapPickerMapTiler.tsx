"use client";

import { useMemo } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { DeliveryMapPickerGL, type GLLib, type GLProvider } from "@/components/dispatcher/DeliveryMapPickerGL";

// MapTiler map ids. Streets is the default road map (streets-v4, the newer, more detailed one with
// 3D buildings); "hybrid" is satellite photos with road names and place labels on top. Set
// NEXT_PUBLIC_MAPTILER_STYLE to use a different street map id (for example "basic-v2"), or one of
// your own from MapTiler Cloud. If the street map cannot be loaded (an id the key may not use), the
// older streets-v2 is tried before the map gives up.
const STREETS_ID = process.env.NEXT_PUBLIC_MAPTILER_STYLE?.trim() || "streets-v4";
const STREETS_FALLBACK_ID = "streets-v2";
const SATELLITE_ID = "hybrid";

// How close the Satellite view may zoom. At zoom 17 a pixel is about 0.6 m on the ground in Addis
// Ababa (78,271 m x cos 9 degrees / 2^zoom), at 16 about 1.2 m, at 18 about 0.3 m. Past the point
// where the photos run out of detail they only look blurry, so the view stops here; Streets can
// still zoom in. Set NEXT_PUBLIC_SATELLITE_MAX_ZOOM (10 to 22) to change it.
const requestedCap = Number(process.env.NEXT_PUBLIC_SATELLITE_MAX_ZOOM);
const SATELLITE_MAX_ZOOM = Number.isFinite(requestedCap) && requestedCap >= 10 && requestedCap <= 22 ? requestedCap : 17;

// Optional: Esri's World Imagery photos instead of MapTiler's for the Satellite view. Needs a free
// ArcGIS API key (NEXT_PUBLIC_ARCGIS_API_KEY, restricted to your site in the ArcGIS dashboard).
// Esri's key-free tile address is only licensed for use inside ArcGIS products, so this uses the
// keyed one. Without the key the Satellite view uses MapTiler's photos as before.
const ARCGIS_KEY = process.env.NEXT_PUBLIC_ARCGIS_API_KEY?.trim();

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
      streetsFallbackStyle: STREETS_ID !== STREETS_FALLBACK_ID ? styleUrl(STREETS_FALLBACK_ID, mapKey) : undefined,
      satelliteStyle: styleUrl(SATELLITE_ID, mapKey),
      satelliteMaxZoom: SATELLITE_MAX_ZOOM,
      satelliteImagery: ARCGIS_KEY
        ? {
            tiles: [
              `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(ARCGIS_KEY)}`,
            ],
            tileSize: 256,
            maxzoom: 19,
            attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
          }
        : undefined,
      // 3D is real terrain on satellite and it is OFF unless NEXT_PUBLIC_MAP_3D=terrain is set at
      // build time. It was never seen drawing on a real graphics card, and in a software renderer
      // plain MapLibre drew a blank map at Addis Ababa's height (about 2,300 m), so it is opt-in
      // until someone has looked at it on a real device. MapTiler's terrain-rgb-v2 tiles come
      // with the same key and are only requested when the 3D button is pressed on satellite.
      terrain:
        process.env.NEXT_PUBLIC_MAP_3D === "terrain"
          ? {
              url: `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${encodeURIComponent(mapKey)}`,
              tileSize: 512,
              maxzoom: 14,
              exaggeration: 1.5,
            }
          : undefined,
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
