import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

interface Location {
  lat: number;
  lon: number;
  name: string;
  address: string;
  distance?: number;
  acceptsEBT?: boolean;
}

interface MapViewProps {
  locations: Location[];
  center?: { lat: number; lon: number };
  zoom?: number;
}

export const MapView = ({ locations, center, zoom = 12 }: MapViewProps) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);

  useEffect(() => {
    if (!mapContainer.current) return;

    const mapboxToken = import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN;
    
    if (!mapboxToken) {
      console.error("Mapbox token not found");
      return;
    }

    mapboxgl.accessToken = mapboxToken;

    // Calculate center from locations if not provided
    const mapCenter = center || (locations.length > 0 
      ? { 
          lat: locations.reduce((sum, loc) => sum + loc.lat, 0) / locations.length,
          lon: locations.reduce((sum, loc) => sum + loc.lon, 0) / locations.length
        }
      : { lat: 39.8283, lon: -98.5795 }); // Center of US

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [mapCenter.lon, mapCenter.lat],
      zoom: zoom,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), "top-right");

    return () => {
      markers.current.forEach(marker => marker.remove());
      markers.current = [];
      map.current?.remove();
    };
  }, []);

  useEffect(() => {
    if (!map.current) return;

    // Clear existing markers
    markers.current.forEach(marker => marker.remove());
    markers.current = [];

    // Add new markers
    locations.forEach((location) => {
      const el = document.createElement("div");
      el.className = "marker";
      el.style.backgroundColor = location.acceptsEBT ? "#4CAF50" : "#FF6B35";
      el.style.width = "30px";
      el.style.height = "30px";
      el.style.borderRadius = "50%";
      el.style.border = "3px solid white";
      el.style.boxShadow = "0 2px 4px rgba(0,0,0,0.3)";
      el.style.cursor = "pointer";

      const popup = new mapboxgl.Popup({ offset: 25 }).setHTML(
        `<div class="p-2">
          <h3 class="font-bold text-sm">${location.name}</h3>
          <p class="text-xs text-gray-600">${location.address}</p>
          ${location.distance ? `<p class="text-xs text-primary mt-1">${location.distance.toFixed(1)} miles away</p>` : ""}
          ${location.acceptsEBT ? '<span class="text-xs bg-green-100 text-green-800 px-2 py-1 rounded mt-1 inline-block">EBT Accepted</span>' : ""}
        </div>`
      );

      const marker = new mapboxgl.Marker(el)
        .setLngLat([location.lon, location.lat])
        .setPopup(popup)
        .addTo(map.current!);

      markers.current.push(marker);
    });

    // Fit map to markers if there are any
    if (locations.length > 0) {
      const bounds = new mapboxgl.LngLatBounds();
      locations.forEach(loc => bounds.extend([loc.lon, loc.lat]));
      map.current.fitBounds(bounds, { padding: 50, maxZoom: 14 });
    }
  }, [locations]);

  useEffect(() => {
    if (!map.current || !center) return;
    map.current.flyTo({ center: [center.lon, center.lat], zoom: zoom });
  }, [center, zoom]);

  return <div ref={mapContainer} className="w-full h-[500px] rounded-lg shadow-lg" />;
};
