import React, { useEffect, useState } from 'react';
import { 
  Truck, 
  ShieldAlert, 
  AlertTriangle, 
  Radio, 
  ArrowUpRight, 
  CheckCircle, 
  Clock
} from 'lucide-react';
import { api } from '../services/api';
import { Geofence, Vehicle, Violation, WebSocketAlertPayload } from '../types';
import { MapContainer, TileLayer, Polygon, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

// Fix Leaflet Default Icon
const defaultVehicleIcon = L.divIcon({
  className: 'custom-vehicle-marker',
  html: `<div style="background-color: #2563eb; width: 22px; height: 22px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; color: white; font-size: 10px; font-weight: bold;">V</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11]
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

interface OverviewProps {
  realtimeAlerts: WebSocketAlertPayload[];
}

export const Overview: React.FC<OverviewProps> = ({ realtimeAlerts }) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [geofences, setGeofences] = useState<Geofence[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [vRes, gRes, vioRes] = await Promise.all([
          api.getVehicles(),
          api.getGeofences(),
          api.getViolationsHistory({ limit: 10 })
        ]);
        setVehicles(vRes.vehicles || []);
        setGeofences(gRes.geofences || []);
        setViolations(vioRes.violations || []);
      } catch (e) {
        console.error('Failed to load overview data', e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const totalViolationsCount = violations.length;
  const restrictedZonesCount = geofences.filter(g => g.category === 'restricted_zone').length;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Operations Command Center</h2>
          <p className="text-sm text-slate-400">Real-time geospatial fleet surveillance & geofencing intelligence</p>
        </div>
        <div className="flex items-center gap-2 text-xs bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-slate-400">
          <Clock className="w-3.5 h-3.5 text-blue-400" />
          <span>Active Map Node: Bengaluru Center (12.9716° N, 77.5946° E)</span>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Vehicles</span>
            <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg">
              <Truck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-white">{vehicles.length}</span>
            <span className="text-xs text-emerald-400 flex items-center font-medium">
              <CheckCircle className="w-3 h-3 mr-1" /> All Registered
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Active Geofences</span>
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-white">{geofences.length}</span>
            <span className="text-xs text-rose-400 font-medium">
              {restrictedZonesCount} Restricted
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Breach Violations</span>
            <div className="p-2 bg-rose-500/10 text-rose-400 rounded-lg">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-white">{totalViolationsCount}</span>
            <span className="text-xs text-slate-400">Total Recorded</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Live WebSocket Feed</span>
            <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
              <Radio className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-white">{realtimeAlerts.length}</span>
            <span className="text-xs text-indigo-400 font-medium animate-pulse">Streaming</span>
          </div>
        </div>
      </div>

      {/* Main Map + Recent Alerts Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Map */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-[520px]">
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-white text-base">Fleet Radar & Polygon Boundaries</h3>
              <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">OpenStreetMap</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-rose-500 inline-block"></span>
                <span className="text-slate-400">Restricted</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span>
                <span className="text-slate-400">Delivery</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-500 inline-block"></span>
                <span className="text-slate-400">Toll</span>
              </div>
            </div>
          </div>

          <div className="flex-1 rounded-lg overflow-hidden border border-slate-800 relative z-0">
            <MapContainer
              center={[12.9100, 77.6500]}
              zoom={11}
              style={{ height: '100%', width: '100%' }}
              className="z-0"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {/* Geofence Polygons */}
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
                      <div className="p-1 text-slate-900">
                        <strong className="block text-sm">{g.name}</strong>
                        <span className="text-xs capitalize font-semibold text-blue-700">{g.category.replace('_', ' ')}</span>
                        <p className="text-xs mt-1 text-slate-600">{g.description}</p>
                      </div>
                    </Popup>
                  </Polygon>
                );
              })}

              {/* Vehicle Markers */}
              {vehicles.map((v) => {
                if (v.last_latitude == null || v.last_longitude == null) return null;
                return (
                  <Marker
                    key={v.id}
                    position={[v.last_latitude, v.last_longitude]}
                    icon={defaultVehicleIcon}
                  >
                    <Popup>
                      <div className="p-1 text-slate-900 text-xs">
                        <strong className="block text-sm font-bold text-blue-800">{v.vehicle_number}</strong>
                        <div>Driver: {v.driver_name}</div>
                        <div>Type: {v.vehicle_type}</div>
                        <div>Phone: {v.phone_number}</div>
                        <div className="text-[10px] text-slate-500 mt-1">
                          Last Ping: {v.last_updated || 'Active'}
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
        </div>

        {/* Real-Time WebSocket Alerts Feed */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-[520px]">
          <div className="flex items-center justify-between mb-3 px-1">
            <h3 className="font-semibold text-white text-base flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              Live Alerts Stream
            </h3>
            <span className="text-xs text-slate-400">WebSocket</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {realtimeAlerts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <ShieldAlert className="w-10 h-10 mb-2 stroke-1 text-slate-600" />
                <p className="text-sm font-medium">Listening on WebSocket...</p>
                <p className="text-xs mt-1">Send a vehicle coordinate inside a geofence to see live events streamed instantly.</p>
              </div>
            ) : (
              realtimeAlerts.map((alert, idx) => {
                const isRestricted = alert.geofence.category === 'restricted_zone';
                const isEntry = alert.event_type === 'entry';
                return (
                  <div
                    key={`${alert.event_id}-${idx}`}
                    className={`p-3 rounded-lg border text-xs transition-all ${
                      isRestricted
                        ? 'bg-rose-950/30 border-rose-800/60 text-rose-200'
                        : isEntry
                        ? 'bg-blue-950/30 border-blue-800/60 text-blue-200'
                        : 'bg-slate-800/50 border-slate-700/60 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className={`font-semibold uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded ${
                        isRestricted ? 'bg-rose-600 text-white' : isEntry ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-200'
                      }`}>
                        {alert.event_type}
                      </span>
                      <span className="text-[11px] opacity-75 font-mono">{alert.timestamp}</span>
                    </div>
                    <div className="font-semibold text-white mt-1.5">
                      {alert.vehicle.vehicle_number} — {alert.vehicle.driver_name}
                    </div>
                    <div className="text-[11px] opacity-90 mt-0.5">
                      Zone: <span className="font-medium">{alert.geofence.name}</span>
                    </div>
                    <div className="text-[10px] opacity-70 mt-1 font-mono">
                      Coord: {alert.location.latitude.toFixed(4)}, {alert.location.longitude.toFixed(4)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Registered Vehicles Summary Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-white text-base">Fleet Vehicles Status</h3>
          <span className="text-xs text-slate-400">Active Units</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/50 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Vehicle No</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Latest Position</th>
                <th className="px-4 py-3">Last Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-4 py-3 font-semibold text-white">{v.vehicle_number}</td>
                  <td className="px-4 py-3">{v.driver_name}</td>
                  <td className="px-4 py-3 text-slate-400">{v.vehicle_type}</td>
                  <td className="px-4 py-3 text-slate-400 font-mono text-xs">{v.phone_number}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {v.last_latitude != null && v.last_longitude != null
                      ? `${v.last_latitude.toFixed(4)}, ${v.last_longitude.toFixed(4)}`
                      : <span className="text-slate-500 italic">No GPS signal</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">{v.last_updated || 'Recently created'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

