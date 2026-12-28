"use client";
import React, { useEffect, useRef } from "react";
import type LType from "leaflet";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  kind?: "vehicle" | "pickup" | "destination" | "warehouse" | "waypoint";
  isSimulated?: boolean;
  onClick?: () => void;
}

export interface MapPolyline {
  id: string;
  positions: [number, number][];
  color?: string;
  dashed?: boolean;
}

interface LeafletMapProps {
  markers?: MapMarker[];
  polylines?: MapPolyline[];
  center?: [number, number];
  zoom?: number;
  className?: string;
  fitBounds?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
}

function markerHtml(marker: MapMarker): string {
  const color =
    marker.kind === "pickup"
      ? "#1769AA"
      : marker.kind === "destination"
        ? "#123B63"
        : marker.kind === "warehouse"
          ? "#F59E0B"
          : marker.kind === "waypoint"
            ? "#64748B"
            : "#20B486";

  const pulseClass = marker.kind === "vehicle" ? "fleet-marker-pulse" : "";
  const label =
    marker.kind === "pickup"
      ? "P"
      : marker.kind === "destination"
        ? "D"
        : marker.kind === "warehouse"
          ? "W"
          : marker.kind === "waypoint"
            ? "•"
            : "▸";

  const size = marker.kind === "waypoint" ? 18 : 28;
  return `<div class="${pulseClass}" style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(18,59,99,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-size:${marker.kind === "waypoint" ? 12 : 11}px;font-weight:700;">${label}</div>`;
}

export function LeafletMap({
  markers = [],
  polylines = [],
  center = [39.5, -96.5],
  zoom = 4,
  className = "h-[460px] w-full rounded-xl",
  fitBounds = true,
  onMapClick,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const hasFitOnceRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;
      const map = L.map(containerRef.current, {
        center,
        zoom,
        scrollWheelZoom: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 18,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      if (onMapClick) {
        map.on("click", (ev: LType.LeafletMouseEvent) => {
          onMapClick(Number(ev.latlng.lat.toFixed(5)), Number(ev.latlng.lng.toFixed(5)));
        });
      }

      // Render initial data after mount
      renderLayers(L, map, group);
    }

    function renderLayers(L: typeof LType, map: LType.Map, group: LType.LayerGroup) {
      group.clearLayers();
      const bounds: [number, number][] = [];

      polylines.forEach((line) => {
        if (line.positions.length < 2) return;
        L.polyline(line.positions, {
          color: line.color || "#1769AA",
          weight: 3.5,
          opacity: 0.85,
          dashArray: line.dashed ? "8, 8" : undefined,
        }).addTo(group);
        line.positions.forEach((p) => bounds.push(p));
      });

      markers.forEach((m) => {
        if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;
        bounds.push([m.lat, m.lng]);
        const size = m.kind === "waypoint" ? 18 : 28;
        const icon = L.divIcon({
          html: markerHtml(m),
          className: "fleetflow-div-icon",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        const leafletMarker = L.marker([m.lat, m.lng], { icon }).addTo(group);
        const simBadge = m.isSimulated
          ? `<div style="margin-top:4px;font-size:10px;color:#b45309;font-weight:600;">Simulated GPS</div>`
          : "";
        leafletMarker.bindPopup(
          `<div style="min-width:140px;font-family:inherit;">
            <div style="font-weight:700;color:#123B63;font-size:13px;">${m.title}</div>
            ${m.subtitle ? `<div style="color:#475569;font-size:12px;margin-top:2px;">${m.subtitle}</div>` : ""}
            ${simBadge}
          </div>`
        );
        if (m.onClick) {
          leafletMarker.on("click", () => m.onClick?.());
        }
      });

      if (fitBounds && bounds.length > 0 && !hasFitOnceRef.current) {
        if (bounds.length === 1) {
          map.setView(bounds[0], 10);
        } else {
          map.fitBounds(bounds, { padding: [44, 44], maxZoom: 12 });
        }
        hasFitOnceRef.current = true;
      }
    }

    init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
        hasFitOnceRef.current = false;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render layers cleanly when markers/polylines update (real-time updates!)
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    const bounds: [number, number][] = [];

    polylines.forEach((line) => {
      if (line.positions.length < 2) return;
      L.polyline(line.positions, {
        color: line.color || "#1769AA",
        weight: 3.5,
        opacity: 0.85,
        dashArray: line.dashed ? "8, 8" : undefined,
      }).addTo(group);
      line.positions.forEach((p) => bounds.push(p));
    });

    markers.forEach((m) => {
      if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;
      bounds.push([m.lat, m.lng]);
      const size = m.kind === "waypoint" ? 18 : 28;
      const icon = L.divIcon({
        html: markerHtml(m),
        className: "fleetflow-div-icon",
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });
      const leafletMarker = L.marker([m.lat, m.lng], { icon }).addTo(group);
      const simBadge = m.isSimulated
        ? `<div style="margin-top:4px;font-size:10px;color:#b45309;font-weight:600;">Simulated GPS</div>`
        : "";
      leafletMarker.bindPopup(
        `<div style="min-width:140px;font-family:inherit;">
          <div style="font-weight:700;color:#123B63;font-size:13px;">${m.title}</div>
          ${m.subtitle ? `<div style="color:#475569;font-size:12px;margin-top:2px;">${m.subtitle}</div>` : ""}
          ${simBadge}
        </div>`
      );
      if (m.onClick) {
        leafletMarker.on("click", () => m.onClick?.());
      }
    });

    if (fitBounds && bounds.length > 0 && !hasFitOnceRef.current) {
      if (bounds.length === 1) {
        map.setView(bounds[0], 10);
      } else {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 12 });
      }
      hasFitOnceRef.current = true;
    }
  }, [markers, polylines, fitBounds]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ zIndex: 1, background: "#E8EEF5" }}
    />
  );
}
