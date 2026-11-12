import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { LiveAlertToast } from './components/LiveAlertToast';
import { Overview } from './pages/Overview';
import { LiveTracking } from './pages/LiveTracking';
import { GeofenceManagement } from './pages/GeofenceManagement';
import { VehicleManagement } from './pages/VehicleManagement';
import { AlertRules } from './pages/AlertRules';
import { ViolationHistory } from './pages/ViolationHistory';
import { useWebSocketAlerts } from './hooks/useWebSocketAlerts';
import { WebSocketAlertPayload } from './types';

export function App() {
  const [activeToast, setActiveToast] = useState<WebSocketAlertPayload | null>(null);

  const { alerts, isConnected, status } = useWebSocketAlerts((newAlert) => {
    setActiveToast(newAlert);
  });

  return (
    <BrowserRouter>
      <div className="flex min-h-screen bg-slate-950 text-slate-100 font-sans">
        {/* Navigation Sidebar */}
        <Sidebar wsConnected={isConnected} wsStatus={status} />

        {/* Main Content Area */}
        <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto overflow-y-auto">
          <Routes>
            <Route path="/" element={<Overview realtimeAlerts={alerts} />} />
            <Route path="/tracking" element={<LiveTracking />} />
            <Route path="/geofences" element={<GeofenceManagement />} />
            <Route path="/vehicles" element={<VehicleManagement />} />
            <Route path="/alerts" element={<AlertRules />} />
            <Route path="/violations" element={<ViolationHistory />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        {/* Global Live Alert Toast */}
        <LiveAlertToast 
          alert={activeToast} 
          onDismiss={() => setActiveToast(null)} 
        />
      </div>
    </BrowserRouter>
  );
}

export default App;
