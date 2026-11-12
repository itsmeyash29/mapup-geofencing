import React from 'react';
import { 
  AlertTriangle, 
  CheckCircle2, 
  ArrowRightLeft, 
  X, 
  Clock, 
  MapPin, 
  Truck 
} from 'lucide-react';
import { WebSocketAlertPayload } from '../types';

interface LiveAlertToastProps {
  alert: WebSocketAlertPayload | null;
  onDismiss: () => void;
}

export const LiveAlertToast: React.FC<LiveAlertToastProps> = ({ alert, onDismiss }) => {
  if (!alert) return null;

  const isRestricted = alert.geofence.category === 'restricted_zone';
  const isEntry = alert.event_type === 'entry';

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-md w-full animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div 
        className={`p-4 rounded-xl shadow-2xl border backdrop-blur-md ${
          isRestricted
            ? 'bg-rose-950/90 border-rose-600/50 text-rose-100 shadow-rose-950/50'
            : isEntry
            ? 'bg-blue-950/90 border-blue-600/50 text-blue-100 shadow-blue-950/50'
            : 'bg-slate-900/90 border-slate-700/60 text-slate-100'
        }`}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-2.5">
            {isRestricted ? (
              <div className="p-1.5 rounded-lg bg-rose-600/20 text-rose-400">
                <AlertTriangle className="w-5 h-5 animate-pulse" />
              </div>
            ) : isEntry ? (
              <div className="p-1.5 rounded-lg bg-blue-600/20 text-blue-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : (
              <div className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                <ArrowRightLeft className="w-5 h-5" />
              </div>
            )}
            <div>
              <h4 className="text-sm font-semibold tracking-tight">
                {isRestricted ? 'CRITICAL: Restricted Zone Breach' : `Geofence ${isEntry ? 'Entry' : 'Exit'} Event`}
              </h4>
              <span className="text-xs opacity-75">{alert.timestamp}</span>
            </div>
          </div>
          <button 
            onClick={onDismiss}
            className="text-slate-400 hover:text-white transition-colors p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 pt-3 border-t border-white/10 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 opacity-80">
              <Truck className="w-3.5 h-3.5" /> Vehicle:
            </span>
            <span className="font-semibold">{alert.vehicle.vehicle_number} ({alert.vehicle.driver_name})</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 opacity-80">
              <MapPin className="w-3.5 h-3.5" /> Zone:
            </span>
            <span className="font-medium">{alert.geofence.name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 opacity-80">
              <Clock className="w-3.5 h-3.5" /> Coordinates:
            </span>
            <span className="font-mono text-[11px] opacity-90">
              {alert.location.latitude.toFixed(4)}, {alert.location.longitude.toFixed(4)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

