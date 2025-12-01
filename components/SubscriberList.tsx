
import React, { useState, useEffect, useRef } from 'react';
import type { Farmer } from '../types';
import { useI18n } from '../hooks/useI18n';
import { useIcons } from '../hooks/useIcons';
import { MagnifyingGlassIcon, CheckCircleIcon, MapIcon, ListIcon, TruckIcon } from './icons/Icons';

type ListMode = 'Assigned' | 'Pending';

interface FarmerListProps {
  farmers: Farmer[];
  onSelectFarmer: (farmer: Farmer) => void;
  submittedFarmerIds: Set<number>;
  view: 'milk' | 'quality' | 'feed';
  onOpenManualEntry: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  listMode: ListMode;
  onListModeChange: (mode: ListMode) => void;
}

declare const L: any;

const ToggleSwitchButton: React.FC<{ label: string; isActive: boolean; onClick: () => void }> = ({ label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all whitespace-nowrap border ${isActive ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
    >
        {label}
    </button>
);

// Vibrant gradients for the avatars
const getGradient = (id: number) => {
    const gradients = [
        'from-orange-100 to-orange-50',
        'from-blue-100 to-blue-50',
        'from-emerald-100 to-emerald-50',
        'from-purple-100 to-purple-50',
        'from-rose-100 to-rose-50',
        'from-cyan-100 to-cyan-50',
        'from-amber-100 to-amber-50',
    ];
    return gradients[id % gradients.length];
};

const getIconColor = (id: number) => {
    const colors = [
        'text-orange-500',
        'text-blue-500',
        'text-emerald-500',
        'text-purple-500',
        'text-rose-500',
        'text-cyan-500',
        'text-amber-500',
    ];
    return colors[id % colors.length];
}


const FarmerList: React.FC<FarmerListProps> = ({ farmers, onSelectFarmer, submittedFarmerIds, view, onOpenManualEntry, searchQuery, onSearchChange, listMode, onListModeChange }) => {
  const { t } = useI18n();
  const { getIcon } = useIcons();
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [isRouteMode, setIsRouteMode] = useState(false);
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const routeLayerGroup = useRef<any>(null);

  const UserIcon = getIcon('user');
  const FindByCodeIcon = getIcon('findByCode');

  // Helper to calculate optimal route (Nearest Neighbor)
  const calculateRoute = (startCoords: {lat: number, lng: number}, locations: Farmer[]) => {
      let current = L.latLng(startCoords.lat, startCoords.lng);
      // Only include farmers with valid coordinates
      let pool = locations.filter(f => f.lat && f.lng).map(f => ({...f}));
      const route = [];

      while(pool.length > 0) {
          let nearestIdx = -1;
          let minDist = Infinity;

          for(let i=0; i<pool.length; i++) {
              const f = pool[i];
              const fLoc = L.latLng(f.lat, f.lng);
              const dist = current.distanceTo(fLoc);
              if(dist < minDist) {
                  minDist = dist;
                  nearestIdx = i;
              }
          }

          if(nearestIdx !== -1) {
              const nearest = pool[nearestIdx];
              route.push(nearest);
              current = L.latLng(nearest.lat, nearest.lng);
              pool.splice(nearestIdx, 1);
          } else {
              break;
          }
      }
      return route;
  };

  const handleExportRouteToMaps = () => {
      if (!userLocation) {
          alert(t('common.gettingLocation'));
          return;
      }

      const validFarmers = farmers.filter(s => s.lat && s.lng);
      if (validFarmers.length === 0) return;

      // Calculate route starting from user location
      const sorted = calculateRoute(userLocation, validFarmers);

      // Google Maps URL has a limit on length and waypoints (approx 10 stops total including destination)
      // We will take the first 10 farmers from the sorted list.
      const batchSize = 10;
      const routeBatch = sorted.slice(0, batchSize);

      if (routeBatch.length === 0) return;

      const origin = `${userLocation.lat},${userLocation.lng}`;
      const destinationFarmer = routeBatch[routeBatch.length - 1];
      const destination = `${destinationFarmer.lat},${destinationFarmer.lng}`;

      // Intermediate stops (all except the last one)
      const waypoints = routeBatch.slice(0, routeBatch.length - 1)
          .map(f => `${f.lat},${f.lng}`)
          .join('|');

      let url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}`;
      if (waypoints) {
          url += `&waypoints=${waypoints}`;
      }

      window.open(url, '_blank');
  };

  useEffect(() => {
    if (viewMode === 'map' && mapRef.current && !mapInstance.current) {
        mapInstance.current = L.map(mapRef.current).setView([20.5937, 78.9629], 5); // Default to India

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(mapInstance.current);

        routeLayerGroup.current = L.layerGroup().addTo(mapInstance.current);
    }

    if (viewMode === 'map' && mapInstance.current) {
        // Clear previous markers/routes
        routeLayerGroup.current.clearLayers();

        // Get User Location
        navigator.geolocation.getCurrentPosition(position => {
            const { latitude, longitude } = position.coords;
            setUserLocation({ lat: latitude, lng: longitude });

            const userLatLng = L.latLng(latitude, longitude);
            const userIcon = L.divIcon({
                html: `<div class="p-2 rounded-full bg-red-500 border-2 border-white shadow-lg animate-pulse"></div>`,
                className: '',
                iconSize: [16, 16],
            });

            const userMarker = L.marker(userLatLng, { icon: userIcon });
            userMarker.bindPopup(`<b>${t('farmerList.youAreHere')}</b>`);
            routeLayerGroup.current.addLayer(userMarker);

            const validFarmers = farmers.filter(s => s.lat && s.lng);
            let farmersToDisplay = validFarmers;
            let polylinePoints = [];

            if (isRouteMode && validFarmers.length > 0) {
                // OPTIMIZED ROUTE MODE
                farmersToDisplay = calculateRoute({ lat: latitude, lng: longitude }, validFarmers);
                polylinePoints.push(userLatLng); // Start at user

                farmersToDisplay.forEach(f => {
                    polylinePoints.push([f.lat, f.lng]);
                });

                // Draw Route Line
                const polyline = L.polyline(polylinePoints, { color: '#3b82f6', weight: 4, opacity: 0.7, dashArray: '5, 10' });
                routeLayerGroup.current.addLayer(polyline);
            }

            // Render Markers
            if (farmersToDisplay.length > 0) {
                farmersToDisplay.forEach((farmer, index) => {
                    const isSubmitted = submittedFarmerIds.has(farmer.id);

                    let iconHtml;
                    if (isRouteMode) {
                        // Numbered Marker for Route
                        const bgClass = isSubmitted ? 'bg-green-600' : 'bg-blue-600';
                        iconHtml = `<div class="flex items-center justify-center w-6 h-6 rounded-full ${bgClass} text-white text-xs font-bold border-2 border-white shadow-md">${index + 1}</div>`;
                    } else {
                        // Standard Dot Marker
                        const bgClass = isSubmitted ? 'bg-green-500' : 'bg-blue-500';
                        iconHtml = `<div class="p-1 rounded-full ${bgClass} border-2 border-white shadow-md"></div>`;
                    }

                    const icon = L.divIcon({
                        html: iconHtml,
                        className: '',
                        iconSize: [24, 24],
                        iconAnchor: [12, 12], // Center anchor
                        popupAnchor: [0, -12]
                    });

                    const marker = L.marker([farmer.lat!, farmer.lng!], { icon });

                    // Popup Content
                    const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${farmer.lat},${farmer.lng}`;
                    const popupContent = `
                        <div class="p-1">
                            <div class="font-bold text-sm">${farmer.name}</div>
                            <div class="text-xs text-gray-500 mb-2">${farmer.code}</div>
                            <button class="select-farmer-btn w-full text-white bg-blue-600 hover:bg-blue-700 text-xs py-1.5 px-3 rounded mb-2 transition-colors" data-id="${farmer.id}">
                                ${t('farmerList.select')}
                            </button>
                            <a href="${googleMapsUrl}" target="_blank" class="block w-full text-center text-blue-600 border border-blue-600 hover:bg-blue-50 text-xs py-1.5 px-3 rounded transition-colors">
                                Navigate
                            </a>
                        </div>
                    `;

                    marker.bindPopup(popupContent);
                    routeLayerGroup.current.addLayer(marker);
                });

                // Fit Bounds
                const bounds = L.latLngBounds(farmersToDisplay.map(s => [s.lat!, s.lng!]));
                bounds.extend(userLatLng);
                mapInstance.current.fitBounds(bounds, { padding: [50, 50] });
            } else {
               // Just center on user if no farmers
               mapInstance.current.setView(userLatLng, 13);
            }

        }, (error) => {
            console.warn("Could not get user's location.", error);
            // Fallback: Show unsorted markers if location fails
            const validFarmers = farmers.filter(s => s.lat && s.lng);
            if (validFarmers.length > 0) {
                 validFarmers.forEach(farmer => {
                    const isSubmitted = submittedFarmerIds.has(farmer.id);
                    const icon = L.divIcon({
                        html: `<div class="p-1 rounded-full ${isSubmitted ? 'bg-green-500' : 'bg-blue-500'} border-2 border-white shadow-md"></div>`,
                        className: '',
                        iconSize: [16, 16],
                    });
                    const marker = L.marker([farmer.lat!, farmer.lng!], { icon });
                    // Basic Popup fallback
                    marker.bindPopup(`<b>${farmer.name}</b><br>${farmer.code}<br/><button class="select-farmer-btn mt-2 w-full text-white bg-blue-600 p-2 rounded" data-id="${farmer.id}">${t('farmerList.select')}</button>`);
                    routeLayerGroup.current.addLayer(marker);
                 });
                 const bounds = L.latLngBounds(validFarmers.map(s => [s.lat!, s.lng!]));
                 mapInstance.current.fitBounds(bounds, { padding: [50, 50] });
            }
        });

        // Re-attach event listeners for popups
        mapInstance.current.off('popupopen');
        mapInstance.current.on('popupopen', (e: any) => {
            const btn = e.popup.getElement().querySelector('.select-farmer-btn');
            if (btn) {
                btn.addEventListener('click', (ev: any) => {
                    const subId = (ev.target as HTMLElement).dataset.id;
                    if (subId) {
                        const selected = farmers.find(s => s.id === parseInt(subId));
                        if (selected) onSelectFarmer(selected);
                    }
                });
            }
        });
    }

    // Cleanup function to destroy map on unmount or mode change
    return () => {
        if (mapInstance.current) {
            mapInstance.current.remove();
            mapInstance.current = null;
            routeLayerGroup.current = null;
        }
    };
  }, [viewMode, farmers, submittedFarmerIds, onSelectFarmer, t, isRouteMode]);

  return (
    <div className="space-y-4">
       {view === 'feed' && (
        <div className="relative shadow-sm">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
            </div>
            <input
                type="search"
                placeholder={t('farmerList.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="block w-full rounded-xl border-none bg-white py-3.5 pl-10 pr-4 text-base placeholder-gray-400 shadow-sm focus:ring-2 focus:ring-orange-500"
            />
        </div>
       )}

      <div className="flex items-center justify-between gap-2">
        {(view === 'milk' || view === 'quality') && (
            <div className="flex-1 overflow-x-auto scrollbar-hide pb-1">
                <div className="flex items-center gap-2 min-w-max">
                    <ToggleSwitchButton
                        label={t('farmerList.toggle.assigned')}
                        isActive={listMode === 'Assigned'}
                        onClick={() => onListModeChange('Assigned')}
                    />
                    <ToggleSwitchButton
                        label="Pending"
                        isActive={listMode === 'Pending'}
                        onClick={() => onListModeChange('Pending')}
                    />
                </div>
            </div>
        )}

        <div className="flex items-center gap-2 ml-auto">
             {(view === 'milk' || view === 'quality') && (
                <button
                    onClick={onOpenManualEntry}
                    className="p-2 bg-white border border-gray-200 rounded-full shadow-sm active:bg-gray-100 transition-colors flex-shrink-0"
                    title={t('tooltips.findByCode')}
                >
                    <FindByCodeIcon className="h-5 w-5 text-gray-700" />
                </button>
            )}

            {viewMode === 'map' && (
                <button
                    onClick={() => setIsRouteMode(!isRouteMode)}
                    className={`p-2 rounded-full shadow-sm transition-colors flex-shrink-0 border ${isRouteMode ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
                    title="Toggle Route Planner"
                >
                    <TruckIcon className="h-5 w-5" />
                </button>
            )}

            <div className="flex items-center bg-white border border-gray-200 rounded-full p-0.5 flex-shrink-0 shadow-sm">
                <button
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-full transition-colors ${viewMode === 'list' ? 'bg-gray-100 text-gray-900' : 'bg-transparent text-gray-400'}`}
                    aria-label={t('farmerList.listView')}
                >
                    <ListIcon className="h-5 w-5" />
                </button>
                <button
                    onClick={() => setViewMode('map')}
                    className={`p-1.5 rounded-full transition-colors ${viewMode === 'map' ? 'bg-gray-100 text-gray-900' : 'bg-transparent text-gray-400'}`}
                    aria-label={t('farmerList.mapView')}
                >
                    <MapIcon className="h-5 w-5" />
                </button>
            </div>
        </div>
      </div>

      <main>
        {viewMode === 'list' ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 pb-20">
            {farmers.length > 0 ? farmers.map((farmer) => {
              const isSubmitted = submittedFarmerIds.has(farmer.id);
              const gradientClass = getGradient(farmer.id);
              const iconColorClass = getIconColor(farmer.id);

              return (
                <div
                  key={farmer.id}
                  onClick={() => onSelectFarmer(farmer)}
                  className="group relative w-full bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all cursor-pointer active:scale-[0.98]"
                >
                  <div className="p-3 flex flex-col items-center text-center">
                        {/* Status Badge - Absolute Top Right */}
                        {isSubmitted && (
                            <div className="absolute top-2 right-2">
                                <div className="flex items-center justify-center h-5 w-5 bg-green-100 rounded-full text-green-600 shadow-sm">
                                    <CheckCircleIcon className="h-3.5 w-3.5" />
                                </div>
                            </div>
                        )}

                        {/* Avatar */}
                        <div className={`h-12 w-12 flex-shrink-0 rounded-full bg-gradient-to-br ${gradientClass} flex items-center justify-center border border-white shadow-sm overflow-hidden mb-2`}>
                            {farmer.image_url ? (
                                <img src={farmer.image_url} alt={farmer.name} className="w-full h-full object-cover" />
                            ) : (
                                <UserIcon className={`h-6 w-6 ${iconColorClass}`} />
                            )}
                        </div>

                        {/* Details */}
                        <div className="w-full">
                            <h3 className="text-sm font-bold text-gray-900 truncate leading-tight">
                                {farmer.name}
                            </h3>
                            <div className="mt-1 flex flex-wrap justify-center gap-1">
                                <span className="inline-block bg-gray-100 text-gray-600 text-[10px] font-medium px-1.5 py-0.5 rounded border border-gray-200">
                                    {farmer.code}
                                </span>
                                {farmer.village && (
                                    <span className="inline-block bg-blue-50 text-blue-700 text-[10px] font-medium px-1.5 py-0.5 rounded border border-blue-100 truncate max-w-[80px]">
                                        {farmer.village}
                                    </span>
                                )}
                            </div>
                        </div>
                  </div>

                  {/* Footer Status Strip */}
                  <div className={`h-1 w-full ${isSubmitted ? 'bg-green-500' : 'bg-gray-100 group-hover:bg-blue-500'} transition-colors`} />
                </div>
              )
            }) : (
              <div className="col-span-full flex flex-col items-center justify-center py-16 px-4 bg-white rounded-3xl shadow-sm border border-gray-100 text-center">
                <div className="bg-gray-50 p-4 rounded-full mb-4">
                    <MagnifyingGlassIcon className="h-8 w-8 text-gray-300" />
                </div>
                <h3 className="text-base font-semibold text-gray-900">No farmers found</h3>
                <p className="text-gray-500 mt-1 text-sm">{t('farmerList.noFarmers')}</p>
              </div>
            )}
          </div>
        ) : (
          <div ref={mapRef} className="w-full rounded-3xl shadow-md overflow-hidden border border-gray-200 z-0 relative" style={{ height: 'calc(100vh - 240px)' }}>
             {isRouteMode && (
                 <div className="absolute top-4 left-4 right-4 z-[400] bg-white/90 backdrop-blur p-3 rounded-xl shadow-lg border border-blue-100 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                     <div className="bg-blue-100 p-2 rounded-full text-blue-600">
                         <TruckIcon className="h-5 w-5" />
                     </div>
                     <div className="flex-1 min-w-0">
                         <p className="text-sm font-bold text-gray-900">Optimized Route Active</p>
                         <p className="text-xs text-gray-500 truncate">Shortest path starting from your location.</p>
                     </div>
                     <button
                        onClick={handleExportRouteToMaps}
                        className="flex-shrink-0 bg-blue-600 text-white text-xs font-bold px-3 py-2 rounded-lg shadow-sm active:bg-blue-700 transition-colors hover:bg-blue-700"
                     >
                        Start Nav
                     </button>
                 </div>
             )}
          </div>
        )}
      </main>
    </div>
  );
};

export default FarmerList;
