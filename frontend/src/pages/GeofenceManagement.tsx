import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Geofence } from '../types';
import { ShieldAlert, Plus, Filter, CheckCircle2, AlertCircle, Layers } from 'lucide-react';

export const GeofenceManagement: React.FC = () => {
  const [geofences, setGeofences] = useState<Geofence[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('delivery_zone');
  const [coordText, setCoordText] = useState(
    '[[12.9100, 77.6100], [12.9250, 77.6100], [12.9250, 77.6300], [12.9100, 77.6300], [12.9100, 77.6100]]'
  );
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string; timeNs?: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const loadGeofences = async () => {
    try {
      const res = await api.getGeofences(categoryFilter || undefined);
      setGeofences(res.geofences || []);
    } catch (e: any) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadGeofences();
  }, [categoryFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLoading(true);

    try {
      let parsedCoords: [number, number][];
      try {
        parsedCoords = JSON.parse(coordText);
      } catch (err) {
        throw new Error('Coordinates must be valid JSON array of [lat, lon] pairs.');
      }

      const res = await api.createGeofence({
        name,
        description,
        category,
        coordinates: parsedCoords
      });

      setStatusMsg({
        type: 'success',
        text: `Geofence "${name}" created successfully!`,
        timeNs: res.time_ns
      });
      setName('');
      setDescription('');
      loadGeofences();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Creation failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Geofence Boundary Management</h2>
          <p className="text-sm text-slate-400">Define, validate and enforce spatial polygons for delivery, restricted, and toll zones</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Geofence Form */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-slate-800">
            <Plus className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold text-white text-base">Create Spatial Geofence</h3>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Geofence Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Whitefield IT Corridor"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="delivery_zone">Delivery Zone</option>
                <option value="restricted_zone">Restricted Zone (Breach Alert)</option>
                <option value="toll_zone">Toll Zone</option>
                <option value="customer_area">Customer Area</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Operational purpose or security constraints"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Polygon Coordinates (JSON) *
                </label>
                <span className="text-[11px] text-slate-400">Min 4 closed pts</span>
              </div>
              <textarea
                rows={5}
                required
                value={coordText}
                onChange={(e) => setCoordText(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Format: [[lat1, lon1], [lat2, lon2], ..., [lat1, lon1]]. Must be closed (first point matches last point).
              </span>
            </div>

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
                    Execution: {statusMsg.timeNs} ns
                  </span>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium py-2 px-4 rounded-lg text-sm transition-colors shadow-lg shadow-blue-600/20"
            >
              {loading ? 'Creating Geofence...' : 'Save Geofence Polygon'}
            </button>
          </form>
        </div>

        {/* Geofences List with Category Filter */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-800 gap-3">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-400" />
              <h3 className="font-semibold text-white text-base">Configured Geofences</h3>
              <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">{geofences.length}</span>
            </div>

            {/* Filter */}
            <div className="flex items-center gap-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
              >
                <option value="">All Categories</option>
                <option value="delivery_zone">Delivery Zones</option>
                <option value="restricted_zone">Restricted Zones</option>
                <option value="toll_zone">Toll Zones</option>
                <option value="customer_area">Customer Areas</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[560px] pr-1">
            {geofences.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-sm">
                No geofences found for selected filter.
              </div>
            ) : (
              geofences.map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold text-white text-sm">{g.name}</h4>
                      <p className="text-xs text-slate-400 mt-0.5">{g.description || 'No description provided'}</p>
                    </div>
                    <span
                      className={`text-[11px] uppercase font-semibold px-2 py-0.5 rounded tracking-wider ${
                        g.category === 'restricted_zone'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : g.category === 'delivery_zone'
                          ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                          : g.category === 'toll_zone'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      }`}
                    >
                      {g.category.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
                    <span>Vertices: <span className="font-mono text-slate-300">{g.coordinates.length} points</span></span>
                    <span>Created: <span className="text-slate-400">{g.created_at}</span></span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

