import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Violation, Vehicle, Geofence } from '../types';
import { History, Filter, AlertTriangle, ArrowRightLeft, Calendar, FileText } from 'lucide-react';

export const ViolationHistory: React.FC = () => {
  const [violations, setViolations] = useState<Violation[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [geofences, setGeofences] = useState<Geofence[]>([]);

  const [filterVehicleId, setFilterVehicleId] = useState<string>('');
  const [filterGeofenceId, setFilterGeofenceId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [limit, setLimit] = useState<number>(50);
  const [queryTimeNs, setQueryTimeNs] = useState<string>('');

  const loadViolations = async () => {
    try {
      const res = await api.getViolationsHistory({
        vehicle_id: filterVehicleId ? Number(filterVehicleId) : undefined,
        geofence_id: filterGeofenceId ? Number(filterGeofenceId) : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        limit
      });
      setViolations(res.violations || []);
      setQueryTimeNs(res.time_ns || '');
    } catch (e: any) {
      console.error(e);
    }
  };

  useEffect(() => {
    async function loadMeta() {
      try {
        const [vRes, gRes] = await Promise.all([api.getVehicles(), api.getGeofences()]);
        setVehicles(vRes.vehicles || []);
        setGeofences(gRes.geofences || []);
      } catch (e) {
        console.error(e);
      }
    }
    loadMeta();
  }, []);

  useEffect(() => {
    loadViolations();
  }, [filterVehicleId, filterGeofenceId, startDate, endDate, limit]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Spatial Violation & Entry Audit</h2>
          <p className="text-sm text-slate-400">Chronological ledger of geofence entry and exit events with spatial coordinates</p>
        </div>
        {queryTimeNs && (
          <div className="text-xs bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-slate-400 font-mono">
            DB Scan: {queryTimeNs} ns ({(Number(queryTimeNs) / 1000000).toFixed(2)} ms)
          </div>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Filter className="w-4 h-4 text-blue-400" />
          Filter Telematics Audit Log
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Vehicle */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Vehicle</label>
            <select
              value={filterVehicleId}
              onChange={(e) => setFilterVehicleId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicle_number}
                </option>
              ))}
            </select>
          </div>

          {/* Geofence */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Geofence</label>
            <select
              value={filterGeofenceId}
              onChange={(e) => setFilterGeofenceId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="">All Geofences</option>
              {geofences.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {/* Start Date */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Limit */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Row Limit</label>
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value={10}>10 records</option>
              <option value={25}>25 records</option>
              <option value={50}>50 records</option>
              <option value={100}>100 records</option>
            </select>
          </div>
        </div>
      </div>

      {/* Violations Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold text-white text-base">Recorded Breach & Access Events</h3>
            <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">{violations.length}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/50 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Event Type</th>
                <th className="px-4 py-3">Vehicle / Driver</th>
                <th className="px-4 py-3">Geofence Zone</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">GPS Latitude / Longitude</th>
                <th className="px-4 py-3">Timestamp (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {violations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500 italic">
                    No violation history matching the specified filter criteria.
                  </td>
                </tr>
              ) : (
                violations.map((v) => {
                  const isRestricted = v.category === 'restricted_zone';
                  const isEntry = v.event_type === 'entry';

                  return (
                    <tr key={v.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider ${
                            isRestricted
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              : isEntry
                              ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              : 'bg-slate-700/50 text-slate-300 border border-slate-600/30'
                          }`}
                        >
                          {isRestricted ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          )}
                          {v.event_type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-white block">{v.vehicle_number}</span>
                        <span className="text-xs text-slate-400">{v.driver_name}</span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-200">{v.geofence_name}</td>
                      <td className="px-4 py-3">
                        <span className="text-xs capitalize font-medium text-slate-400">
                          {v.category.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-300">
                        {v.latitude.toFixed(5)}, {v.longitude.toFixed(5)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-400">{v.timestamp}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

