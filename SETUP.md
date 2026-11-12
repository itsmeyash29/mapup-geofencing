# MapUp Geofencing & Alert System — Setup & Execution Guide

Follow this guide to run the application locally or via Docker Compose.

---

## 1. Prerequisites

- **Go**: 1.22+ or 1.23+
- **Node.js**: 20+ and npm
- **Docker & Docker Compose** (for containerized deployment)

---

## 2. Running Locally (Step-by-Step)

### Step 2.1 — Start Backend

Open Terminal 1:
```bash
cd backend
go run main.go
```
*The backend will automatically create SQLite database `geofencing.db`, migrate tables, and seed demonstration data in Bengaluru.*
Server will run on: `http://localhost:8080`.

### Step 2.2 — Start Frontend

Open Terminal 2:
```bash
cd frontend
npm install
npm run dev
```
Open browser at: `http://localhost:5173`.

---

## 3. Running with Docker Compose

To run the complete system in isolated containers with persistent SQLite storage:

```bash
# Build and start services in background
docker compose up --build -d

# Check status
docker compose ps

# View backend logs
docker compose logs -f backend

# Stop services
docker compose down
```

- **Frontend Web UI**: http://localhost:5173
- **Backend API**: http://localhost:8080
- **WebSocket Feed**: ws://localhost:8080/ws/alerts
- **Database Persistence**: SQLite data is saved inside the `sqlite_data` named Docker volume.

---

## 4. End-to-End Interview Verification Workflow

You can demonstrate the entire life-cycle live during the interview in 8 clear steps:

1. **Register a Vehicle**:
   - In UI: Navigate to **Vehicles** -> Fill in `KA-09-ZZ-1234`, driver name, type, and phone.
   - Or CLI:
     ```bash
     curl -X POST http://localhost:8080/vehicles -H "Content-Type: application/json" -d '{"vehicle_number":"KA-09-ZZ-1234","driver_name":"Vikram Seth","vehicle_type":"Express Courier","phone_number":"+91 98765 00112"}'
     ```

2. **Create a Restricted Geofence**:
   - In UI: Navigate to **Geofences** -> Name: "Kanteerava Security Zone", Category: "restricted_zone".
   - Or CLI:
     ```bash
     curl -X POST http://localhost:8080/geofences -H "Content-Type: application/json" -d '{"name":"Kanteerava Security Zone","description":"High security","category":"restricted_zone","coordinates":[[12.968,77.59],[12.975,77.59],[12.975,77.60],[12.968,77.60],[12.968,77.59]]}'
     ```

3. **Configure an Alert Rule**:
   - In UI: Navigate to **Alert Rules** -> Select zone, set event type to "both".
   - Or CLI:
     ```bash
     curl -X POST http://localhost:8080/alerts/configure -H "Content-Type: application/json" -d '{"geofence_id":2,"vehicle_id":null,"event_type":"both"}'
     ```

4. **Send an Outside Location Ping**:
   - In UI: Open **Live Tracking** -> Select vehicle -> Input outside coordinates `12.9200, 77.6200`.

5. **Send an Inside Location Ping (Triggers Entry Alert)**:
   - In UI: Input inside coordinates `12.9500, 77.6600` (inside HAL Airport perimeter).
   - Click "Transmit Location Ping".

6. **Receive Real-Time WebSocket Notification**:
   - Observe the live alert toast slide up immediately on the bottom-right corner.
   - Observe the event appear instantly in the **Live Alerts Stream** on the Overview dashboard without page reload.

7. **View Violation in History**:
   - Navigate to **Violation History** -> Inspect the recorded breach entry with latitude, longitude, and timestamp.

8. **Move Vehicle Outside (Triggers Exit Alert)**:
   - Input outside coordinates `12.9200, 77.6200`.
   - Transmit location -> Observe the exit alert notification and the update in violation audit history.

---

## 5. Verification Checklist for Submission

- [x] All 9 REST API endpoints implemented and functioning.
- [x] `time_ns` returned in all responses.
- [x] Pure Go SQLite (CGO-free) persistence without external database servers.
- [x] Ray Casting point-in-polygon algorithm with boundary validation.
- [x] Gorilla WebSocket broadcast hub streaming alerts asynchronously.
- [x] Modern dark navy / charcoal React dashboard with interactive Leaflet map.
- [x] Multi-stage Dockerfile for backend and frontend with Docker Compose.

