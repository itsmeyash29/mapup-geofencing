# MapUp Geofencing & Real-Time Vehicle Alert System

A production-grade, full-stack geospatial fleet surveillance and real-time geofence alerting system built for MapUp's technical hiring assessment.

---

## 1. Project Overview & Features

This system provides continuous telematics tracking of vehicle coordinates against polygonal geofences, computes spatial boundary entries/exits using the **Ray Casting algorithm**, evaluates configurable alert rules, records violation histories, and streams alerts instantly to connected frontend dashboards via **Gorilla WebSockets**.

### Key Capabilities:
- **Spatial Polygonal Geofences**: Closed polygon validation (minimum 4 coordinate pairs), category classification (`delivery_zone`, `restricted_zone`, `toll_zone`, `customer_area`).
- **Deterministic Point-In-Polygon Detection**: Implemented via the Ray Casting Algorithm with zero external geospatial GIS dependencies.
- **Real-Time Telematics & Alert Engine**: Evaluates entry/exit state transitions on every location ping and triggers alerts asynchronously without blocking HTTP requests.
- **Persistent SQLite Storage**: Full relational schema across geofences, vehicles, breadcrumbs, rules, and breach violations.
- **Gorilla WebSocket Broadcast Hub**: Concurrent, non-blocking alert dispatch to all active monitoring clients with automatic reconnection.
- **Exact Nanosecond Benchmark (`time_ns`)**: Injected into every single API response (success and error) measuring handler execution latency.
- **Operations Dashboard**: Modern dark-charcoal UI built with React, Vite, Tailwind CSS, TypeScript, and React Leaflet map tiles.

---

## 2. Technology Stack

### Backend
- **Go 1.23+**: High-concurrency compiled backend.
- **Gin Framework**: REST API routing, CORS handling, and latency profiling middleware.
- **SQLite (modernc.org/sqlite)**: Pure Go SQLite driver (CGO-free for reproducible cross-platform builds).
- **Gorilla WebSocket**: Asynchronous bidirectional event streaming.

### Frontend
- **React 19 / Vite 5**: High-speed reactive user interface.
- **TypeScript**: Strict type definitions for fleet telematics and spatial data.
- **Tailwind CSS**: Dark navy / charcoal dashboard design with status-driven accents.
- **React Leaflet & OpenStreetMap**: Interactive geospatial boundary and marker visualization.
- **Lucide React**: Operational iconography.

### Infrastructure
- **Docker & Docker Compose**: Multi-stage lightweight container images with persistent volume mounts.

---

## 3. Architecture & Geospatial Calculations

```
           +--------------------------------------------+
           |           React Dashboard (Vite)          |
           |   (Overview / Live Map / Alerts / History)  |
           +---------------------+----------------------+
                                 |  ^
         HTTP REST (Port 8080)   |  |   WebSocket (ws://.../ws/alerts)
                                 v  |
           +---------------------+----------------------+
           |              Go / Gin REST API             |
           |       (time_ns execution middleware)       |
           +---------------------+----------------------+
                                 |
         +-----------------------+-----------------------+
         |                                               |
         v                                               v
+------------------+                           +-------------------+
|  Ray Casting     |                           |  Gorilla WS Hub   |
|  Geofence Engine |                           |  Async Broadcast  |
+--------+---------+                           +---------+---------+
         |                                               |
         +-----------------------+-----------------------+
                                 |
                                 v
                     +-----------------------+
                     |  SQLite Database      |
                     |  (Persistent Storage) |
                     +-----------------------+
```

### Geospatial Ray Casting Algorithm Explanation (For Interview Discussion)
A 2D point $(lat_0, lon_0)$ is tested against an arbitrary polygon by casting a horizontal semi-infinite ray eastward (along the longitude axis).
- For each polygon edge defined by vertices $(lat_i, lon_i)$ and $(lat_j, lon_j)$:
  1. We check if the test latitude lies between the edge’s latitude endpoints: `(lat_i > lat) != (lat_j > lat)`.
  2. If true, we compute the exact longitude where the ray intersects the edge via linear interpolation:
     $$\text{intersect\_lon} = \frac{(lon_j - lon_i) \cdot (lat - lat_i)}{lat_j - lat_i} + lon_i$$
  3. If the test longitude is to the left of this intersection (`lon < intersect_lon`), the ray crosses the edge.
- **Even-Odd Rule**: If the total count of edge crossings is odd, the point is **inside** the polygon; if even, it is **outside**.
- **State Transition Logic**: When a vehicle updates its location, the engine compares the previous occupancy state against the new state. A transition from `outside -> inside` generates an `entry` event; `inside -> outside` generates an `exit` event.

---

## 4. REST API Documentation (All 9 Endpoints)

Every response includes `"time_ns"` indicating the server processing time in nanoseconds.

### 1. Create Geofence
- **Route**: `POST /geofences`
- **Body**:
  ```json
  {
    "name": "Electronic City Hub",
    "description": "Tech fulfillment zone",
    "category": "delivery_zone",
    "coordinates": [
      [12.8390, 77.6710],
      [12.8550, 77.6710],
      [12.8550, 77.6950],
      [12.8390, 77.6950],
      [12.8390, 77.6710]
    ]
  }
  ```

### 2. List Geofences
- **Route**: `GET /geofences?category=restricted_zone`
- **Query Params**: `category` (optional)

### 3. Register Vehicle
- **Route**: `POST /vehicles`
- **Body**:
  ```json
  {
    "vehicle_number": "KA-01-MJ-5021",
    "driver_name": "Rajesh Kumar",
    "vehicle_type": "Heavy Truck",
    "phone_number": "+91 98450 11223"
  }
  ```

### 4. List Vehicles
- **Route**: `GET /vehicles`

### 5. Update Vehicle Location & Check Geofences
- **Route**: `POST /vehicles/location`
- **Body**:
  ```json
  {
    "vehicle_id": 2,
    "latitude": 12.9500,
    "longitude": 77.6600
  }
  ```
- **Response**: Returns `occupied_geofences`, `triggered_events`, and `time_ns`.

### 6. Get Vehicle Telematics & Occupancy
- **Route**: `GET /vehicles/location/:vehicle_id`

### 7. Configure Alert Rule
- **Route**: `POST /alerts/configure`
- **Body**:
  ```json
  {
    "geofence_id": 2,
    "vehicle_id": null,
    "event_type": "both"
  }
  ```
  *(Pass `vehicle_id: null` for fleet-wide application; `event_type`: "entry", "exit", or "both")*

### 8. List Configured Alerts
- **Route**: `GET /alerts?geofence_id=2&vehicle_id=1`

### 9. Get Violation History
- **Route**: `GET /violations/history?vehicle_id=2&geofence_id=2&limit=50`

---

## 5. WebSocket Real-Time Alerts

- **Endpoint**: `ws://localhost:8080/ws/alerts`
- **Alert Payload Format**:
  ```json
  {
    "event_id": 1,
    "event_type": "entry",
    "timestamp": "2026-11-11 13:13:58",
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
      "latitude": 12.9500,
      "longitude": 77.6600
    }
  }
  ```

---

## 6. Seed Dataset

Pre-configured on first run in **Bengaluru, India**:
1. **Electronic City Logistics Hub** (`delivery_zone`): Lat 12.8390 to 12.8550, Lon 77.6710 to 77.6950.
2. **HAL Airport Security Perimeter** (`restricted_zone`): Lat 12.9450 to 12.9620, Lon 77.6550 to 77.6850.
3. **Hosur Expressway Toll Plaza** (`toll_zone`): Lat 12.8700 to 12.8850, Lon 77.6400 to 77.6580.
4. **Vehicles**:
   - `KA-01-MJ-5021` (Rajesh Kumar - Heavy Truck)
   - `KA-03-AB-8819` (Suresh Gowda - Delivery Van)
   - `KA-05-XY-3342` (Anand Rao - Electric Cargo)


---

## 7. GitHub Setup Instructions

```bash
# From the project root (mapup-geofencing/)
git init
git add .
git commit -m "feat: MapUp Geofencing & Real-Time Vehicle Alert System"

# Create a new repo on github.com, then:
git remote add origin https://github.com/<your-username>/mapup-geofencing.git
git branch -M main
git push -u origin main
```

**What is excluded from git** (see `.gitignore`):
- `backend/geofencing.db` — SQLite data file (regenerated automatically on first run)
- `frontend/node_modules/` — reinstalled via `npm install`
- `frontend/dist/` — rebuilt via `npm run build`
- `.env` / `.env.local` files — use `.env.example` as template

---

## 8. Docker Compose Deployment

### Local Docker Compose (default — connects to localhost)

```bash
docker compose up --build -d
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:8080
- WebSocket: ws://localhost:8080/ws/alerts
- SQLite volume: `sqlite_data` (persists across `docker compose down` without `-v`)

### Remote Server Deployment

When deploying to a VPS or cloud VM, the frontend bundle must know the server's public IP or domain **at build time** (Vite inlines `import.meta.env.VITE_*` into the JS bundle — they cannot be changed at runtime).

Pass your server address as build arguments:

```bash
docker compose build \
  --build-arg VITE_API_URL=http://<YOUR_SERVER_IP>:8080 \
  --build-arg VITE_WS_URL=ws://<YOUR_SERVER_IP>:8080/ws/alerts

docker compose up -d
```

Or set them in a `.env` file at the project root:

```bash
# .env  (project root, gitignored)
VITE_API_URL=http://203.0.113.10:8080
VITE_WS_URL=ws://203.0.113.10:8080/ws/alerts
```

Then reference in `docker-compose.yml` build args:
```yaml
args:
  - VITE_API_URL=${VITE_API_URL}
  - VITE_WS_URL=${VITE_WS_URL}
```

### Docker Hub Publishing

```bash
# Tag and push backend
docker build -t <dockerhub-username>/mapup-geofence-backend:latest ./backend
docker push <dockerhub-username>/mapup-geofence-backend:latest

# Tag and push frontend (with build args for target environment)
docker build \
  --build-arg VITE_API_URL=http://localhost:8080 \
  --build-arg VITE_WS_URL=ws://localhost:8080/ws/alerts \
  -t <dockerhub-username>/mapup-geofence-frontend:latest \
  ./frontend
docker push <dockerhub-username>/mapup-geofence-frontend:latest
```

---

## 9. Environment Variables Reference

### Backend (`backend/.env.example`)

| Variable  | Default              | Description                              |
|-----------|----------------------|------------------------------------------|
| `PORT`    | `8080`               | HTTP listen port                         |
| `DB_PATH` | `./geofencing.db`    | SQLite file path (use `/data/...` in Docker) |

### Frontend (`frontend/.env.example`)

| Variable       | Default                           | Description                              |
|----------------|-----------------------------------|------------------------------------------|
| `VITE_API_URL` | `http://localhost:8080`           | Backend REST API base URL (**build-time**) |
| `VITE_WS_URL`  | `ws://localhost:8080/ws/alerts`   | WebSocket endpoint (**build-time**)       |

> **Important**: Vite bakes `VITE_*` variables into the compiled JS bundle at build time.
> They **cannot** be changed by injecting environment variables into a running container.
> Always rebuild the frontend image when the backend host changes.

---

## 10. Known Limitations & Future Improvements

- **SQLite concurrency**: SQLite is single-writer. Under high write load (many simultaneous location pings), use PostgreSQL with PostGIS for production.
- **WebSocket auth**: The current WS endpoint has no authentication. Add JWT token validation for production use.
- **Frontend env baking**: Vite inlines env vars at build time. A production upgrade would use a small config endpoint (`/api/config`) that the frontend fetches at runtime, eliminating the need to rebuild on host changes.
- **No HTTPS/WSS**: Add TLS termination via Nginx reverse proxy or Caddy for production deployments.
- **Pagination**: The violation history returns at most `limit` rows; full cursor-based pagination is not yet implemented.
- **Map Drawing**: Geofence polygon coordinates are entered manually. A future improvement would allow drawing polygons directly on the Leaflet map.
