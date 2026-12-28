"use client";

import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// A plain divIcon avoids Leaflet's default marker image-path resolution
// headache entirely under a bundler (a well-known gotcha with Leaflet +
// webpack/turbopack) — no image assets to import or fix up.
const pinIcon = L.divIcon({
  className: "",
  html: `<div style="width:20px;height:20px;border-radius:9999px;background:var(--primary,#33472e);border:3px solid white;box-shadow:0 1px 6px rgba(0,0,0,0.5)"></div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function ClickToMove({ onMove }: { onMove: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMove(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// This map opens inside a dialog that is still animating in. Leaflet measures
// its box once, so tell it to measure again when the dialog has settled.
function MeasureAgain() {
  const map = useMap();
  useEffect(() => {
    const timers = [150, 500].map((ms) => window.setTimeout(() => map.invalidateSize(), ms));
    return () => timers.forEach(window.clearTimeout);
  }, [map]);
  return null;
}

// A pin moved from elsewhere (the dispatcher jumping to the buyer's device spot) can land far outside
// the view. Clicks and drags always land inside it, so only bring the map along when it is not.
function FollowPin({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map.getBounds().contains([lat, lng])) map.panTo([lat, lng]);
  }, [map, lat, lng]);
  return null;
}

// The plain wheel scrolls the dialog and does not zoom. Two fingers on a trackpad (sent by the
// browser as a wheel event with Ctrl held) and Ctrl + wheel zoom around the cursor, one step at
// a time. A touchscreen pinch is handled by Leaflet itself.
function PinchZoom() {
  const map = useMap();
  useEffect(() => {
    const box = map.getContainer();
    let last = 0;
    const onWheel = (ev: WheelEvent) => {
      if (!ev.ctrlKey) return;
      ev.preventDefault(); // also stops the browser zooming the whole page
      const now = Date.now();
      if (now - last < 220) return; // a pinch sends many events; take one step per moment
      last = now;
      const rect = box.getBoundingClientRect();
      const at = map.containerPointToLatLng([ev.clientX - rect.left, ev.clientY - rect.top]);
      map.setZoomAround(at, map.getZoom() + (ev.deltaY < 0 ? 1 : -1));
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [map]);
  return null;
}

// The backup map (OpenStreetMap tiles through Leaflet). Used when there is no
// Mapbox token, or when Mapbox can't start.
export function DeliveryMapPickerLeaflet({
  lat,
  lng,
  onChange,
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  // If the map pictures (tiles) can't be fetched, say so. A blank grey box
  // gives the dispatcher nothing to go on. The pin and the coordinates still work.
  const [tileLoaded, setTileLoaded] = useState(false);
  const [tileFailures, setTileFailures] = useState(0);
  const tilesFailing = !tileLoaded && tileFailures >= 3;

  return (
    <div className="space-y-2">
      <div className="h-64 w-full overflow-hidden rounded-lg border border-border/60">
        <MapContainer center={[lat, lng]} zoom={14} className="h-full w-full" scrollWheelZoom={false}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
            eventHandlers={{
              tileload: () => setTileLoaded(true),
              tileerror: () => setTileFailures((n) => n + 1),
            }}
          />
          <Marker
            position={[lat, lng]}
            draggable
            icon={pinIcon}
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng();
                onChange(pos.lat, pos.lng);
              },
            }}
          />
          <ClickToMove onMove={onChange} />
          <MeasureAgain />
          <FollowPin lat={lat} lng={lng} />
          <PinchZoom />
        </MapContainer>
      </div>
      {tilesFailing && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          The map pictures didn&apos;t load, so the grey box is not an empty area. The pin and the numbers below still
          work.{" "}
          <a
            className="font-medium underline underline-offset-2"
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open this spot in OpenStreetMap
          </a>
        </p>
      )}
    </div>
  );
}
