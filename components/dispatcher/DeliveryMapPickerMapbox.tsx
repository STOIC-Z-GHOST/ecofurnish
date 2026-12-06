"use client";

import { useEffect, useRef, useState } from "react";
import "mapbox-gl/dist/mapbox-gl.css";
import type { Map as MapboxMap, Marker as MapboxMarker } from "mapbox-gl";

// The map style. streets shows road names, which is what a dispatcher needs
// to place a pin. Set NEXT_PUBLIC_MAPBOX_STYLE to use one of your own from
// Mapbox Studio (for example mapbox://styles/yourname/abc123).
const STYLE = process.env.NEXT_PUBLIC_MAPBOX_STYLE?.trim() || "mapbox://styles/mapbox/streets-v12";
// Satellite photos with road names and place labels on top.
const SATELLITE_STYLE = "mapbox://styles/mapbox/satellite-streets-v12";

const BUILDINGS_LAYER = "eco-3d-buildings";

/**
 * Turns the extruded buildings on or off for whatever style is showing. A
 * style without building shapes (satellite, or a custom one) just stays flat,
 * so this never throws. There is deliberately no terrain: hills need an extra
 * elevation download, satellite photos have to be draped over them, and for
 * placing a delivery pin they add risk and nothing useful.
 */
function apply3D(map: MapboxMap, on: boolean) {
  try {
    if (on) {
      if (map.getSource("composite") && !map.getLayer(BUILDINGS_LAYER)) {
        // Put the buildings under the labels so street names stay readable.
        const labelLayer = map.getStyle()?.layers?.find((l) => l.type === "symbol" && l.layout?.["text-field"]);
        map.addLayer(
          {
            id: BUILDINGS_LAYER,
            source: "composite",
            "source-layer": "building",
            filter: ["==", "extrude", "true"],
            type: "fill-extrusion",
            minzoom: 15,
            paint: {
              "fill-extrusion-color": "#b9b4a8",
              "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.05, ["get", "height"]],
              "fill-extrusion-base": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.05, ["get", "min_height"]],
              "fill-extrusion-opacity": 0.7,
            },
          },
          labelLayer?.id
        );
      }
    } else if (map.getLayer(BUILDINGS_LAYER)) {
      map.removeLayer(BUILDINGS_LAYER);
    }
  } catch {
    // A custom style without the usual sources stays flat.
  }
}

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
  // What the two toggles say, and what is actually on the map right now.
  const [view, setView] = useState({ satellite: false, tilt: false });
  const viewRef = useRef(view);
  const readyRef = useRef(false);
  // The first thing Mapbox complained about after the map opened, shown on screen
  // so a blank or dark map comes with a reason instead of a guess.
  const [problem, setProblem] = useState<string | null>(null);
  const styleRef = useRef(STYLE);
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
        const marker = new mapboxgl.Marker({ element: pin, draggable: true, occludedOpacity: 1 })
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
          readyRef.current = true;
          window.clearTimeout(timer);
        });
        // setStyle (the satellite switch) wipes extra layers, so put the 3D look back.
        map.on("style.load", () => {
          if (mapRef.current) apply3D(mapRef.current, viewRef.current.tilt);
        });
        // Before the first load, any error means the style or token was refused
        // or unreachable. After it, a missing tile is not worth abandoning the map for.
        map.on("error", (e) => {
          if (!loaded) return giveUp();
          const err = e.error as (Error & { status?: number }) | undefined;
          const status = err?.status;
          // A missing tile (404) at the edge of the coverage is normal. Anything else is worth saying.
          if (status === 404 || err?.name === "AbortError") return;
          setProblem((old) => old ?? (status ? `Mapbox answered ${status}` : err?.message || "a request failed"));
        });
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
      readyRef.current = false;
    };
    // Created once per opening. Moving the pin must not create another map (each one is a billed map load).
  }, [token]);

  useEffect(() => {
    markerRef.current?.setLngLat([lng, lat]);
  }, [lat, lng]);

  // The toggles. Satellite swaps the style; 3D tilts the camera and adds hills and buildings.
  useEffect(() => {
    viewRef.current = view;
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const wanted = view.satellite ? SATELLITE_STYLE : STYLE;
    if (wanted !== styleRef.current) {
      styleRef.current = wanted;
      // diff: false forces a full reload. By default Mapbox patches the old style into the new one
      // and then never fires style.load, which would leave the map tilted but without hills or buildings.
      map.setStyle(wanted, { diff: false } as Parameters<MapboxMap["setStyle"]>[1]); // style.load then re-applies the 3D look
    } else {
      apply3D(map, view.tilt);
    }
    // Re-centre on the pin so a tilt or a style swap never leaves it off to the side.
    const at = markerRef.current?.getLngLat();
    map.easeTo({
      ...(at ? { center: at } : {}),
      pitch: view.tilt ? 60 : 0,
      bearing: view.tilt ? -17 : 0,
      duration: 600,
    });
  }, [view]);

  const on = "bg-[#1b2a22] text-white";
  const off = "bg-white text-[#1b2a22] hover:bg-neutral-100";
  const btn =
    "px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";
  return (
    <div className="relative h-64 w-full overflow-hidden rounded-lg border border-border/60">
      <div
        ref={box}
        className="h-full w-full"
        role="application"
        aria-label="Delivery location map. Click the map or drag the pin to set the delivery point."
      />
      {problem && (
        <p
          role="status"
          className="absolute inset-x-2 bottom-8 z-10 rounded-md border border-amber-500/50 bg-amber-50 px-2 py-1 text-xs text-[#1b2a22] shadow-sm"
        >
          The map had a problem ({problem}). If the satellite photos or the streets look missing, this is why.{" "}
          <button type="button" className="font-medium underline underline-offset-2" onClick={() => setProblem(null)}>
            Dismiss
          </button>
        </p>
      )}
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1.5">
        <button
          type="button"
          aria-pressed={view.tilt}
          onClick={() => setView((v) => ({ ...v, tilt: !v.tilt }))}
          className={`${btn} rounded-md border border-black/10 shadow-sm ${view.tilt ? on : off}`}
        >
          3D
        </button>
        {/* Streets and Satellite are two views of the same map, so they are one switch. */}
        <div role="group" aria-label="Map view" className="flex overflow-hidden rounded-md border border-black/10 shadow-sm">
          <button
            type="button"
            aria-pressed={!view.satellite}
            onClick={() => setView((v) => ({ ...v, satellite: false }))}
            className={`${btn} ${view.satellite ? off : on}`}
          >
            Streets
          </button>
          <button
            type="button"
            aria-pressed={view.satellite}
            onClick={() => setView((v) => ({ ...v, satellite: true }))}
            className={`${btn} ${view.satellite ? on : off}`}
          >
            Satellite
          </button>
        </div>
      </div>
    </div>
  );
}
