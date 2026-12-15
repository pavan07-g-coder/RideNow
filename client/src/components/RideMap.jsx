import { useEffect, useRef } from 'react';
import L from 'leaflet';

/**
 * Interactive Leaflet map component supporting configurable providers (OpenStreetMap default),
 * pickup/destination pins, route polyline, live driver location marker, and click-to-pick mode.
 */
export default function RideMap({
  pickup,
  destination,
  driverLocation,
  onMapClick,
  heightClass = 'h-72 sm:h-80',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef({
    pickupMarker: null,
    destMarker: null,
    driverMarker: null,
    routeLine: null,
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = pickup?.lat || 12.9716;
    const initialLng = pickup?.lng || 77.5946;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: 13,
      zoomControl: true,
    });

    const provider = import.meta.env.VITE_MAP_PROVIDER || 'osm';
    const apiKey = import.meta.env.VITE_MAP_API_KEY || '';

    const tileUrl =
      provider === 'mapbox' && apiKey
        ? `https://api.mapbox.com/styles/v1/mapbox/navigation-night-v1/tiles/{z}/{x}/{y}?access_token=${apiKey}`
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e) => {
      onMapClick?.({ lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) });
    };
    map.on('click', handler);
    return () => map.off('click', handler);
  }, [onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = layersRef.current;

    if (layers.pickupMarker) {
      layers.pickupMarker.remove();
      layers.pickupMarker = null;
    }
    if (layers.destMarker) {
      layers.destMarker.remove();
      layers.destMarker = null;
    }
    if (layers.driverMarker) {
      layers.driverMarker.remove();
      layers.driverMarker = null;
    }
    if (layers.routeLine) {
      layers.routeLine.remove();
      layers.routeLine = null;
    }

    const points = [];

    if (pickup?.lat && pickup?.lng) {
      const icon = L.divIcon({
        className: 'rn-pin',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#16A34A;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      layers.pickupMarker = L.marker([pickup.lat, pickup.lng], { icon })
        .addTo(map)
        .bindPopup(`<b>Pickup:</b> ${pickup.address || 'Selected Pickup'}`);
      points.push([pickup.lat, pickup.lng]);
    }

    if (destination?.lat && destination?.lng) {
      const icon = L.divIcon({
        className: 'rn-pin',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#EF4444;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      layers.destMarker = L.marker([destination.lat, destination.lng], { icon })
        .addTo(map)
        .bindPopup(`<b>Destination:</b> ${destination.address || 'Selected Drop'}`);
      points.push([destination.lat, destination.lng]);
    }

    if (driverLocation?.lat && driverLocation?.lng) {
      const icon = L.divIcon({
        className: 'rn-pin',
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#2563EB;border:3px solid #38BDF8;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;box-shadow:0 0 14px rgba(56,189,248,.8)">D</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      layers.driverMarker = L.marker([driverLocation.lat, driverLocation.lng], { icon })
        .addTo(map)
        .bindPopup('<b>Live Driver Location</b>');
      points.push([driverLocation.lat, driverLocation.lng]);
    }

    if (pickup?.lat && destination?.lat) {
      layers.routeLine = L.polyline(
        [
          [pickup.lat, pickup.lng],
          [destination.lat, destination.lng],
        ],
        { color: '#2563EB', weight: 4, dashArray: '8 6', opacity: 0.9 }
      ).addTo(map);
    }

    if (points.length === 1) {
      map.setView(points[0], 14);
    } else if (points.length >= 2) {
      map.fitBounds(points, { padding: [36, 36] });
    }
  }, [pickup?.lat, pickup?.lng, pickup?.address, destination?.lat, destination?.lng, destination?.address, driverLocation?.lat, driverLocation?.lng]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900">
      <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
      <div className="pointer-events-none absolute bottom-2 left-2 z-[400] flex flex-wrap gap-2 rounded-lg bg-[#0B1220]/85 px-2.5 py-1 text-[11px] text-slate-200 backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Pickup
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Drop
        </span>
        {driverLocation && (
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Driver
          </span>
        )}
      </div>
    </div>
  );
}
