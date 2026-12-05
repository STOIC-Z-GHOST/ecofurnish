"use client";

import { useEffect, useRef } from "react";
import "mapbox-gl/dist/mapbox-gl.css";
import type { Map as MapboxMap, Marker as MapboxMarker } from "mapbox-gl";

// The map style. streets shows road names, which is what a dispatcher needs
// to place a pin. Set NEXT_PUBLIC_MAPBOX_STYLE to use one of your own from
// Mapbox Studio (for example mapbox://styles/yourname/abc123).
const STYLE = process.env.NEXT_PUBLIC_MAPBOX_STYLE?.trim() || "mapbox://styles/mapbox/streets-v12";

// If the map hasn't come up this long after opening, hand over to the backup map.
const START_TIMEOUT_MS = 12_000;

/**
 * Mapbox GL JS version of the delivery pin picker. Same job as the Leaflet
 * one: click the map or drag the pin, and onChange gets the new position.
 *
 * Mapbox bills a "map load" each time a Map is created. This one is created
 * once when the dialog opens and never again while it is open, however many
 * times the pin moves.
 */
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
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const markerRef = useRef<MapboxMarker | null>(null);
  const startAt = useRef({ lat, lng });
  const onChangeRef = useRef(onChange);
  const onFailRef = useRef(onFail);
  useEffect(() => {
    onChangeRef.current = onChange;
    onFailRef.current = onFail;
  });

  useEffect(() => {
    let cancelled = false;
    let loaded = false;
    let gaveUp = false;
    let timer: number | undefined;
    let map: MapboxMap | undefined;

    const giveUp = () => {
      if (cancelled || loaded || gaveUp) return;
      gaveUp = true;
      onFailRef.current();
    };

    (async () => {
      try {
        const mapboxgl = (await import("mapbox-gl")).default;
        if (cancelled || !box.current) return;
        mapboxgl.accessToken = token;

        map = new mapboxgl.Map({
          container: box.current,
          style: STYLE,
          center: [startAt.current.lng, startAt.current.lat],
          zoom: 14,
        });
        mapRef.current = map;
        // Same as the backup map: the wheel scrolls the dialog, it doesn't zoom.
        map.scrollZoom.disable();
        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-left");

        const pin = document.createElement("div");
        pin.style.cssText =
          "width:20px;height:20px;border-radius:9999px;background:var(--primary,#33472e);border:3px solid white;box-shadow:0 1px 6px rgba(0,0,0,0.5);cursor:grab";
        const marker = new mapboxgl.Marker({ element: pin, draggable: true })
          .setLngLat([startAt.current.lng, startAt.current.lat])
          .addTo(map);
        markerRef.current = marker;
        marker.on("dragend", () => {
          const p = marker.getLngLat();
          onChangeRef.current(p.lat, p.lng);
        });

        map.on("click", (e) => onChangeRef.current(e.lngLat.lat, e.lngLat.lng));
        map.on("load", () => {
          loaded = true;
          window.clearTimeout(timer);
        });
        // Before the first load, any error means the style or token was refused
        // or unreachable. After it, a missing tile is not worth abandoning the map for.
        map.on("error", giveUp);
        timer = window.setTimeout(giveUp, START_TIMEOUT_MS);
      } catch {
        // No WebGL, a blocked script, a bad token: use the backup map.
        giveUp();
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Created once per opening. Moving the pin must not create another map (each one is a billed map load).
  }, [token]);

  useEffect(() => {
    markerRef.current?.setLngLat([lng, lat]);
  }, [lat, lng]);

  return (
    <div className="h-64 w-full overflow-hidden rounded-lg border border-border/60">
      <div
        ref={box}
        className="h-full w-full"
        role="application"
        aria-label="Delivery location map. Click the map or drag the pin to set the delivery point."
      />
    </div>
  );
}
