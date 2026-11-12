import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Vehicle } from '../types';
import { Truck, Plus, CheckCircle2, AlertCircle, Phone, User, Hash } from 'lucide-react';

export const VehicleManagement: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [vehicleType, setVehicleType] = useState('Delivery Van');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string; timeNs?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadVehicles = async () => {
    try {
      const res = await api.getVehicles();
      setVehicles(res.vehicles || []);
    } catch (e: any) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setSubmitting(true);

    try {
      const res = await api.createVehicle({
        vehicle_number: vehicleNumber.toUpperCase().trim(),
        driver_name: driverName.trim(),
        vehicle_type: vehicleType,
        phone_number: phoneNumber.trim()
      });

      setStatusMsg({
        type: 'success',
        text: `Vehicle "${vehicleNumber}" registered into fleet inventory!`,
        timeNs: res.time_ns
      });
      setVehicleNumber('');
      setDriverName('');
      setPhoneNumber('');
      loadVehicles();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Registration failed' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-white">Fleet Vehicle Registry</h2>
        <p className="text-sm text-slate-400">Onboard vehicles, assign driver operators, and inspect telemetry</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Registration Form */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-slate-800">
            <Plus className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold text-white text-base">Register Vehicle</h3>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Vehicle Number Plate *
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="e.g. KA-01-EQ-9922"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 uppercase font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Driver Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="e.g. Ramesh Verma"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Vehicle Type *
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="Delivery Van">Delivery Van</option>
                <option value="Heavy Truck">Heavy Truck</option>
                <option value="Electric Cargo">Electric Cargo</option>
                <option value="Express Courier">Express Courier</option>
                <option value="Refrigerated Van">Refrigerated Van</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Phone Number *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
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
              {submitting ? 'Registering...' : 'Register Vehicle'}
            </button>
          </form>
        </div>

        {/* Vehicles Table */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-blue-400" />
              <h3 className="font-semibold text-white text-base">Registered Fleet Units</h3>
              <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">{vehicles.length}</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/50 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Last Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-semibold text-white font-mono">{v.vehicle_number}</td>
                    <td className="px-4 py-3">{v.driver_name}</td>
                    <td className="px-4 py-3 text-slate-400">{v.vehicle_type}</td>
                    <td className="px-4 py-3 text-slate-400 font-mono text-xs">{v.phone_number}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {v.last_latitude != null && v.last_longitude != null ? (
                        <span className="text-emerald-400">
                          {v.last_latitude.toFixed(4)}, {v.last_longitude.toFixed(4)}
                        </span>
                      ) : (
                        <span className="text-slate-500 italic">No GPS signal</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

