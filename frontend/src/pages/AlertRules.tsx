import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { AlertRule, Geofence, Vehicle } from '../types';
import { Sliders, Plus, CheckCircle2, AlertCircle, ShieldAlert, Truck, ArrowRightLeft } from 'lucide-react';

export const AlertRules: React.FC = () => {
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [geofences, setGeofences] = useState<Geofence[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  
  const [selectedGeofenceId, setSelectedGeofenceId] = useState<number | ''>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('all');
  const [eventType, setEventType] = useState<'entry' | 'exit' | 'both'>('entry');
  
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string; timeNs?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [rRes, gRes, vRes] = await Promise.all([
        api.getAlerts(),
        api.getGeofences(),
        api.getVehicles()
      ]);
      setRules(rRes.alert_rules || []);
      setGeofences(gRes.geofences || []);
      setVehicles(vRes.vehicles || []);
      if (gRes.geofences?.length > 0 && selectedGeofenceId === '') {
        setSelectedGeofenceId(gRes.geofences[0].id);
      }
    } catch (e: any) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConfigure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedGeofenceId === '') return;
    setStatusMsg(null);
    setSubmitting(true);

    try {
      const res = await api.configureAlert({
        geofence_id: Number(selectedGeofenceId),
        vehicle_id: selectedVehicleId === 'all' ? null : Number(selectedVehicleId),
        event_type: eventType
      });

      setStatusMsg({
        type: 'success',
        text: 'Alert trigger rule successfully configured and active!',
        timeNs: res.time_ns
      });
      loadData();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Configuration failed' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-white">Alert Rules & Triggers</h2>
        <p className="text-sm text-slate-400">Configure entry and exit triggers to broadcast real-time WebSocket alerts</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Configure Rule Form */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-slate-800">
            <Plus className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold text-white text-base">New Trigger Rule</h3>
          </div>

          <form onSubmit={handleConfigure} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Target Geofence *
              </label>
              <select
                value={selectedGeofenceId}
                onChange={(e) => setSelectedGeofenceId(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {geofences.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Vehicle Scope
              </label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="all">⚡ All Vehicles (Fleet-wide)</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicle_number} — {v.driver_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Trigger Event Type *
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="entry">Entry Only (When vehicle enters polygon)</option>
                <option value="exit">Exit Only (When vehicle leaves polygon)</option>
                <option value="both">Both (Entry & Exit events)</option>
              </select>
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
              disabled={submitting}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium py-2 px-4 rounded-lg text-sm transition-colors shadow-lg shadow-blue-600/20"
            >
              {submitting ? 'Activating...' : 'Activate Alert Rule'}
            </button>
          </form>
        </div>

        {/* Configured Rules List */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-blue-400" />
              <h3 className="font-semibold text-white text-base">Configured Alert Rules</h3>
              <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">{rules.length}</span>
            </div>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[500px] pr-1">
            {rules.map((rule) => {
              const g = geofences.find((geo) => geo.id === rule.geofence_id);
              const v = rule.vehicle_id ? vehicles.find((veh) => veh.id === rule.vehicle_id) : null;

              return (
                <div
                  key={rule.id}
                  className="p-4 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-blue-400" />
                      <span className="font-semibold text-white text-sm">
                        {g ? g.name : `Geofence #${rule.geofence_id}`}
                      </span>
                      {g && (
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                          {g.category}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-2">
                      <Truck className="w-3.5 h-3.5 text-slate-500" />
                      Scope: <span className="text-slate-300 font-medium">
                        {v ? `${v.vehicle_number} (${v.driver_name})` : 'All Fleet Vehicles'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1 text-xs uppercase font-bold px-2.5 py-1 rounded-full ${
                        rule.event_type === 'both'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                          : rule.event_type === 'entry'
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      {rule.event_type}
                    </span>
                    <div className="text-[10px] text-slate-500 mt-1 font-mono">{rule.created_at}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

