const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080';

export async function fetchWithTime<T>(url: string, options?: RequestInit): Promise<T & { time_ns?: string }> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {})
    }
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `HTTP error ${res.status}`);
  }
  return data;
}

export const api = {
  // Geofences
  getGeofences: (category?: string) => {
    const q = category ? `?category=${encodeURIComponent(category)}` : '';
    return fetchWithTime<{ geofences: any[]; count: number; time_ns: string }>(`/geofences${q}`);
  },
  createGeofence: (payload: { name: string; description: string; category: string; coordinates: [number, number][] }) => {
    return fetchWithTime<{ geofence: any; time_ns: string }>('/geofences', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // Vehicles
  getVehicles: () => {
    return fetchWithTime<{ vehicles: any[]; count: number; time_ns: string }>('/vehicles');
  },
  createVehicle: (payload: { vehicle_number: string; driver_name: string; vehicle_type: string; phone_number: string }) => {
    return fetchWithTime<{ vehicle: any; time_ns: string }>('/vehicles', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // Vehicle Location
  updateVehicleLocation: (payload: { vehicle_id: number; latitude: number; longitude: number }) => {
    return fetchWithTime<{
      message: string;
      vehicle_id: number;
      latitude: number;
      longitude: number;
      occupied_geofences: any[];
      triggered_events: any[];
      time_ns: string;
    }>('/vehicles/location', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  getVehicleLocation: (vehicleId: number) => {
    return fetchWithTime<{ vehicle: any; occupied_geofences: any[]; time_ns: string }>(`/vehicles/location/${vehicleId}`);
  },

  // Alert Rules
  getAlerts: (geofenceId?: number, vehicleId?: number) => {
    const params = new URLSearchParams();
    if (geofenceId) params.append('geofence_id', geofenceId.toString());
    if (vehicleId) params.append('vehicle_id', vehicleId.toString());
    const q = params.toString() ? `?${params.toString()}` : '';
    return fetchWithTime<{ alert_rules: any[]; count: number; time_ns: string }>(`/alerts${q}`);
  },
  configureAlert: (payload: { geofence_id: number; vehicle_id?: number | null; event_type: 'entry' | 'exit' | 'both' }) => {
    return fetchWithTime<{ alert_rule: any; time_ns: string }>('/alerts/configure', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // Violations History
  getViolationsHistory: (filters?: {
    vehicle_id?: number;
    geofence_id?: number;
    start_date?: string;
    end_date?: string;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.vehicle_id) params.append('vehicle_id', filters.vehicle_id.toString());
    if (filters?.geofence_id) params.append('geofence_id', filters.geofence_id.toString());
    if (filters?.start_date) params.append('start_date', filters.start_date);
    if (filters?.end_date) params.append('end_date', filters.end_date);
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const q = params.toString() ? `?${params.toString()}` : '';
    return fetchWithTime<{ violations: any[]; count: number; time_ns: string }>(`/violations/history${q}`);
  }
};

