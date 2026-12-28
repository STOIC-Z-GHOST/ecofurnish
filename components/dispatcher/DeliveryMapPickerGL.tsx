"use client";

import { useEffect, useRef, useState } from "react";

// One delivery pin picker for any map library in the Mapbox GL JS family. Mapbox GL JS and MapLibre GL JS
// share this part of their API, so the provider-specific bits (which library, which map styles, where
// the elevation tiles for the 3D view are, any logo its terms require) are passed in as a
// GLProvider. The two thin wrappers next to this file build those.

export interface GLPoint {
  lat: number;
  lng: number;
}
interface StyleLike {
  sources?: Record<string, { type?: string } & Record<string, unknown>>;
  [key: string]: unknown;
}
interface GLEvent {
  lngLat: GLPoint;
  error?: Error & { status?: number };
}
export interface GLMarker {
  setLngLat(lngLat: [number, number]): GLMarker;
  addTo(map: GLMap): GLMarker;
  on(type: string, listener: () => void): unknown;
  getLngLat(): GLPoint;
}
export interface GLMap {
  on(type: string, listener: (e: GLEvent) => void): unknown;
  addControl(control: unknown, position?: string): unknown;
  scrollZoom: { disable(): void };
  getCanvasContainer(): HTMLElement;
  unproject(point: [number, number]): GLPoint;
  remove(): void;
  setStyle(style: string, options?: { diff?: boolean; transformStyle?: (previous: unknown, next: StyleLike) => StyleLike }): unknown;
  getStyle(): { layers?: { type: string }[] } | undefined;
  getZoom(): number;
  setMaxZoom(maxZoom?: number | null): unknown;
  jumpTo(options: { zoom: number }): unknown;
  easeTo(options: Record<string, unknown>): unknown;
  getBounds(): { contains(lngLat: [number, number]): boolean };
  getSource(id: string): unknown;
  addSource(id: string, source: Record<string, unknown>): unknown;
  setTerrain(options: { source: string; exaggeration?: number } | null): unknown;
}
export interface GLLib {
  Map: new (options: Record<string, unknown>) => GLMap;
  Marker: new (options: Record<string, unknown>) => GLMarker;
  NavigationControl: new (options: Record<string, unknown>) => unknown;
}

export interface GLProvider {
  /** Shown in the on-screen problem note, e.g. "Mapbox answered 429". */
  label: string;
  loadLibrary: () => Promise<GLLib>;
  streetsStyle: string;
  /** Tried once, in place of streetsStyle, if that style cannot be loaded (for example an id the key cannot use). */
  streetsFallbackStyle?: string;
  /** Satellite photos with road names and place labels on top. */
  satelliteStyle: string;
  /**
   * The closest zoom the Satellite view allows. Satellite photos are only sharp down to a point;
   * past it the same pixels are just stretched, which looks like a blurry map. Streets is not
   * limited, so the dispatcher can zoom in there for the last few metres. Leave out for no limit.
   */
  satelliteMaxZoom?: number;
  /**
   * Different photos for the Satellite view. The satellite style's own photo layer is swapped for
   * these tiles; its labels and roads stay. If the style has no photo layer this does nothing.
   */
  satelliteImagery?: { tiles: string[]; tileSize: number; maxzoom: number; attribution: string };
  /**
   * Real elevation for the 3D view, which exists on satellite only. Leave it out and the
   * 3D button is not shown. Buildings stay flat photos: terrain is the ground, not the roofs.
   */
  terrain?: {
    /** TileJSON address of the provider's elevation tiles (RGB-encoded, Mapbox style). */
    url: string;
    tileSize: number;
    maxzoom: number;
    /** 1 is true to scale; a little more makes gentle slopes readable from the air. */
    exaggeration: number;
  };
  /** Anything the provider's terms require on the map, such as a logo link. */
  corner?: React.ReactNode;
}

const TERRAIN_SOURCE = "eco-terrain";

/**
 * Turns real terrain on or off for whatever style is showing. The elevation tiles are only
 * requested while it is on, so streets never pay for them. If the provider has none, or the
 * style cannot take terrain, this does nothing and never throws: the map just stays flat.
 */
function applyTerrain(map: GLMap, on: boolean, t: GLProvider["terrain"]) {
  try {
    if (on && t) {
      if (!map.getSource(TERRAIN_SOURCE)) {
        map.addSource(TERRAIN_SOURCE, { type: "raster-dem", url: t.url, tileSize: t.tileSize, maxzoom: t.maxzoom });
      }
      map.setTerrain({ source: TERRAIN_SOURCE, exaggeration: t.exaggeration });
    } else {
      map.setTerrain(null);
    }
  } catch {
    // A custom style that cannot take terrain stays flat.
  }
}

/** Builds the transformStyle that swaps a satellite style's photo tiles, keeping everything else. */
function swapImagery(img: NonNullable<GLProvider["satelliteImagery"]>) {
  return (_previous: unknown, next: StyleLike): StyleLike => {
    const sources = next.sources ?? {};
    const photoId = Object.keys(sources).find((id) => sources[id].type === "raster");
    if (!photoId) return next;
    return {
      ...next,
      sources: {
        ...sources,
        [photoId]: { type: "raster", tiles: img.tiles, tileSize: img.tileSize, maxzoom: img.maxzoom, attribution: img.attribution },
      },
    };
  };
}

// If the map hasn't come up this long after opening, hand over to the backup map.
const START_TIMEOUT_MS = 12_000;

/**
 * Click the map or drag the pin, and onChange gets the new position.
 *
 * The map is created once when the dialog opens and never again while it is
 * open, however many times the pin moves. (Mapbox bills a "map load" per
 * created map, MapTiler a "session"; either way, one per opening.)
 *
 * `provider` must be a stable object (memoised by the wrapper). A new one
 * would rebuild the map.
 */
export function DeliveryMapPickerGL({
  provider,
  lat,
  lng,
  onChange,
  onFail,
}: {
  provider: GLProvider;
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  onFail: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GLMap | null>(null);
  const markerRef = useRef<GLMarker | null>(null);
  const startAt = useRef({ lat, lng });
  // What the two toggles say. "tilt" is the 3D button.
  const [view, setView] = useState({ satellite: false, tilt: false });
  // Whether the street style on screen really contains 3D buildings. The 3D button on Streets only
  // exists if it does, so it never just tilts a flat map.
  const [hasBuildings3D, setHasBuildings3D] = useState(false);
  // True when the satellite view is already as close as it is allowed to go.
  const [atCap, setAtCap] = useState(false);
  const viewRef = useRef(view);
  const readyRef = useRef(false);
  // The first thing the provider complained about after the map opened, shown on
  // screen so a blank or dark map comes with a reason instead of a guess.
  const [problem, setProblem] = useState<string | null>(null);
  // Which street style is in use: the first choice, or the fallback if that one would not load.
  const streetsRef = useRef(provider.streetsStyle);
  // The zoom limit currently set on the map, so it is only touched when it changes.
  const capRef = useRef<number | null>(null);
  const styleRef = useRef(provider.streetsStyle);
  const onChangeRef = useRef(onChange);
  const onFailRef = useRef(onFail);
  useEffect(() => {
    onChangeRef.current = onChange;
    onFailRef.current = onFail;
  });

  useEffect(() => {
    let cancelled = false;
    let loaded = false;
    let styleLoaded = false;
    let gaveUp = false;
    let triedFallback = false;
    let timer: number | undefined;
    let map: GLMap | undefined;
    let removeWheel: (() => void) | undefined;

    const giveUp = () => {
      if (cancelled || loaded || gaveUp) return;
      gaveUp = true;
      onFailRef.current();
    };

    (async () => {
      try {
        const lib = await provider.loadLibrary();
        if (cancelled || !box.current) return;

        map = new lib.Map({
          container: box.current,
          style: provider.streetsStyle,
          center: [startAt.current.lng, startAt.current.lat],
          zoom: 14,
        });
        mapRef.current = map;
        // The plain wheel scrolls the dialog, it doesn't zoom, so scrolling past the map never
        // zooms it by accident. Zooming with two fingers on a trackpad (the browser sends that as
        // a wheel event with Ctrl held) or with Ctrl + wheel does zoom, around the cursor. A
        // touchscreen pinch is handled by the map itself.
        map.scrollZoom.disable();
        const wheelBox = map.getCanvasContainer();
        const glMap = map;
        const onWheel = (ev: WheelEvent) => {
          if (!ev.ctrlKey) return;
          ev.preventDefault(); // also stops the browser zooming the whole page
          const rect = wheelBox.getBoundingClientRect();
          const around = glMap.unproject([ev.clientX - rect.left, ev.clientY - rect.top]);
          const dy = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY; // Firefox counts lines, not pixels
          const step = Math.max(-1, Math.min(1, -dy * 0.01));
          glMap.easeTo({ zoom: glMap.getZoom() + step, around, duration: 0 });
        };
        wheelBox.addEventListener("wheel", onWheel, { passive: false });
        removeWheel = () => wheelBox.removeEventListener("wheel", onWheel);
        map.addControl(new lib.NavigationControl({ showCompass: false }), "top-left");

        const pin = document.createElement("div");
        pin.style.cssText =
          "width:20px;height:20px;border-radius:9999px;background:var(--primary,#33472e);border:3px solid white;box-shadow:0 1px 6px rgba(0,0,0,0.5);cursor:grab";
        const marker = new lib.Marker({ element: pin, draggable: true })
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
        // setStyle (the satellite switch) wipes extra sources, so put the terrain back if 3D is on.
        map.on("style.load", () => {
          styleLoaded = true;
          const v = viewRef.current;
          if (!mapRef.current) return;
          applyTerrain(mapRef.current, v.satellite && v.tilt, provider.terrain);
          setHasBuildings3D(!!mapRef.current.getStyle()?.layers?.some((l) => l.type === "fill-extrusion"));
        });
        map.on("zoomend", () => {
          const cap = viewRef.current.satellite ? provider.satelliteMaxZoom : undefined;
          setAtCap(!!cap && !!mapRef.current && mapRef.current.getZoom() >= cap - 0.01);
        });
        // An error before the style has even loaded means the style or key was refused or
        // unreachable: nothing to draw, so hand over to the backup map. After that, a
        // problem with some tiles (a quota, a rate limit, one bad tile) is shown as a note
        // and the map stays, because abandoning a working map over one tile would be worse.
        map.on("error", (e) => {
          if (!styleLoaded) {
            // The first street style would not load. Try the fallback once before giving up the map.
            const fallback = provider.streetsFallbackStyle;
            if (fallback && !triedFallback && map && styleRef.current === provider.streetsStyle) {
              triedFallback = true;
              streetsRef.current = fallback;
              styleRef.current = fallback;
              map.setStyle(fallback, { diff: false });
              return;
            }
            return giveUp();
          }
          const err = e.error;
          const status = err?.status;
          // A missing tile (404) at the edge of the coverage is normal. Anything else is worth saying.
          if (status === 404 || err?.name === "AbortError") return;
          setProblem((old) => old ?? (status ? `${provider.label} answered ${status}` : err?.message || "a request failed"));
        });
        timer = window.setTimeout(giveUp, START_TIMEOUT_MS);
      } catch {
        // No WebGL, a blocked script, a bad key: use the backup map.
        giveUp();
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      removeWheel?.();
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
      readyRef.current = false;
    };
  }, [provider]);

  useEffect(() => {
    markerRef.current?.setLngLat([lng, lat]);
    // A click or a drag always lands inside the view. A pin that lands outside it was moved from
    // elsewhere (the dispatcher jumping to the buyer's device spot), so bring the map along.
    const map = mapRef.current;
    if (map && readyRef.current && !map.getBounds().contains([lng, lat])) {
      map.easeTo({ center: [lng, lat], duration: 500 });
    }
  }, [lat, lng]);

  // The toggles. Satellite swaps the style. 3D tilts the camera: over the street style's own 3D
  // buildings on Streets, or over real terrain on Satellite (when the provider has terrain).
  useEffect(() => {
    viewRef.current = view;
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const threeD = view.tilt && (view.satellite ? !!provider.terrain : hasBuildings3D);
    const wanted = view.satellite ? provider.satelliteStyle : streetsRef.current;
    // The closest-zoom limit belongs to the satellite view only. Setting it moves the map back out
    // if it is closer than that, and clearing it lets Streets zoom all the way in again.
    const cap = view.satellite ? (provider.satelliteMaxZoom ?? null) : null;
    if (cap !== capRef.current) {
      capRef.current = cap;
      map.setMaxZoom(cap);
      // The zoom buttons only refresh on a zoom event. Lifting the limit does not fire one, so the +
      // button would stay greyed out on Streets until the next scroll. A change this small cannot be seen.
      if (cap === null) map.jumpTo({ zoom: map.getZoom() + 0.0001 });
    }
    if (wanted !== styleRef.current) {
      styleRef.current = wanted;
      // Terrain off first. Swapping the whole style while terrain is still on makes MapLibre's
      // renderer throw and leaves the new map broken (seen in testing).
      applyTerrain(map, false, provider.terrain);
      // diff: false forces a full reload. By default the old style is patched into the new one
      // and style.load never fires, which would leave the map tilted but without its terrain.
      map.setStyle(wanted, {
        diff: false,
        ...(view.satellite && provider.satelliteImagery ? { transformStyle: swapImagery(provider.satelliteImagery) } : {}),
      }); // style.load then re-applies the terrain
    } else {
      applyTerrain(map, view.satellite && threeD, provider.terrain);
    }
    // Re-centre on the pin so a tilt or a style swap never leaves it off to the side.
    const at = markerRef.current?.getLngLat();
    map.easeTo({
      ...(at ? { center: at } : {}),
      // Street buildings only rise from about zoom 15, so come in at least that close when tilting.
      ...(threeD && !view.satellite ? { zoom: Math.max(map.getZoom(), 16) } : {}),
      pitch: threeD ? 60 : 0,
      bearing: threeD ? -17 : 0,
      duration: 600,
    });
    setAtCap(
      view.satellite && !!provider.satelliteMaxZoom && map.getZoom() >= provider.satelliteMaxZoom - 0.01
    );
  }, [view, provider, hasBuildings3D]);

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
        {/* 3D shows only where there is something real to show: the street style's own 3D buildings,
            or terrain under satellite photos. */}
        {(view.satellite ? !!provider.terrain : hasBuildings3D) && (
          <button
            type="button"
            aria-pressed={view.tilt}
            title={
              view.satellite
                ? "Tilt the map over real terrain. Hills show; buildings stay flat."
                : "Tilt the map to see the buildings in 3D."
            }
            onClick={() => setView((v) => ({ ...v, tilt: !v.tilt }))}
            className={`${btn} rounded-md border border-black/10 shadow-sm ${view.tilt ? on : off}`}
          >
            3D
          </button>
        )}
        {/* Streets and Satellite are two views of the same map, so they are one switch. */}
        <div role="group" aria-label="Map view" className="flex overflow-hidden rounded-md border border-black/10 shadow-sm">
          <button
            type="button"
            aria-pressed={!view.satellite}
            onClick={() => setView({ satellite: false, tilt: false })}
            className={`${btn} ${view.satellite ? off : on}`}
          >
            Streets
          </button>
          <button
            type="button"
            aria-pressed={view.satellite}
            onClick={() => setView({ satellite: true, tilt: false })}
            className={`${btn} ${view.satellite ? on : off}`}
          >
            Satellite
          </button>
        </div>
      </div>
      {atCap && !problem && (
        <p className="pointer-events-none absolute inset-x-2 bottom-8 z-10 mx-auto w-fit max-w-full rounded-md bg-black/60 px-2 py-1 text-center text-xs text-white">
          Closest sharp satellite view. Switch to Streets to zoom in further.
        </p>
      )}
      {provider.corner}
    </div>
  );
}
