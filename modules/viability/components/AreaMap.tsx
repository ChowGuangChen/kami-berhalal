"use client";

// Map of the scanned area: the shop, food places coloured by halal status, and demand drivers.
// Loaded with next/dynamic (ssr: false) because Leaflet needs the browser.

import "leaflet/dist/leaflet.css";
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import type { AreaScan } from "../places";
import { DRIVER_COLOR, DRIVER_LABELS, HALAL_COLORS } from "../places";


export default function AreaMap({ scan, shopName }: { scan: AreaScan; shopName: string }) {
  return (
    <MapContainer center={[scan.lat, scan.lon]} zoom={scan.radiusM > 1200 ? 14 : 15} scrollWheelZoom={false} style={{ height: 420, width: "100%", borderRadius: 12 }}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Circle center={[scan.lat, scan.lon]} radius={scan.radiusM} pathOptions={{ color: "#0b6b43", weight: 1, fillOpacity: 0.04 }} />
      {scan.drivers.map((d) => (
        <CircleMarker key={d.id} center={[d.lat, d.lon]} radius={5} pathOptions={{ color: "#fff", weight: 2, fillColor: DRIVER_COLOR, fillOpacity: 1 }}>
          <Tooltip>{d.name} · {DRIVER_LABELS[d.type].replace(/s$/, "").toLowerCase()} · {d.distanceM} m</Tooltip>
        </CircleMarker>
      ))}
      {scan.places.map((p) => (
        <CircleMarker key={p.id} center={[p.lat, p.lon]} radius={6} pathOptions={{ color: "#fff", weight: 2, fillColor: HALAL_COLORS[p.halal], fillOpacity: 1 }}>
          <Tooltip>{p.name}{p.cuisine ? ` · ${p.cuisine}` : ""} · {p.distanceM} m · {p.halal === "not-halal" ? "not halal" : p.halal}</Tooltip>
        </CircleMarker>
      ))}
      <CircleMarker center={[scan.lat, scan.lon]} radius={10} pathOptions={{ color: "#fff", weight: 3, fillColor: "#11211a", fillOpacity: 1 }}>
        <Tooltip permanent direction="top">{shopName || "Your shop"}</Tooltip>
      </CircleMarker>
    </MapContainer>
  );
}
