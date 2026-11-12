import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Geofence, Vehicle } from '../types';
import { MapContainer, TileLayer, Polygon, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { Navigation, Send, CheckCircle2, AlertCircle, RefreshCw, Compass } from 'lucide-react';

const vehicleIcon = L.divIcon({
  className: 'custom-vehicle-marker',
  html: `<div style="background-color: #3b82f6; width: 24px; height: 24px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 12px rgba(59,130,246,0.8); display: flex; align-items: center; justify-content: center; color: white; font-size: 11px; font-weight: bold;">🚗</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

const getCategoryColor = (category: string) => {
  switch (category) {
    case 'restricted_zone':
      return { fill: '#ef4444', border: '#b91c1c' };
    case 'delivery_zone':
      return { fill: '#3b82f6', border: '#1d4ed8' };
    case 'toll_zone':
      return { fill: '#f59e0b', border: '#d97706' };
    case 'customer_area':
      return { fill: '#10b981', border: '#047857' };
    default:
      return { fill: '#64748b', border: '#475569' };
  }
};

// Map click listener component
function MapClickSetter({ onMapClick }: { onMapClick: (lat: number, lon: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    }
  });
  return null;
}

export const LiveTracking: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [geofences, setGeofences] = useState<Geofence[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string; timeNs?: string } | null>(null);
  const [occupiedZones, setOccupiedZones] = useState<Geofence[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [vRes, gRes] = await Promise.all([api.getVehicles(), api.getGeofences()]);
      setVehicles(vRes.vehicles || []);
      setGeofences(gRes.geofences || []);
      if (!selectedVehicleId && vRes.vehicles?.length > 0) {
        selectVehicle(vRes.vehicles[0]);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectVehicle = (v: Vehicle) => {
    setSelectedVehicleId(v.id);
    setLatitude(v.last_latitude != null ? v.last_latitude.toString() : '12.9300');
    setLongitude(v.last_longitude != null ? v.last_longitude.toString() : '77.6300');
    checkVehicleLocation(v.id);
  };

  const checkVehicleLocation = async (vId: number) => {
    try {
      const res = await api.getVehicleLocation(vId);
      setOccupiedZones(res.occupied_geofences || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleMapClick = (lat: number, lon: number) => {
    setLatitude(lat.toFixed(5));
    setLongitude(lon.toFixed(5));
  };

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicleId) return;

    const latNum = parseFloat(latitude);
    const lonNum = parseFloat(longitude);
    if (isNaN(latNum) || isNaN(lonNum)) {
      setStatusMsg({ type: 'error', text: 'Please enter valid numerical latitude and longitude' });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    try {
      const res = await api.updateVehicleLocation({
        vehicle_id: selectedVehicleId,
        latitude: latNum,
        longitude: lonNum
      });

      setOccupiedZones(res.occupied_geofences || []);
      const triggered = res.triggered_events?.length || 0;
      const extra = triggered > 0 ? ` (${triggered} rule event triggered)` : '';
      setStatusMsg({
        type: 'success',
        text: `GPS coordinates transmitted successfully!${extra}`,
        timeNs: res.time_ns
      });

      // Refresh vehicles
      const vRes = await api.getVehicles();
      setVehicles(vRes.vehicles || []);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update location' });
    } finally {
      setSubmitting(false);
    }
  };

  // Quick preset destinations in Bengaluru
  const presets = [
    { label: 'HAL Airport (Restricted)', lat: 12.9550, lon: 77.6700 },
    { label: 'Electronic City Hub', lat: 12.8450, lon: 77.6800 },
    { label: 'Hosur Toll Plaza', lat: 12.8750, lon: 77.6480 },
    { label: 'Koramangala (Neutral)', lat: 12.9350, lon: 77.6200 },
  ];

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Live Fleet GPS Tracker</h2>
          <p className="text-sm text-slate-400">Simulate vehicle movements, update GPS telematics, and observe geofence polygon interactions</p>
        </div>
        <button
          onClick={loadData}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors border border-slate-700 w-fit"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Telematics
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Leaflet Map */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-[600px]">
          <div className="flex items-center justify-between mb-3 px-1 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-blue-400" /> Click anywhere on map to pin coordinates for vehicle
            </span>
            <span>OSM Tiles Live</span>
          </div>

          <div className="flex-1 rounded-lg overflow-hidden border border-slate-800 relative z-0">
            <MapContainer
              center={[12.9200, 77.6500]}
              zoom={11}
              style={{ height: '100%', width: '100%' }}
              className="z-0"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapClickSetter onMapClick={handleMapClick} />

              {/* Geofences */}
              {geofences.map((g) => {
                const colors = getCategoryColor(g.category);
                return (
                  <Polygon
                    key={g.id}
                    positions={g.coordinates}
                    pathOptions={{
                      color: colors.border,
                      fillColor: colors.fill,
                      fillOpacity: 0.35,
                      weight: 2
                    }}
                  >
                    <Popup>
                      <div className="p-1 text-slate-900 text-xs">
                        <strong className="block text-sm">{g.name}</strong>
                        <span className="capitalize font-semibold text-blue-600">{g.category.replace('_', ' ')}</span>
                        <p className="mt-1 text-slate-600">{g.description}</p>
                      </div>
                    </Popup>
                  </Polygon>
                );
              })}

              {/* Vehicles */}
              {vehicles.map((v) => {
                if (v.last_latitude == null || v.last_longitude == null) return null;
                const isSelected = v.id === selectedVehicleId;
                return (
                  <Marker
                    key={v.id}
                    position={[v.last_latitude, v.last_longitude]}
                    icon={vehicleIcon}
                    eventHandlers={{
                      click: () => selectVehicle(v)
                    }}
                  >
                    <Popup>
                      <div className="p-1 text-slate-900 text-xs">
                        <strong className="block text-sm font-bold text-blue-800">{v.vehicle_number}</strong>
                        <div>Driver: {v.driver_name}</div>
                        <div>Type: {v.vehicle_type}</div>
                        <div className="mt-1 font-mono text-[11px]">
                          Lat: {v.last_latitude.toFixed(4)}, Lon: {v.last_longitude.toFixed(4)}
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
        </div>

        {/* Vehicle Dispatch & Coordinate Update Form */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 pb-3 mb-4 border-b border-slate-800">
              <Navigation className="w-5 h-5 text-blue-400" />
              <h3 className="font-semibold text-white text-base">GPS Location Dispatcher</h3>
            </div>

            <form onSubmit={handleUpdateLocation} className="space-y-4">
              {/* Select Vehicle */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Target Vehicle
                </label>
                <select
                  value={selectedVehicleId || ''}
                  onChange={(e) => {
                    const v = vehicles.find((veh) => veh.id === Number(e.target.value));
                    if (v) selectVehicle(v);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicle_number} — {v.driver_name} ({v.vehicle_type})
                    </option>
                  ))}
                </select>
              </div>

              {/* Coordinates Inputs */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="12.9300"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="77.6300"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              {/* Quick Presets */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5 font-medium">
                  Quick Benchmark Locations (Bengaluru):
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {presets.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setLatitude(p.lat.toString());
                        setLongitude(p.lon.toString());
                      }}
                      className="px-2.5 py-1.5 text-[11px] rounded bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700/60 text-left transition-colors truncate"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status Message */}
              {statusMsg && (
                <div
                  className={`p-3 rounded-lg text-xs border flex flex-col gap-1 ${
                    statusMsg.type === 'success'
                      ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-700/60 text-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-medium">
                    {statusMsg.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    {statusMsg.text}
                  </div>
                  {statusMsg.timeNs && (
                    <span className="font-mono text-[10px] text-slate-400">
                      Response execution: {statusMsg.timeNs} ns ({(Number(statusMsg.timeNs) / 1000000).toFixed(2)} ms)
                    </span>
                  )}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-lg shadow-blue-600/20 text-sm"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Transmitting GPS Ping...' : 'Transmit Location Ping'}
              </button>
            </form>
          </div>

          {/* Currently Occupied Zones Card */}
          <div className="mt-4 pt-4 border-t border-slate-800">
            <span className="text-xs uppercase font-semibold tracking-wider text-slate-400 block mb-2">
              Current Geofence Occupancy:
            </span>
            {occupiedZones.length === 0 ? (
              <span className="text-xs text-slate-500 italic">Vehicle is currently outside all monitored geofences.</span>
            ) : (
              <div className="space-y-1.5">
                {occupiedZones.map((z) => (
                  <div
                    key={z.id}
                    className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-slate-200">{z.name}</span>
                    <span className={`text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded ${
                      z.category === 'restricted_zone' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'bg-blue-500/20 text-blue-400'
                    }`}>
                      {z.category.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

