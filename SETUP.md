# MapUp Geofencing & Alert System — Setup & Testing Guide

This guide covers every step needed to run, test, and demonstrate the application locally and via Docker Compose.

---

## 1. Prerequisites

Install all of the following before proceeding:

| Tool | Required Version | Purpose |
|---|---|---|
| **Git** | Any recent version | Clone the repository |
| **Go** | 1.22.4 or later | Build and run the Go backend |
| **Node.js** | 20.x or later | Run the React/Vite frontend |
| **npm** | Bundled with Node.js | Install frontend dependencies |
| **Docker Desktop** | Latest (includes Compose v2) | Containerised deployment |

> **Go dependencies**: `go run main.go` automatically resolves and downloads required Go modules on first run. On slow or restricted networks, run `go mod download` inside the `backend/` directory before starting the server.

---

## 2. Running Locally

Open **two separate terminals** — one for the backend and one for the frontend.

### Terminal 1 — Go Backend

```bash
cd backend
go run main.go
```

What happens on startup:
- SQLite database file `backend/geofencing.db` is initialized automatically.
- Tables (`geofences`, `vehicles`, `vehicle_locations`, `alert_rules`, `violations`) are migrated.
- Fresh seed data for Bengaluru (3 geofences, 3 vehicles, 3 alert rules) is inserted once.
- HTTP and WebSocket server starts listening on **http://localhost:8080**.

To verify the backend is active:

```bash
curl http://localhost:8080/health
```

Expected response:

```json
{
  "service": "mapup-geofencing-api",
  "status": "healthy",
  "time_ns": "0"
}
```

> **Note on `time_ns`**: Every API response — success or error — includes `"time_ns"` as a string measuring the handler execution latency in nanoseconds.

### Terminal 2 — React Frontend

```bash
cd frontend
npm install
npm run dev
```

Open your browser at **http://localhost:5173**.

**Environment Variables**: The frontend reads `VITE_API_URL` and `VITE_WS_URL`. When unconfigured, it automatically falls back to `http://localhost:8080` (REST) and `ws://localhost:8080/ws/alerts` (WebSocket), requiring no `.env` setup for local development. To override, copy `frontend/.env.example` to `frontend/.env.local`.

---

## 3. Running with Docker Compose

Docker Compose coordinates both the Go backend and React frontend services, backed by a persistent named volume for SQLite.

```bash
# Build container images and start both services in the background
docker compose up --build -d

# Check running status of both containers
docker compose ps

# Follow backend service logs in real time (Ctrl+C to exit)
docker compose logs -f backend

# Follow frontend service logs in real time (Ctrl+C to exit)
docker compose logs -f frontend

# Stop and remove containers and networks (preserves persistent SQLite volume)
docker compose down

# Stop and remove containers, networks, and delete the persistent SQLite volume
docker compose down -v
```

| Service | Host URL | Container Port Mapping |
|---|---|---|
| Frontend Dashboard | http://localhost:5173 | `5173:80` (Nginx) |
| Backend REST API | http://localhost:8080 | `8080:8080` |
| Real-Time WebSocket Feed | ws://localhost:8080/ws/alerts | `8080:8080` |

**SQLite Persistence**: The database is persisted in the Docker named volume `sqlite_data` mounted at `/data/geofencing.db` inside the backend container. Data persists across container restarts and standard `docker compose down`.

**Remote Server Build Configuration**: Because Vite inlines `import.meta.env.VITE_*` variables at **build time**, pass your server's public IP or hostname via `--build-arg` when building images for remote hosting:

```bash
docker compose build \
  --build-arg VITE_API_URL=http://<SERVER_IP>:8080 \
  --build-arg VITE_WS_URL=ws://<SERVER_IP>:8080/ws/alerts

docker compose up -d
```

---

## 4. API Reference & Testing (9 Core REST Endpoints + Health Check)

All 9 mandatory REST endpoints plus the `/health` check are documented below with verified request and response structures.

> **Windows PowerShell Users**: Windows PowerShell aliases `curl` to `Invoke-WebRequest`. Use `curl.exe` to run standard curl syntax, or pass JSON payloads using PowerShell variables:
> ```powershell
> $body = '{"vehicle_id": 2, "latitude": 12.9530, "longitude": 77.6600}'
> curl.exe -s -X POST http://localhost:8080/vehicles/location `
>   -H "Content-Type: application/json" -d $body
> ```

---

### Endpoint: GET /health

Service liveness check. Returns immediate status without database query overhead.

```bash
curl http://localhost:8080/health
```

```json
{
  "service": "mapup-geofencing-api",
  "status": "healthy",
  "time_ns": "0"
}
```

---

### Endpoint 1: POST /geofences

Creates a new polygonal geofence.

**Validation Rules Enforced**:
- `category` must be one of: `delivery_zone`, `restricted_zone`, `toll_zone`, `customer_area`.
- `coordinates` must contain at least 4 coordinate pairs `[latitude, longitude]`.
- Latitude must be between -90 and 90; longitude between -180 and 180.
- Polygon must be **closed** (first coordinate equals last coordinate).

```bash
curl -X POST http://localhost:8080/geofences \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Kanteerava Security Zone",
    "description": "High-security restricted perimeter",
    "category": "restricted_zone",
    "coordinates": [
      [12.9680, 77.5900],
      [12.9750, 77.5900],
      [12.9750, 77.6000],
      [12.9680, 77.6000],
      [12.9680, 77.5900]
    ]
  }'
```

```json
{
  "geofence": {
    "id": 4,
    "name": "Kanteerava Security Zone",
    "description": "High-security restricted perimeter",
    "category": "restricted_zone",
    "coordinates": [
      [12.9680, 77.5900],
      [12.9750, 77.5900],
      [12.9750, 77.6000],
      [12.9680, 77.6000],
      [12.9680, 77.5900]
    ],
    "created_at": "2026-11-12T08:00:00Z"
  },
  "time_ns": "1842300"
}
```

---

### Endpoint 2: GET /geofences

Retrieves registered geofences. Supports optional filtering by `category`.

```bash
# List all geofences
curl http://localhost:8080/geofences

# Filter by category
curl "http://localhost:8080/geofences?category=restricted_zone"
```

```json
{
  "count": 3,
  "geofences": [
    {
      "id": 1,
      "name": "Electronic City Logistics Hub",
      "description": "Primary fulfillment hub for tech corridor deliveries",
      "category": "delivery_zone",
      "coordinates": [
        [12.8390, 77.6710],
        [12.8550, 77.6710],
        [12.8550, 77.6950],
        [12.8390, 77.6950],
        [12.8390, 77.6710]
      ],
      "created_at": "2026-11-11T13:11:07Z"
    }
  ],
  "time_ns": "504500"
}
```

---

### Endpoint 3: POST /vehicles

Registers a new fleet vehicle. `vehicle_number` is unique.

```bash
curl -X POST http://localhost:8080/vehicles \
  -H "Content-Type: application/json" \
  -d '{
    "vehicle_number": "KA-09-ZZ-1234",
    "driver_name": "Vikram Seth",
    "vehicle_type": "Express Courier",
    "phone_number": "+91 98765 00112"
  }'
```

```json
{
  "vehicle": {
    "id": 4,
    "vehicle_number": "KA-09-ZZ-1234",
    "driver_name": "Vikram Seth",
    "vehicle_type": "Express Courier",
    "phone_number": "+91 98765 00112",
    "created_at": "2026-11-12T08:00:00Z"
  },
  "time_ns": "1503200"
}
```

---

### Endpoint 4: GET /vehicles

Lists all registered fleet vehicles along with their latest reported coordinates and timestamps.

```bash
curl http://localhost:8080/vehicles
```

```json
{
  "count": 3,
  "vehicles": [
    {
      "id": 1,
      "vehicle_number": "KA-01-MJ-5021",
      "driver_name": "Rajesh Kumar",
      "vehicle_type": "Heavy Truck",
      "phone_number": "+91 98450 11223",
      "last_latitude": 12.8450,
      "last_longitude": 77.6780,
      "last_updated": "2026-11-11T13:11:07Z",
      "created_at": "2026-11-11T13:11:07Z"
    }
  ],
  "time_ns": "2621500"
}
```

---

### Endpoint 5: POST /vehicles/location

Updates vehicle position, records telematics breadcrumbs, evaluates spatial occupancy via Ray Casting, triggers entry/exit events, and broadcasts WebSocket alerts asynchronously.

**Event Generation Logic**:
1. Previous vehicle coordinates are retrieved from the database.
2. The Ray Casting algorithm checks new coordinates against all active polygons.
3. State transitions are identified:
   - `outside → inside`: generates **entry** event.
   - `inside → outside`: generates **exit** event.
4. Matching configured alert rules (and all `restricted_zone` entries) are logged to `violations` and broadcast via WebSocket.

#### Case A — Move vehicle outside all geofences (resets boundary state):

```bash
curl -X POST http://localhost:8080/vehicles/location \
  -H "Content-Type: application/json" \
  -d '{"vehicle_id": 2, "latitude": 12.9200, "longitude": 77.6200}'
```

```json
{
  "latitude": 12.9200,
  "longitude": 77.6200,
  "message": "Location updated successfully",
  "occupied_geofences": null,
  "time_ns": "10234100",
  "triggered_events": null,
  "vehicle_id": 2
}
```

#### Case B — Move vehicle inside HAL Airport Security Perimeter (restricted zone):

```bash
curl -X POST http://localhost:8080/vehicles/location \
  -H "Content-Type: application/json" \
  -d '{"vehicle_id": 2, "latitude": 12.9530, "longitude": 77.6600}'
```

```json
{
  "latitude": 12.9530,
  "longitude": 77.6600,
  "message": "Location updated successfully",
  "occupied_geofences": [
    {
      "id": 2,
      "name": "HAL Airport Security Perimeter",
      "description": "High security zone. Unauthorized commercial fleet entry prohibited.",
      "category": "restricted_zone",
      "coordinates": [
        [12.9450, 77.6550],
        [12.9620, 77.6550],
        [12.9620, 77.6850],
        [12.9450, 77.6850],
        [12.9450, 77.6550]
      ],
      "created_at": "2026-11-11T13:11:07Z"
    }
  ],
  "time_ns": "12904200",
  "triggered_events": [
    {
      "id": 1,
      "vehicle_id": 2,
      "vehicle_number": "KA-03-AB-8819",
      "driver_name": "Suresh Gowda",
      "geofence_id": 2,
      "geofence_name": "HAL Airport Security Perimeter",
      "category": "restricted_zone",
      "event_type": "entry",
      "latitude": 12.9530,
      "longitude": 77.6600,
      "timestamp": "2026-11-12 08:00:00"
    }
  ],
  "vehicle_id": 2
}
```

#### Case C — Move vehicle back outside (triggers exit event):

```bash
curl -X POST http://localhost:8080/vehicles/location \
  -H "Content-Type: application/json" \
  -d '{"vehicle_id": 2, "latitude": 12.9200, "longitude": 77.6200}'
```

The response includes `event_type: "exit"` in `triggered_events` and broadcasts the exit alert via WebSocket.

---

### Endpoint 6: GET /vehicles/location/:vehicle_id

Retrieves current telematics, driver profile, and list of currently occupied geofences for a vehicle.

```bash
curl http://localhost:8080/vehicles/location/2
```

```json
{
  "occupied_geofences": [],
  "time_ns": "1053700",
  "vehicle": {
    "id": 2,
    "vehicle_number": "KA-03-AB-8819",
    "driver_name": "Suresh Gowda",
    "vehicle_type": "Delivery Van",
    "phone_number": "+91 98451 44556",
    "last_latitude": 12.9200,
    "last_longitude": 77.6200,
    "last_updated": "2026-11-12T08:00:00Z",
    "created_at": "2026-11-11T13:11:07Z"
  }
}
```

---

### Endpoint 7: POST /alerts/configure

Configures a custom entry/exit alert rule.

**Parameters**:
- `geofence_id`: Must reference an existing geofence (retrieve via `GET /geofences`).
- `vehicle_id`: Target vehicle ID, or `null` to apply fleet-wide to all vehicles.
- `event_type`: `"entry"`, `"exit"`, or `"both"`.

```bash
curl -X POST http://localhost:8080/alerts/configure \
  -H "Content-Type: application/json" \
  -d '{"geofence_id": 1, "vehicle_id": null, "event_type": "both"}'
```

```json
{
  "alert_rule": {
    "id": 4,
    "geofence_id": 1,
    "vehicle_id": null,
    "event_type": "both",
    "created_at": "2026-11-12T08:00:00Z"
  },
  "time_ns": "1842000"
}
```

---

### Endpoint 8: GET /alerts

Returns active alert rules. Supports filtering by `geofence_id` and `vehicle_id`.

```bash
# All alert rules
curl http://localhost:8080/alerts

# Filter by geofence ID
curl "http://localhost:8080/alerts?geofence_id=1"

# Filter matching vehicle ID (includes fleet-wide rules where vehicle_id is null)
curl "http://localhost:8080/alerts?vehicle_id=1"
```

```json
{
  "alert_rules": [
    {
      "id": 1,
      "geofence_id": 2,
      "vehicle_id": null,
      "event_type": "entry",
      "created_at": "2026-11-11T13:11:07Z"
    },
    {
      "id": 2,
      "geofence_id": 1,
      "vehicle_id": 1,
      "event_type": "both",
      "created_at": "2026-11-11T13:11:07Z"
    }
  ],
  "count": 2,
  "time_ns": "522900"
}
```

---

### Endpoint 9: GET /violations/history

Queries the permanent event log for boundary crossings matching configured alert rules or restricted zone entries.

**Query Filter Parameters**:
- `vehicle_id` (integer): Filter by vehicle.
- `geofence_id` (integer): Filter by geofence.
- `start_date` (string, `YYYY-MM-DD HH:MM:SS`): Earliest timestamp.
- `end_date` (string, `YYYY-MM-DD HH:MM:SS`): Latest timestamp.
- `limit` (integer, default: 100): Maximum rows to return.

```bash
# Most recent 10 violations
curl "http://localhost:8080/violations/history?limit=10"

# Violations for vehicle 2
curl "http://localhost:8080/violations/history?vehicle_id=2"
```

```json
{
  "count": 2,
  "time_ns": "530800",
  "violations": [
    {
      "id": 2,
      "vehicle_id": 2,
      "vehicle_number": "KA-03-AB-8819",
      "driver_name": "Suresh Gowda",
      "geofence_id": 2,
      "geofence_name": "HAL Airport Security Perimeter",
      "category": "restricted_zone",
      "event_type": "exit",
      "latitude": 12.9200,
      "longitude": 77.6200,
      "timestamp": "2026-11-12 08:00:30"
    },
    {
      "id": 1,
      "vehicle_id": 2,
      "vehicle_number": "KA-03-AB-8819",
      "driver_name": "Suresh Gowda",
      "geofence_id": 2,
      "geofence_name": "HAL Airport Security Perimeter",
      "category": "restricted_zone",
      "event_type": "entry",
      "latitude": 12.9530,
      "longitude": 77.6600,
      "timestamp": "2026-11-12 08:00:00"
    }
  ]
}
```

---

### WebSocket Stream: ws://localhost:8080/ws/alerts

Asynchronous real-time alert delivery channel. Connect using any standard WebSocket client:

```javascript
// Test via browser DevTools console
const socket = new WebSocket('ws://localhost:8080/ws/alerts');
socket.onopen = () => console.log('Connected to alert feed');
socket.onmessage = (event) => console.log('Live Alert:', JSON.parse(event.data));
```

WebSocket payload schema:

```json
{
  "event_id": 1,
  "event_type": "entry",
  "timestamp": "2026-11-12 08:00:00",
  "vehicle": {
    "id": 2,
    "vehicle_number": "KA-03-AB-8819",
    "driver_name": "Suresh Gowda",
    "vehicle_type": "Delivery Van"
  },
  "geofence": {
    "id": 2,
    "name": "HAL Airport Security Perimeter",
    "category": "restricted_zone"
  },
  "location": {
    "latitude": 12.9530,
    "longitude": 77.6600
  }
}
```

---

## 5. Frontend Usage Guide

Launch the UI at **http://localhost:5173**.

### Sidebar Navigation

| Section | Route | Description |
|---|---|---|
| **Overview** | `/` | Operational KPI metrics, live map view, real-time alert activity feed, vehicle registry summary |
| **Live Tracking** | `/tracking` | Interactive Leaflet map displaying active geofence polygons, vehicle markers, and coordinate dispatch form |
| **Geofences** | `/geofences` | Boundary creation form with category filtering and interactive polygon list |
| **Vehicles** | `/vehicles` | Vehicle registration form and fleet table showing driver names and telematics status |
| **Alert Rules** | `/alerts` | Alert rule configuration panel for entry, exit, or bidirectional trigger settings |
| **Violation History** | `/violations` | Filterable audit table for spatial security breaches with vehicle, geofence, and date filters |

### WebSocket Status Indicator

The persistent sidebar footer provides a three-state **Live Engine** connection status badge:

| Indicator State | UI Appearance | Description |
|---|---|---|
| **Connecting...** | Amber badge (pulsing) | Handshake or reconnection in progress |
| **Streaming Live** | Green badge (pinging dot) | Connected to backend WebSocket hub; live alerts streaming |
| **Disconnected** | Red badge | Socket disconnected; automatic reconnect attempts every 3 seconds |

### Live Alert Notifications

When a vehicle breaches or exits a monitored geofence:
1. A **toast notification** pops up at the bottom-right corner displaying the event type, vehicle number, driver name, geofence name, and category.
2. The event is simultaneously prepended to the **Live Alerts Stream** on the Overview dashboard.
3. The event is permanently indexed into the **Violation History** page.

---

## 6. Architecture Overview

```
┌────────────────────────────────────────────────────────┐
│          React + Vite + TypeScript Dashboard           │
│  Overview │ Live Tracking │ Geofences │ Violations     │
│  React Leaflet (OpenStreetMap) + Lucide Icons          │
└───────────────────┬────────────────────────────────────┘
                    │ HTTP REST           ▲ WebSocket Alerts
                    ▼                    │ ws://localhost:8080/ws/alerts
┌────────────────────────────────────────────────────────┐
│              Go 1.22+ / Gin Web Framework              │
│  ExecutionTimeMiddleware → time_ns on every response   │
│  CORS Middleware (Access-Control-Allow-Origin: *)      │
└───────────┬────────────────────────────┬───────────────┘
            │                            │
            ▼                            ▼
┌───────────────────┐        ┌───────────────────────────┐
│   Ray Casting     │        │   Gorilla WebSocket Hub   │
│   Point-in-Polygon│        │   Concurrent broadcast    │
│   Algorithm       │        │   Non-blocking HTTP path  │
└───────────┬───────┘        └───────────┬───────────────┘
            │                            │
            └─────────────┬──────────────┘
                          ▼
            ┌────────────────────────────┐
            │   SQLite (modernc/sqlite)  │
            │   Pure Go, CGO-free        │
            │   5 Tables · 4 Indexes     │
            └────────────────────────────┘
```

**Key Architectural Decisions**:
- **CGO-Free SQLite (`modernc.org/sqlite`)**: Pure Go SQLite implementation allows static cross-compilation without C compiler dependencies, enabling clean Alpine container images.
- **Asynchronous WebSocket Hub**: The hub handles concurrent client connections on a dedicated goroutine. Alert payloads are pushed to a buffered channel (`cap=100`), ensuring broadcasting never blocks API HTTP responses.
- **Ray Casting Point-in-Polygon**: Ray Casting computes boundary crossings along the longitude axis with zero external GIS dependencies.
- **Nanosecond Latency Tracing (`time_ns`)**: Middleware measures request execution time using Go's `time` package and injects `time_ns` into every response envelope.

---

## 7. Database Schema & Indexes

SQLite tables and indexes created by `backend/main.go`:

### 1. `geofences`
Stores geographical boundaries with serialized coordinate arrays.
```sql
CREATE TABLE IF NOT EXISTS geofences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL,  -- delivery_zone, restricted_zone, toll_zone, customer_area
    coordinates TEXT NOT NULL, -- JSON string: [[lat, lon], ...]
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2. `vehicles`
Stores registered fleet vehicles and last known coordinates.
```sql
CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_number TEXT UNIQUE NOT NULL,
    driver_name TEXT NOT NULL,
    vehicle_type TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    last_latitude REAL,
    last_longitude REAL,
    last_updated DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 3. `vehicle_locations`
Breadcrumb history of all reported vehicle positions.
```sql
CREATE TABLE IF NOT EXISTS vehicle_locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(vehicle_id) REFERENCES vehicles(id)
);
CREATE INDEX IF NOT EXISTS idx_locations_vehicle ON vehicle_locations(vehicle_id);
```

### 4. `alert_rules`
Configured threshold rules for geofence breaches.
```sql
CREATE TABLE IF NOT EXISTS alert_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    geofence_id INTEGER NOT NULL,
    vehicle_id INTEGER, -- NULL indicates rule applies fleet-wide
    event_type TEXT NOT NULL, -- entry, exit, or both
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(geofence_id) REFERENCES geofences(id),
    FOREIGN KEY(vehicle_id) REFERENCES vehicles(id)
);
```

### 5. `violations`
Permanent audit log of triggered entry/exit alerts.
```sql
CREATE TABLE IF NOT EXISTS violations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL,
    geofence_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(vehicle_id) REFERENCES vehicles(id),
    FOREIGN KEY(geofence_id) REFERENCES geofences(id)
);
CREATE INDEX IF NOT EXISTS idx_violations_vehicle ON violations(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_violations_geofence ON violations(geofence_id);
CREATE INDEX IF NOT EXISTS idx_violations_timestamp ON violations(timestamp);
```

---

## 8. End-to-End Interview Demo Workflow

Follow these 8 steps to demonstrate the complete functional life cycle during an interview:

### Step 1 — Register a New Vehicle

```bash
curl -X POST http://localhost:8080/vehicles \
  -H "Content-Type: application/json" \
  -d '{"vehicle_number":"KA-09-ZZ-1234","driver_name":"Vikram Seth","vehicle_type":"Express Courier","phone_number":"+91 98765 00112"}'
```
*Note the returned `id` (e.g. `4`).*

### Step 2 — Create a Restricted Geofence

```bash
curl -X POST http://localhost:8080/geofences \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Kanteerava Security Zone",
    "description": "High-security restricted perimeter",
    "category": "restricted_zone",
    "coordinates": [
      [12.9680, 77.5900],
      [12.9750, 77.5900],
      [12.9750, 77.6000],
      [12.9680, 77.6000],
      [12.9680, 77.5900]
    ]
  }'
```
*Note the returned geofence `id` (e.g. `4`).*

### Step 3 — Configure an Alert Rule

```bash
curl -X POST http://localhost:8080/alerts/configure \
  -H "Content-Type: application/json" \
  -d '{"geofence_id": 4, "vehicle_id": null, "event_type": "both"}'
```

### Step 4 — Send Outside Location Ping (No Alert)

```bash
curl -X POST http://localhost:8080/vehicles/location \
  -H "Content-Type: application/json" \
  -d '{"vehicle_id": 4, "latitude": 12.9000, "longitude": 77.5500}'
```
*Response shows `"triggered_events": null`.*

### Step 5 — Send Inside Location Ping (Triggers Entry Alert)

Send coordinates inside the Kanteerava perimeter (`12.9710, 77.5950`):

```bash
curl -X POST http://localhost:8080/vehicles/location \
  -H "Content-Type: application/json" \
  -d '{"vehicle_id": 4, "latitude": 12.9710, "longitude": 77.5950}'
```
*Response returns an `entry` event in `triggered_events`.*

### Step 6 — Verify Real-Time WebSocket Toast in Frontend

In the browser at **http://localhost:5173**:
- Toast notification pops up in the bottom-right corner.
- Live alerts stream updates immediately.
- Sidebar shows green **Streaming Live** indicator.

### Step 7 — Inspect Violation History

```bash
curl "http://localhost:8080/violations/history?vehicle_id=4"
```
*The entry breach is permanently recorded with coordinates and timestamp.*

### Step 8 — Move Vehicle Outside (Triggers Exit Alert)

```bash
curl -X POST http://localhost:8080/vehicles/location \
  -H "Content-Type: application/json" \
  -d '{"vehicle_id": 4, "latitude": 12.9000, "longitude": 77.5500}'
```
*An `exit` event is generated and broadcast live to the dashboard.*

---

## 9. Submission Verification Checklist

- [x] All 9 core REST API endpoints and `/health` check implemented and responding with correct HTTP status codes.
- [x] `time_ns` returned in every API response (success and error envelopes).
- [x] Pure Go SQLite (`modernc.org/sqlite`) persistence without external database servers.
- [x] Ray Casting point-in-polygon algorithm with boundary and range validation.
- [x] Gorilla WebSocket broadcast hub streaming alerts asynchronously.
- [x] Automatic frontend WebSocket reconnection with accurate connection status.
- [x] Fleet dashboard with interactive Leaflet map, geofence polygons, and toast alerts.
- [x] Multi-stage Dockerfiles for backend and frontend with Docker Compose volume persistence.
- [x] `vercel.json` SPA rewrite configuration for Vercel deployment.
- [x] Seed dataset: 3 Bengaluru geofences, 3 vehicles, and 3 alert rules populated on fresh start.
