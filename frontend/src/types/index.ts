export interface Geofence {
  id: number;
  name: string;
  description: string;
  category: 'delivery_zone' | 'restricted_zone' | 'toll_zone' | 'customer_area';
  coordinates: [number, number][]; // [latitude, longitude]
  created_at: string;
}

export interface Vehicle {
  id: number;
  vehicle_number: string;
  driver_name: string;
  vehicle_type: string;
  phone_number: string;
  last_latitude?: number | null;
  last_longitude?: number | null;
  last_updated?: string | null;
  created_at: string;
}

export interface AlertRule {
  id: number;
  geofence_id: number;
  vehicle_id?: number | null;
  event_type: 'entry' | 'exit' | 'both';
  created_at: string;
}

export interface Violation {
  id: number;
  vehicle_id: number;
  vehicle_number: string;
  driver_name: string;
  geofence_id: number;
  geofence_name: string;
  category: string;
  event_type: 'entry' | 'exit';
  latitude: number;
  longitude: number;
  timestamp: string;
}

export interface WebSocketAlertPayload {
  event_id: number;
  event_type: 'entry' | 'exit';
  timestamp: string;
  vehicle: {
    id: number;
    vehicle_number: string;
    driver_name: string;
    vehicle_type: string;
  };
  geofence: {
    id: number;
    name: string;
    category: string;
  };
  location: {
    latitude: number;
    longitude: number;
  };
}

