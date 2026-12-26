'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Shop, UserCoordinates } from '@/lib/types';
import { MapPin, Navigation, Star, ChevronRight, Store, X } from 'lucide-react';
import Link from 'next/link';

interface InteractiveMapViewProps {
  userCoords: UserCoordinates;
  shops: Shop[];
  onSelectShop?: (shop: Shop) => void;
  // If in shop-picker mode (drag pin / set shop location)
  pickerMode?: boolean;
  onLocationPick?: (coords: { latitude: number; longitude: number }) => void;
  selectedCoords?: { latitude: number; longitude: number };
}

export function InteractiveMapView({
  userCoords,
  shops,
  onSelectShop,
  pickerMode = false,
  onLocationPick,
  selectedCoords,
}: InteractiveMapViewProps) {
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number }>(
    selectedCoords
      ? { lat: selectedCoords.latitude, lng: selectedCoords.longitude }
      : { lat: userCoords.latitude, lng: userCoords.longitude }
  );
  const [zoom, setZoom] = useState(14);
  const [isLeafletReady, setIsLeafletReady] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  // Dynamically load Leaflet on client side
  useEffect(() => {
    let isMounted = true;

    async function initLeaflet() {
      if (typeof window === 'undefined' || !mapContainerRef.current) return;

      try {
        const L = (await import('leaflet')).default;
        // Import leaflet css
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);

        if (!leafletMapRef.current && mapContainerRef.current) {
          const map = L.map(mapContainerRef.current, {
            center: [center.lat, center.lng],
            zoom: zoom,
            zoomControl: false,
          });

          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19,
          }).addTo(map);

          leafletMapRef.current = map;

          if (pickerMode && onLocationPick) {
            map.on('click', (e: any) => {
              const { lat, lng } = e.latlng;
              onLocationPick({ latitude: lat, longitude: lng });
              setCenter({ lat, lng });
            });
          }
        }

        if (isMounted) setIsLeafletReady(true);
      } catch (err) {
        console.warn('Leaflet initialization fallback:', err);
      }
    }

    initLeaflet();

    return () => {
      isMounted = false;
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, [pickerMode]);

  // Update markers when shops or location changes
  useEffect(() => {
    if (!leafletMapRef.current || !isLeafletReady) return;

    import('leaflet').then(({ default: L }) => {
      const map = leafletMapRef.current;
      if (!map) return;

      // Clear existing markers
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      // Add user position marker
      const userIcon = L.divIcon({
        className: 'user-pin-icon',
        html: `
          <div style="position:relative; width:24px; height:24px;">
            <div style="position:absolute; inset:0; border-radius:9999px; background:#3b82f6; opacity:0.3; animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></div>
            <div style="position:absolute; inset:3px; border-radius:9999px; background:#2563eb; border:3px solid white; box-shadow:0 4px 6px -1px rgba(0,0,0,0.2);"></div>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const userMarker = L.marker([userCoords.latitude, userCoords.longitude], { icon: userIcon }).addTo(map);
      markersRef.current.push(userMarker);

      if (pickerMode) {
        const pickTarget = selectedCoords
          ? { lat: selectedCoords.latitude, lng: selectedCoords.longitude }
          : center;
        const pickerIcon = L.divIcon({
          className: 'picker-pin-icon',
          html: `
            <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%);">
              <div style="background:#ea580c; color:white; padding:6px 10px; border-radius:12px; font-weight:bold; font-size:11px; box-shadow:0 10px 15px -3px rgba(0,0,0,0.3); border:2px solid white;">
                Shop Location
              </div>
              <div style="width:0; height:0; border-left:6px solid transparent; border-right:6px solid transparent; border-top:8px solid #ea580c;"></div>
            </div>
          `,
          iconSize: [0, 0],
        });

        const pickMarker = L.marker([pickTarget.lat, pickTarget.lng], {
          icon: pickerIcon,
          draggable: true,
        }).addTo(map);

        pickMarker.on('dragend', (e: any) => {
          const { lat, lng } = e.target.getLatLng();
          if (onLocationPick) onLocationPick({ latitude: lat, longitude: lng });
        });

        markersRef.current.push(pickMarker);
        return;
      }

      // Add shop pins
      shops.forEach((shop) => {
        const isOpen = shop.is_open;
        const pinColor = isOpen ? '#10b981' : '#64748b';
        const shopIcon = L.divIcon({
          className: 'shop-pin-icon',
          html: `
            <div style="display:flex; flex-direction:column; align-items:center; cursor:pointer;">
              <div style="background:${pinColor}; color:white; padding:4px 8px; border-radius:14px; font-weight:bold; font-size:10px; box-shadow:0 4px 8px rgba(0,0,0,0.2); border:2px solid white; display:flex; align-items:center; gap:4px; white-space:nowrap;">
                <span>${isOpen ? '●' : '○'}</span>
                <span>${shop.name.length > 14 ? shop.name.slice(0, 14) + '...' : shop.name}</span>
              </div>
              <div style="width:0; height:0; border-left:5px solid transparent; border-right:5px solid transparent; border-top:6px solid ${pinColor};"></div>
            </div>
          `,
          iconSize: [0, 0],
        });

        const marker = L.marker([shop.latitude, shop.longitude], { icon: shopIcon }).addTo(map);

        marker.on('click', () => {
          setSelectedShop(shop);
          if (onSelectShop) onSelectShop(shop);
          map.panTo([shop.latitude, shop.longitude]);
        });

        markersRef.current.push(marker);
      });
    });
  }, [shops, userCoords, isLeafletReady, pickerMode, selectedCoords]);

  const handleRecenter = () => {
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([userCoords.latitude, userCoords.longitude], 15);
    }
  };

  return (
    <div className="relative w-full h-full min-h-[380px] bg-slate-200 dark:bg-slate-800 overflow-hidden flex flex-col">
      {/* Map Leaflet Container */}
      <div ref={mapContainerRef} className="w-full h-full flex-1 z-0" />

      {/* Recenter Button */}
      <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
        <button
          onClick={handleRecenter}
          title="Recenter on my location"
          className="p-3 rounded-2xl bg-white dark:bg-slate-900 shadow-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-blue-600 transition active:scale-95 cursor-pointer"
        >
          <Navigation className="w-5 h-5" />
        </button>
      </div>

      {/* Helper notice in picker mode */}
      {pickerMode && (
        <div className="absolute top-4 left-4 right-16 z-10 p-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-700 shadow-md text-xs font-semibold text-slate-700 dark:text-slate-300">
          📍 Tap anywhere on map or drag pin to set shop location
        </div>
      )}

      {/* Selected Shop Bottom Card Overlay */}
      {selectedShop && !pickerMode && (
        <div className="absolute bottom-4 left-4 right-4 z-20 animate-fade-in">
          <div className="p-3.5 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl relative">
            <button
              onClick={() => setSelectedShop(null)}
              className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex gap-3">
              <img
                src={selectedShop.photos[0] || 'https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=300&q=80'}
                alt={selectedShop.name}
                className="w-16 h-16 rounded-2xl object-cover shrink-0"
              />

              <div className="flex-1 min-w-0 pr-6">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      selectedShop.is_open ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    {selectedShop.is_open ? 'Open Now' : 'Closed'}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                    {selectedShop.distance_km !== undefined ? `${selectedShop.distance_km} km` : 'Nearby'}
                  </span>
                </div>

                <h4 className="font-bold text-slate-900 dark:text-white text-sm line-clamp-1 mt-0.5">
                  {selectedShop.name}
                </h4>

                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                    From ₹{selectedShop.starting_price || 2.0}/page
                  </span>

                  <Link
                    href={`/customer/shop/${selectedShop.id}`}
                    className="text-xs font-bold bg-blue-600 text-white px-3 py-1.5 rounded-xl hover:bg-blue-700 transition flex items-center gap-1"
                  >
                    <span>View Shop</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
