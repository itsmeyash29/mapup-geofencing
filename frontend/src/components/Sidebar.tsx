import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  MapPin, 
  ShieldAlert, 
  Truck, 
  Sliders, 
  History,
  Activity
} from 'lucide-react';
import { ConnectionStatus } from '../hooks/useWebSocketAlerts';

interface SidebarProps {
  wsConnected: boolean;
  wsStatus?: ConnectionStatus;
}

export const Sidebar: React.FC<SidebarProps> = ({ wsConnected, wsStatus }) => {
  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/tracking', label: 'Live Tracking', icon: MapPin },
    { to: '/geofences', label: 'Geofences', icon: ShieldAlert },
    { to: '/vehicles', label: 'Vehicles', icon: Truck },
    { to: '/alerts', label: 'Alert Rules', icon: Sliders },
    { to: '/violations', label: 'Violation History', icon: History },
  ];

  const currentStatus: ConnectionStatus = wsStatus || (wsConnected ? 'connected' : 'disconnected');

  const statusLabel =
    currentStatus === 'connected'
      ? 'Streaming Live'
      : currentStatus === 'connecting'
      ? 'Connecting...'
      : 'Disconnected';

  const statusColorClass =
    currentStatus === 'connected'
      ? 'text-emerald-400 font-medium'
      : currentStatus === 'connecting'
      ? 'text-amber-400 font-medium animate-pulse'
      : 'text-rose-400 font-medium';

  const badgeColorClass =
    currentStatus === 'connected'
      ? 'bg-emerald-500'
      : currentStatus === 'connecting'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-rose-500';

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between h-screen sticky top-0 shrink-0">
      <div>
        {/* Brand Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-md shadow-blue-500/20">
              M
            </div>
            <div>
              <h1 className="font-semibold text-slate-100 tracking-tight text-base leading-none">MapUp Fleet</h1>
              <span className="text-xs text-slate-400 font-medium">Geofence Guard</span>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="p-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600/15 text-blue-400 border border-blue-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* System Status Footer */}
      <div className="p-4 m-4 rounded-xl bg-slate-950/60 border border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-blue-400" />
            Live Engine
          </span>
          <span className="relative flex h-2 w-2">
            {currentStatus === 'connected' && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            )}
            <span className={`relative inline-flex rounded-full h-2 w-2 ${badgeColorClass}`}></span>
          </span>
        </div>
        <div className="text-xs text-slate-400">
          WebSocket: <span className={statusColorClass}>{statusLabel}</span>
        </div>
        <div className="text-[11px] text-slate-400 mt-1">Region: Bengaluru Core</div>
      </div>
    </aside>
  );
};
