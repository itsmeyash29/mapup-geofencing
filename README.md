# MapUp Geofencing & Real-Time Vehicle Alert System

A production-grade full-stack geospatial fleet management system built for the MapUp technical hiring assessment. The system tracks vehicle coordinates against polygonal geofences in real time, computes boundary entries and exits using the Ray Casting algorithm, evaluates configurable alert rules, and streams instant notifications to connected dashboards via Gorilla WebSockets.

> **Complete setup, API testing, and demo instructions → [SETUP.md](./SETUP.md)**

---

## 1. Project Overview & Features

- **Polygonal Geofencing**: Closed-polygon validation (minimum 4 coordinate pairs), four category types: `delivery_zone`, `restricted_zone`, `toll_zone`, `customer_area`.
- **Ray Casting Point-in-Polygon**: Deterministic entry/exit detection using the Even-Odd rule, implemented in pure Go with zero external GIS dependencies.
- **State-Transition Engine**: Compares previous and current vehicle positions; generates `entry` events (`outside → inside`) and `exit` events (`inside → outside`).
- **Real-Time WebSocket Alerts**: Gorilla WebSocket hub broadcasts alerts asynchronously to all connected clients without blocking HTTP responses.
- **Persistent SQLite Storage**: Five-table schema across geofences, vehicles, breadcrumbs, alert rules, and violations. CGO-free driver — no system SQLite installation required.
- **`time_ns` on Every Response**: Nanosecond handler execution time injected into every API response — including errors — by middleware.
- **Fleet Dashboard**: Dark-charcoal React + Vite + TypeScript SPA with six pages, an interactive Leaflet map, toast notifications, and an auto-reconnecting WebSocket hook.

---

## 2. Technology Stack

### Backend
| Component | Technology |
|---|---|
| Language | Go 1.22.4+ |
| HTTP Framework | Gin v1.9.1 |
| WebSocket | Gorilla WebSocket v1.5.1 |
| Database Driver | modernc.org/sqlite v1.28.0 (CGO-free) |
| Database | SQLite (file: `backend/geofencing.db`) |

### Frontend
| Component | Technology |
|---|---|
| Framework | React 19 + Vite 5.4 + TypeScript |
| Styling | Tailwind CSS v3 |
| Map | React Leaflet + OpenStreetMap |
| Icons | Lucide React |
| Routing | React Router v7 |

### Infrastructure
| Component | Technology |
|---|---|
| Containerisation | Docker (multi-stage builds) |
| Orchestration | Docker Compose v3.8 |
| Frontend serving | Nginx (Alpine) |
| SPA routing | `vercel.json` rewrite rule for Vercel |

---

## 3. Architecture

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

### Geospatial Ray Casting Algorithm

A test point $(lat, lon)$ is classified against a polygon using the Even-Odd rule:

1. Cast a horizontal ray eastward (along the longitude axis) from the test point.
2. For each polygon edge between vertices $(lat_i, lon_i)$ and $(lat_j, lon_j)$:
   - Check whether the test latitude lies between the edge's y-bounds: $(lat_i > lat) \neq (lat_j > lat)$
   - If so, compute the intersection longitude:
     $$lon_{intersect} = \frac{(lon_j - lon_i)(lat - lat_i)}{lat_j - lat_i} + lon_i$$
   - If the test longitude is west of the intersection ($lon < lon_{intersect}$), increment the crossing count.
3. **Even-Odd Rule**: odd crossing count $\rightarrow$ inside; even $\rightarrow$ outside.

**State transition logic**: on every location ping, the backend compares previous occupancy (computed from the last stored position) against new occupancy. `outside → inside` = `entry` event; `inside → outside` = `exit` event. The first ping for a vehicle with no previous position is treated as a fresh start (entering a geofence on the first ping generates an entry event).

---

## 4. REST API — 9 Core Endpoints (+ Health Check)

Every response body includes `"time_ns"` as a string measuring handler latency in nanoseconds.

| # | Method | Route | Description |
|---|---|---|---|
| — | GET | `/health` | Service liveness check |
| 1 | POST | `/geofences` | Create a geofence polygon |
| 2 | GET | `/geofences` | List geofences; filter by `?category=` |
| 3 | POST | `/vehicles` | Register a new fleet vehicle |
| 4 | GET | `/vehicles` | List all vehicles with last known location |
| 5 | POST | `/vehicles/location` | Update position; detect entry/exit; broadcast alerts |
| 6 | GET | `/vehicles/location/:vehicle_id` | Current position and occupied geofences |
| 7 | POST | `/alerts/configure` | Create an entry/exit alert rule |
| 8 | GET | `/alerts` | List rules; filter by `?geofence_id=` and `?vehicle_id=` |
| 9 | GET | `/violations/history` | Violation log; filter by vehicle, geofence, date, limit |

See [SETUP.md §4](./SETUP.md) for complete curl examples and annotated response structures for all endpoints.

---

## 5. WebSocket Real-Time Alerts

**Endpoint**: `ws://localhost:8080/ws/alerts`

Supports multiple simultaneous client connections. Alerts are broadcast asynchronously via a buffered channel (capacity 100) — the HTTP request returns before any WebSocket write occurs.

Alert payload:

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

## 6. Seed Data (Fresh Database)

The following records are inserted automatically on the **first backend start** when the database is empty. They are not re-inserted on subsequent starts.

### 3 Geofences (Bengaluru, India)

| ID | Name | Category | Lat Range | Lon Range |
|---|---|---|---|---|
| 1 | Electronic City Logistics Hub | `delivery_zone` | 12.8390 – 12.8550 | 77.6710 – 77.6950 |
| 2 | HAL Airport Security Perimeter | `restricted_zone` | 12.9450 – 12.9620 | 77.6550 – 77.6850 |
| 3 | Hosur Expressway Toll Plaza | `toll_zone` | 12.8700 – 12.8850 | 77.6400 – 77.6580 |

### 3 Vehicles

| ID | Vehicle Number | Driver | Type | Seeded Position |
|---|---|---|---|---|
| 1 | KA-01-MJ-5021 | Rajesh Kumar | Heavy Truck | 12.8450, 77.6780 (inside Electronic City) |
| 2 | KA-03-AB-8819 | Suresh Gowda | Delivery Van | 12.9300, 77.6300 (outside all zones) |
| 3 | KA-05-XY-3342 | Anand Rao | Electric Cargo | 12.8750, 77.6480 (outside all zones) |

> **Note**: Any additional vehicles shown in the dashboard (e.g. ID 4) were registered manually during development testing. A fresh database contains exactly 3 vehicles.

### 3 Alert Rules

| ID | Geofence | Applies to | Event Type |
|---|---|---|---|
| 1 | HAL Airport Security Perimeter | All vehicles | `entry` |
| 2 | Electronic City Logistics Hub | Vehicle 1 (KA-01-MJ-5021) | `both` |
| 3 | Hosur Expressway Toll Plaza | All vehicles | `entry` |

> `restricted_zone` entry events are **always** recorded as violations regardless of configured rules. Vehicle 1's seeded position is inside Electronic City, so the first location ping that moves it outside will generate an `exit` event under Rule 2.

---

## 7. Project Structure

```
mapup-geofencing/
├── backend/
│   ├── main.go           # Go backend: DB, routes, handlers, WS hub, geofence engine
│   ├── go.mod            # Go module — Go 1.22.4, pinned deps
│   ├── go.sum            # Dependency checksums
│   ├── Dockerfile        # Multi-stage: golang:1.23-alpine → alpine:3.20
│   ├── .env.example      # PORT and DB_PATH defaults
│   └── geofencing.db     # SQLite database (gitignored; created on first run)
├── frontend/
│   ├── src/
│   │   ├── components/   # Sidebar, LiveAlertToast
│   │   ├── hooks/        # useWebSocketAlerts (canonical WS hook)
│   │   ├── pages/        # Overview, LiveTracking, GeofenceManagement,
│   │   │                 # VehicleManagement, AlertRules, ViolationHistory
│   │   ├── services/     # api.ts (all endpoint wrappers)
│   │   ├── types/        # TypeScript interfaces
│   │   ├── App.tsx       # Router, WS hook integration, toast state
│   │   └── main.tsx      # Application entry point
│   ├── Dockerfile        # Multi-stage: node:20-alpine → nginx:alpine
│   ├── vercel.json       # SPA rewrite rule for Vercel deployment
│   ├── vite.config.ts    # Vite + React configuration
│   ├── tailwind.config.js
│   ├── postcss.config.cjs
│   ├── tsconfig.json
│   ├── package.json
│   └── .env.example      # VITE_API_URL and VITE_WS_URL
├── docker-compose.yml    # Backend + frontend services, sqlite_data volume
├── .gitignore            # Excludes db, dist, node_modules, .env files
├── README.md             # Project overview & architectural guide
└── SETUP.md              # Setup, API testing, and demo execution guide
```

---

## 8. Environment Variables

### Backend (`backend/.env.example`)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | HTTP listen port |
| `DB_PATH` | `./geofencing.db` | SQLite file path (`/data/geofencing.db` in Docker) |

### Frontend (`frontend/.env.example`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8080` | Backend REST base URL (**build-time**) |
| `VITE_WS_URL` | `ws://localhost:8080/ws/alerts` | WebSocket URL (**build-time**) |

> Vite inlines `VITE_*` variables into the compiled JS bundle at build time. Changing them at runtime in a container has no effect. Rebuild the frontend image with new `--build-arg` values when the backend host changes.

---

## 9. GitHub Setup

```bash
# Initialize and commit
git init
git add .
git commit -m "feat: MapUp Geofencing & Real-Time Vehicle Alert System"

# Connect to GitHub and push
git remote add origin https://github.com/<your-username>/mapup-geofencing.git
git branch -M main
git push -u origin main
```

**Gitignored** (not committed):
- `backend/geofencing.db` — regenerated automatically on first run
- `frontend/node_modules/` — restored via `npm install`
- `frontend/dist/` — rebuilt via `npm run build`
- `.env` / `.env.local` files — use `.env.example` as the template

---

## 10. Docker Compose Commands

```bash
# Build images and start both containers in background
docker compose up --build -d

# Verify running container status
docker compose ps

# Follow backend logs
docker compose logs -f backend

# Stop containers (preserves sqlite_data volume)
docker compose down

# Remote server deployment (bakes server IP into frontend build)
docker compose build \
  --build-arg VITE_API_URL=http://<SERVER_IP>:8080 \
  --build-arg VITE_WS_URL=ws://<SERVER_IP>:8080/ws/alerts
docker compose up -d
```

See [SETUP.md §3](./SETUP.md) for full Docker options including volume teardown (`down -v`).

---

## 11. Known Limitations & Future Improvements

| Limitation | Notes |
|---|---|
| **SQLite single-writer** | Under sustained high-frequency concurrent location pings, migrate to PostgreSQL + PostGIS |
| **No WebSocket authentication** | Add JWT validation on the `/ws/alerts` upgrade request for production security |
| **Vite build-time env baking** | A `/api/config` runtime endpoint would eliminate rebuilding images when backend hostname changes |
| **No TLS** | Add TLS termination via Nginx reverse proxy or Caddy for HTTPS/WSS in production |
| **No cursor-based pagination** | Violation history uses a `LIMIT` clause; cursor pagination recommended for large datasets |
| **Manual coordinate input** | Coordinates are entered via form fields; map-click polygon drawing is a future usability enhancement |
