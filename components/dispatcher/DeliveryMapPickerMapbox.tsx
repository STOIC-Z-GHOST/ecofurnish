"use client";

import { useMemo } from "react";
import "mapbox-gl/dist/mapbox-gl.css";
import { DeliveryMapPickerGL, type GLLib, type GLProvider } from "@/components/dispatcher/DeliveryMapPickerGL";

// The map style. streets shows road names, which is what a dispatcher needs
// to place a pin. Set NEXT_PUBLIC_MAPBOX_STYLE to use one of your own from
// Mapbox Studio (for example mapbox://styles/yourname/abc123).
const STYLE = process.env.NEXT_PUBLIC_MAPBOX_STYLE?.trim() || "mapbox://styles/mapbox/streets-v12";
// Satellite photos with road names and place labels on top.
const SATELLITE_STYLE = "mapbox://styles/mapbox/satellite-streets-v12";

/** Mapbox GL JS. Needs a PUBLIC token (pk.), restricted to your site in the Mapbox dashboard. */
export function DeliveryMapPickerMapbox({
  token,
  lat,
  lng,
  onChange,
  onFail,
}: {
  token: string;
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  onFail: () => void;
}) {
  const provider = useMemo<GLProvider>(
    () => ({
      label: "Mapbox",
      loadLibrary: async () => {
        const mapboxgl = (await import("mapbox-gl")).default;
        mapboxgl.accessToken = token;
        return mapboxgl as unknown as GLLib;
      },
      streetsStyle: STYLE,
      satelliteStyle: SATELLITE_STYLE,
      buildings: {
        source: "composite",
        sourceLayer: "building",
        filter: ["==", "extrude", "true"],
        minzoom: 15,
        height: ["interpolate", ["linear"], ["zoom"], 15, 0, 15.05, ["get", "height"]],
        base: ["interpolate", ["linear"], ["zoom"], 15, 0, 15.05, ["get", "min_height"]],
      },
    }),
    [token]
  );
  return <DeliveryMapPickerGL provider={provider} lat={lat} lng={lng} onChange={onChange} onFail={onFail} />;
}
