package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
	_ "modernc.org/sqlite"
)

// -------------------------------------------------------------
// Data Structures
// -------------------------------------------------------------

// Geofence represents a defined geographical boundary
type Geofence struct {
	ID          int64       `json:"id"`
	Name        string      `json:"name"`
	Description string      `json:"description"`
	Category    string      `json:"category"` // delivery_zone, restricted_zone, toll_zone, customer_area
	Coordinates [][]float64 `json:"coordinates"`
	CreatedAt   string      `json:"created_at"`
}

// Vehicle represents a registered fleet vehicle
type Vehicle struct {
	ID            int64    `json:"id"`
	VehicleNumber string   `json:"vehicle_number"`
	DriverName    string   `json:"driver_name"`
	VehicleType   string   `json:"vehicle_type"`
	PhoneNumber   string   `json:"phone_number"`
	LastLatitude  *float64 `json:"last_latitude,omitempty"`
	LastLongitude *float64 `json:"last_longitude,omitempty"`
	LastUpdated   *string  `json:"last_updated,omitempty"`
	CreatedAt     string   `json:"created_at"`
}

// AlertRule represents a configured rule for geofence entry/exit
type AlertRule struct {
	ID         int64  `json:"id"`
	GeofenceID int64  `json:"geofence_id"`
	VehicleID  *int64 `json:"vehicle_id,omitempty"` // null means applies to all vehicles
	EventType  string `json:"event_type"`           // "entry", "exit", or "both"
	CreatedAt  string `json:"created_at"`
}

// Violation represents an entry/exit event matching rules or zone entry
type Violation struct {
	ID            int64   `json:"id"`
	VehicleID     int64   `json:"vehicle_id"`
	VehicleNumber string  `json:"vehicle_number"`
	DriverName    string  `json:"driver_name"`
	GeofenceID    int64   `json:"geofence_id"`
	GeofenceName  string  `json:"geofence_name"`
	Category      string  `json:"category"`
	EventType     string  `json:"event_type"` // "entry" or "exit"
	Latitude      float64 `json:"latitude"`
	Longitude     float64 `json:"longitude"`
	Timestamp     string  `json:"timestamp"`
}

// WebSocketAlertPayload is broadcast to connected frontend clients
type WebSocketAlertPayload struct {
	EventID   int64              `json:"event_id"`
	EventType string             `json:"event_type"` // "entry" or "exit"
	Timestamp string             `json:"timestamp"`
	Vehicle   VehicleShortInfo   `json:"vehicle"`
	Geofence  GeofenceShortInfo  `json:"geofence"`
	Location  LocationCoordinate `json:"location"`
}

type VehicleShortInfo struct {
	ID            int64  `json:"id"`
	VehicleNumber string `json:"vehicle_number"`
	DriverName    string `json:"driver_name"`
	VehicleType   string `json:"vehicle_type"`
}

type GeofenceShortInfo struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
}

type LocationCoordinate struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

// -------------------------------------------------------------
// WebSocket Hub
// -------------------------------------------------------------

type Hub struct {
	clients    map[*websocket.Conn]bool
	broadcast  chan WebSocketAlertPayload
	register   chan *websocket.Conn
	unregister chan *websocket.Conn
	mu         sync.Mutex
}

func newHub() *Hub {
	return &Hub{
		clients:    make(map[*websocket.Conn]bool),
		broadcast:  make(chan WebSocketAlertPayload, 100),
		register:   make(chan *websocket.Conn),
		unregister: make(chan *websocket.Conn),
	}
}

func (h *Hub) run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			h.mu.Unlock()
		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				client.Close()
			}
			h.mu.Unlock()
		case alert := <-h.broadcast:
			h.mu.Lock()
			for client := range h.clients {
				err := client.WriteJSON(alert)
				if err != nil {
					client.Close()
					delete(h.clients, client)
				}
			}
			h.mu.Unlock()
		}
	}
}

// -------------------------------------------------------------
// App State & Database
// -------------------------------------------------------------

var (
	db       *sql.DB
	wsHub    *Hub
	upgrader = websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool {
			return true // Allow all frontend origins
		},
	}
)

func initDB() {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./geofencing.db"
	}

	var err error
	db, err = sql.Open("sqlite", dbPath)
	if err != nil {
		log.Fatalf("Failed to open database: %v", err)
	}

	createTablesSQL := `
	CREATE TABLE IF NOT EXISTS geofences (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		description TEXT,
		category TEXT NOT NULL,
		coordinates TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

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

	CREATE TABLE IF NOT EXISTS vehicle_locations (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		vehicle_id INTEGER NOT NULL,
		latitude REAL NOT NULL,
		longitude REAL NOT NULL,
		timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(vehicle_id) REFERENCES vehicles(id)
	);

	CREATE TABLE IF NOT EXISTS alert_rules (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		geofence_id INTEGER NOT NULL,
		vehicle_id INTEGER,
		event_type TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(geofence_id) REFERENCES geofences(id),
		FOREIGN KEY(vehicle_id) REFERENCES vehicles(id)
	);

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
	CREATE INDEX IF NOT EXISTS idx_locations_vehicle ON vehicle_locations(vehicle_id);
	`

	_, err = db.Exec(createTablesSQL)
	if err != nil {
		log.Fatalf("Failed to initialize database tables: %v", err)
	}

	seedDatabaseIfEmpty()
}

// -------------------------------------------------------------
// Seed Data (Bengaluru Coordinates)
// -------------------------------------------------------------

func seedDatabaseIfEmpty() {
	var count int
	_ = db.QueryRow("SELECT COUNT(*) FROM geofences").Scan(&count)
	if count > 0 {
		return
	}

	log.Println("Seeding initial demonstration data for Bengaluru...")

	// 1. Geofences
	// Electronic City - Delivery Zone
	ecCoords := [][]float64{
		{12.8390, 77.6710},
		{12.8550, 77.6710},
		{12.8550, 77.6950},
		{12.8390, 77.6950},
		{12.8390, 77.6710},
	}
	ecJSON, _ := json.Marshal(ecCoords)
	res1, _ := db.Exec(`INSERT INTO geofences (name, description, category, coordinates) VALUES (?, ?, ?, ?)`,
		"Electronic City Logistics Hub", "Primary fulfillment hub for tech corridor deliveries", "delivery_zone", string(ecJSON))
	ecID, _ := res1.LastInsertId()

	// HAL Airport Restricted Airspace - Restricted Zone
	halCoords := [][]float64{
		{12.9450, 77.6550},
		{12.9620, 77.6550},
		{12.9620, 77.6850},
		{12.9450, 77.6850},
		{12.9450, 77.6550},
	}
	halJSON, _ := json.Marshal(halCoords)
	res2, _ := db.Exec(`INSERT INTO geofences (name, description, category, coordinates) VALUES (?, ?, ?, ?)`,
		"HAL Airport Security Perimeter", "High security zone. Unauthorized commercial fleet entry prohibited.", "restricted_zone", string(halJSON))
	halID, _ := res2.LastInsertId()

	// Hosur Road Toll Plaza - Toll Zone
	tollCoords := [][]float64{
		{12.8700, 77.6400},
		{12.8850, 77.6400},
		{12.8850, 77.6580},
		{12.8700, 77.6580},
		{12.8700, 77.6400},
	}
	tollJSON, _ := json.Marshal(tollCoords)
	res3, _ := db.Exec(`INSERT INTO geofences (name, description, category, coordinates) VALUES (?, ?, ?, ?)`,
		"Hosur Expressway Toll Plaza", "Fastag automated toll verification zone", "toll_zone", string(tollJSON))
	tollID, _ := res3.LastInsertId()

	// 2. Vehicles
	vRes1, _ := db.Exec(`INSERT INTO vehicles (vehicle_number, driver_name, vehicle_type, phone_number, last_latitude, last_longitude, last_updated) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
		"KA-01-MJ-5021", "Rajesh Kumar", "Heavy Truck", "+91 98450 11223", 12.8450, 77.6780)
	vID1, _ := vRes1.LastInsertId()

	vRes2, _ := db.Exec(`INSERT INTO vehicles (vehicle_number, driver_name, vehicle_type, phone_number, last_latitude, last_longitude, last_updated) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
		"KA-03-AB-8819", "Suresh Gowda", "Delivery Van", "+91 98451 44556", 12.9300, 77.6300)
	vID2, _ := vRes2.LastInsertId()

	vRes3, _ := db.Exec(`INSERT INTO vehicles (vehicle_number, driver_name, vehicle_type, phone_number, last_latitude, last_longitude, last_updated) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
		"KA-05-XY-3342", "Anand Rao", "Electric Cargo", "+91 98452 77889", 12.8750, 77.6480)
	vID3, _ := vRes3.LastInsertId()

	// 3. Alert Rules
	// HAL restricted zone: alert on entry for all vehicles
	_, _ = db.Exec(`INSERT INTO alert_rules (geofence_id, vehicle_id, event_type) VALUES (?, NULL, ?)`,
		halID, "entry")
	// Electronic City: alert on entry & exit for KA-01-MJ-5021
	_, _ = db.Exec(`INSERT INTO alert_rules (geofence_id, vehicle_id, event_type) VALUES (?, ?, ?)`,
		ecID, vID1, "both")
	// Toll Zone: alert on entry for all
	_, _ = db.Exec(`INSERT INTO alert_rules (geofence_id, vehicle_id, event_type) VALUES (?, NULL, ?)`,
		tollID, "entry")

	// Store initial location breadcrumbs
	_, _ = db.Exec(`INSERT INTO vehicle_locations (vehicle_id, latitude, longitude) VALUES (?, ?, ?)`, vID1, 12.8450, 77.6780)
	_, _ = db.Exec(`INSERT INTO vehicle_locations (vehicle_id, latitude, longitude) VALUES (?, ?, ?)`, vID2, 12.9300, 77.6300)
	_, _ = db.Exec(`INSERT INTO vehicle_locations (vehicle_id, latitude, longitude) VALUES (?, ?, ?)`, vID3, 12.8750, 77.6480)

	log.Println("Seed data successfully populated.")
}

// -------------------------------------------------------------
// Geospatial & Point-in-Polygon (Ray Casting Method)
// -------------------------------------------------------------

/*
PointInPolygon determines whether a coordinate (lat, lon) lies inside a polygon
using the Ray Casting Algorithm (Even-Odd rule).

Explanation for Interview Discussion:
A horizontal ray is cast from the test point eastward toward infinity (along the longitude axis).
Each edge of the polygon is evaluated. If the ray intersects the edge, an intersection count is incremented.
- If the count of intersections is odd, the point is INSIDE the polygon.
- If the count of intersections is even, the point is OUTSIDE the polygon.
Boundary condition handling:
1. Latitude check ensures point latitude lies strictly between vertex latitudes.
2. Longitude of intersection on the edge is computed via linear interpolation.
3. Edge cases like ray passing through vertices are handled by strict inequality on one side.
*/
func PointInPolygon(lat, lon float64, polygon [][]float64) bool {
	n := len(polygon)
	if n < 4 {
		return false
	}

	inside := false
	j := n - 1
	for i := 0; i < n; i++ {
		xi, yi := polygon[i][1], polygon[i][0] // xi=lon, yi=lat
		xj, yj := polygon[j][1], polygon[j][0] // xj=lon, yj=lat

		// Check if point latitude is between the edge's y-bounds
		intersect := ((yi > lat) != (yj > lat)) &&
			// Compute x-intersection and check if point is to the left of the edge
			(lon < (xj-xi)*(lat-yi)/(yj-yi)+xi)

		if intersect {
			inside = !inside
		}
		j = i
	}

	return inside
}

// ValidatePolygon ensures format requirements:
// - At least 4 points (start, 2 intermediate, end)
// - Lat in [-90, 90], Lon in [-180, 180]
// - Polygon is closed (first point == last point)
func ValidatePolygon(coords [][]float64) error {
	if len(coords) < 4 {
		return fmt.Errorf("geofence requires at least 4 coordinate pairs (got %d)", len(coords))
	}
	for i, pt := range coords {
		if len(pt) != 2 {
			return fmt.Errorf("coordinate at index %d is invalid; must be [latitude, longitude]", i)
		}
		lat, lon := pt[0], pt[1]
		if lat < -90 || lat > 90 {
			return fmt.Errorf("latitude %v at index %d out of bounds [-90, 90]", lat, i)
		}
		if lon < -180 || lon > 180 {
			return fmt.Errorf("longitude %v at index %d out of bounds [-180, 180]", lon, i)
		}
	}

	first := coords[0]
	last := coords[len(coords)-1]
	const eps = 1e-7
	if math.Abs(first[0]-last[0]) > eps || math.Abs(first[1]-last[1]) > eps {
		return fmt.Errorf("polygon is not closed: first coordinate [%f, %f] does not match last coordinate [%f, %f]",
			first[0], first[1], last[0], last[1])
	}
	return nil
}

// -------------------------------------------------------------
// Middleware: Execution Time Measurement (time_ns) & CORS
// -------------------------------------------------------------

type bodyLogWriter struct {
	gin.ResponseWriter
	body []byte
}

func (w *bodyLogWriter) Write(b []byte) (int, error) {
	w.body = append(w.body, b...)
	return w.ResponseWriter.Write(b)
}

func ExecutionTimeMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Set("startTime", start)

		c.Next()

		// If headers were already written or websocket upgraded, do nothing
		if c.Writer.Written() {
			return
		}
	}
}

// Helper to send formatted JSON responses with time_ns
func RespondJSON(c *gin.Context, status int, data gin.H) {
	startVal, exists := c.Get("startTime")
	var elapsedNs int64
	if exists {
		if start, ok := startVal.(time.Time); ok {
			elapsedNs = time.Since(start).Nanoseconds()
		}
	} else {
		elapsedNs = 0
	}

	data["time_ns"] = strconv.FormatInt(elapsedNs, 10)
	c.JSON(status, data)
}

func RespondError(c *gin.Context, status int, message string) {
	RespondJSON(c, status, gin.H{
		"error": message,
	})
}

// -------------------------------------------------------------
// API Handlers
// -------------------------------------------------------------

// 1. POST /geofences
func createGeofence(c *gin.Context) {
	var req struct {
		Name        string      `json:"name" binding:"required"`
		Description string      `json:"description"`
		Category    string      `json:"category" binding:"required"`
		Coordinates [][]float64 `json:"coordinates" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		RespondError(c, http.StatusBadRequest, "Invalid request body: "+err.Error())
		return
	}

	validCategories := map[string]bool{
		"delivery_zone":   true,
		"restricted_zone": true,
		"toll_zone":       true,
		"customer_area":   true,
	}
	if !validCategories[req.Category] {
		RespondError(c, http.StatusBadRequest, "Invalid category. Must be one of: delivery_zone, restricted_zone, toll_zone, customer_area")
		return
	}

	if err := ValidatePolygon(req.Coordinates); err != nil {
		RespondError(c, http.StatusBadRequest, "Polygon validation failed: "+err.Error())
		return
	}

	coordsJSON, err := json.Marshal(req.Coordinates)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Failed to encode coordinates")
		return
	}

	res, err := db.Exec(`INSERT INTO geofences (name, description, category, coordinates) VALUES (?, ?, ?, ?)`,
		req.Name, req.Description, req.Category, string(coordsJSON))
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Failed to insert geofence: "+err.Error())
		return
	}

	id, _ := res.LastInsertId()
	var createdAt string
	_ = db.QueryRow(`SELECT created_at FROM geofences WHERE id = ?`, id).Scan(&createdAt)

	RespondJSON(c, http.StatusCreated, gin.H{
		"geofence": Geofence{
			ID:          id,
			Name:        req.Name,
			Description: req.Description,
			Category:    req.Category,
			Coordinates: req.Coordinates,
			CreatedAt:   createdAt,
		},
	})
}

// 2. GET /geofences (category filter)
func getGeofences(c *gin.Context) {
	category := c.Query("category")
	query := `SELECT id, name, description, category, coordinates, created_at FROM geofences`
	var args []interface{}
	if category != "" {
		query += ` WHERE category = ?`
		args = append(args, category)
	}
	query += ` ORDER BY id DESC`

	rows, err := db.Query(query, args...)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Database error: "+err.Error())
		return
	}
	defer rows.Close()

	geofences := make([]Geofence, 0)
	for rows.Next() {
		var g Geofence
		var coordsJSON string
		if err := rows.Scan(&g.ID, &g.Name, &g.Description, &g.Category, &coordsJSON, &g.CreatedAt); err != nil {
			continue
		}
		_ = json.Unmarshal([]byte(coordsJSON), &g.Coordinates)
		geofences = append(geofences, g)
	}

	RespondJSON(c, http.StatusOK, gin.H{
		"geofences": geofences,
		"count":     len(geofences),
	})
}

// 3. POST /vehicles
func createVehicle(c *gin.Context) {
	var req struct {
		VehicleNumber string `json:"vehicle_number" binding:"required"`
		DriverName    string `json:"driver_name" binding:"required"`
		VehicleType   string `json:"vehicle_type" binding:"required"`
		PhoneNumber   string `json:"phone_number" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		RespondError(c, http.StatusBadRequest, "Invalid request body: "+err.Error())
		return
	}

	res, err := db.Exec(`INSERT INTO vehicles (vehicle_number, driver_name, vehicle_type, phone_number) VALUES (?, ?, ?, ?)`,
		req.VehicleNumber, req.DriverName, req.VehicleType, req.PhoneNumber)
	if err != nil {
		RespondError(c, http.StatusBadRequest, "Failed to register vehicle (number may already exist): "+err.Error())
		return
	}

	id, _ := res.LastInsertId()
	var createdAt string
	_ = db.QueryRow(`SELECT created_at FROM vehicles WHERE id = ?`, id).Scan(&createdAt)

	RespondJSON(c, http.StatusCreated, gin.H{
		"vehicle": Vehicle{
			ID:            id,
			VehicleNumber: req.VehicleNumber,
			DriverName:    req.DriverName,
			VehicleType:   req.VehicleType,
			PhoneNumber:   req.PhoneNumber,
			CreatedAt:     createdAt,
		},
	})
}

// 4. GET /vehicles
func getVehicles(c *gin.Context) {
	rows, err := db.Query(`SELECT id, vehicle_number, driver_name, vehicle_type, phone_number, last_latitude, last_longitude, last_updated, created_at FROM vehicles ORDER BY id ASC`)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Database error: "+err.Error())
		return
	}
	defer rows.Close()

	vehicles := make([]Vehicle, 0)
	for rows.Next() {
		var v Vehicle
		var lastUpdated sql.NullString
		var lastLat, lastLon sql.NullFloat64

		if err := rows.Scan(&v.ID, &v.VehicleNumber, &v.DriverName, &v.VehicleType, &v.PhoneNumber, &lastLat, &lastLon, &lastUpdated, &v.CreatedAt); err != nil {
			continue
		}
		if lastLat.Valid {
			v.LastLatitude = &lastLat.Float64
		}
		if lastLon.Valid {
			v.LastLongitude = &lastLon.Float64
		}
		if lastUpdated.Valid {
			v.LastUpdated = &lastUpdated.String
		}
		vehicles = append(vehicles, v)
	}

	RespondJSON(c, http.StatusOK, gin.H{
		"vehicles": vehicles,
		"count":    len(vehicles),
	})
}

// 5. POST /vehicles/location
func updateVehicleLocation(c *gin.Context) {
	var req struct {
		VehicleID int64   `json:"vehicle_id" binding:"required"`
		Latitude  float64 `json:"latitude" binding:"required"`
		Longitude float64 `json:"longitude" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		RespondError(c, http.StatusBadRequest, "Invalid request body: "+err.Error())
		return
	}

	if req.Latitude < -90 || req.Latitude > 90 || req.Longitude < -180 || req.Longitude > 180 {
		RespondError(c, http.StatusBadRequest, "Latitude/Longitude out of valid range")
		return
	}

	// 1. Retrieve vehicle and its previous location state
	var v Vehicle
	var prevLat, prevLon sql.NullFloat64
	var lastUpdated sql.NullString
	err := db.QueryRow(`SELECT id, vehicle_number, driver_name, vehicle_type, phone_number, last_latitude, last_longitude, last_updated, created_at FROM vehicles WHERE id = ?`,
		req.VehicleID).Scan(&v.ID, &v.VehicleNumber, &v.DriverName, &v.VehicleType, &v.PhoneNumber, &prevLat, &prevLon, &lastUpdated, &v.CreatedAt)
	if err != nil {
		RespondError(c, http.StatusNotFound, "Vehicle not found")
		return
	}

	hasPrev := prevLat.Valid && prevLon.Valid
	var oldLat, oldLon float64
	if hasPrev {
		oldLat = prevLat.Float64
		oldLon = prevLon.Float64
	}

	// 2. Fetch all geofences
	rows, err := db.Query(`SELECT id, name, description, category, coordinates, created_at FROM geofences`)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Failed to load geofences: "+err.Error())
		return
	}
	defer rows.Close()

	type GeoItem struct {
		G     Geofence
		WasIn bool
		IsIn  bool
	}
	var geoItems []GeoItem
	var occupiedGeofences []Geofence

	for rows.Next() {
		var g Geofence
		var coordsJSON string
		if err := rows.Scan(&g.ID, &g.Name, &g.Description, &g.Category, &coordsJSON, &g.CreatedAt); err != nil {
			continue
		}
		_ = json.Unmarshal([]byte(coordsJSON), &g.Coordinates)

		wasIn := false
		if hasPrev {
			wasIn = PointInPolygon(oldLat, oldLon, g.Coordinates)
		}
		isIn := PointInPolygon(req.Latitude, req.Longitude, g.Coordinates)

		geoItems = append(geoItems, GeoItem{
			G:     g,
			WasIn: wasIn,
			IsIn:  isIn,
		})

		if isIn {
			occupiedGeofences = append(occupiedGeofences, g)
		}
	}

	// 3. Save new location in history & update vehicle state
	_, _ = db.Exec(`INSERT INTO vehicle_locations (vehicle_id, latitude, longitude) VALUES (?, ?, ?)`,
		req.VehicleID, req.Latitude, req.Longitude)
	_, _ = db.Exec(`UPDATE vehicles SET last_latitude = ?, last_longitude = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?`,
		req.Latitude, req.Longitude, req.VehicleID)

	// 4. Fetch alert rules
	ruleRows, err := db.Query(`SELECT id, geofence_id, vehicle_id, event_type FROM alert_rules`)
	var rules []AlertRule
	if err == nil {
		defer ruleRows.Close()
		for ruleRows.Next() {
			var r AlertRule
			var rVehID sql.NullInt64
			if err := ruleRows.Scan(&r.ID, &r.GeofenceID, &rVehID, &r.EventType); err == nil {
				if rVehID.Valid {
					val := rVehID.Int64
					r.VehicleID = &val
				}
				rules = append(rules, r)
			}
		}
	}

	// Helper to check matching rule
	ruleMatches := func(geofenceID int64, eventType string) bool {
		for _, r := range rules {
			if r.GeofenceID == geofenceID {
				if r.VehicleID == nil || *r.VehicleID == req.VehicleID {
					if r.EventType == "both" || r.EventType == eventType {
						return true
					}
				}
			}
		}
		return false
	}

	// 5. Determine Entry / Exit events & trigger alerts
	var triggeredEvents []Violation
	timestampNow := time.Now().UTC().Format("2006-01-02 15:04:05")

	for _, item := range geoItems {
		var eventType string
		if !item.WasIn && item.IsIn {
			eventType = "entry"
		} else if item.WasIn && !item.IsIn {
			eventType = "exit"
		}

		if eventType != "" {
			// Check if rule matches OR if it is a restricted zone entry (inherently a critical violation)
			matches := ruleMatches(item.G.ID, eventType)
			if item.G.Category == "restricted_zone" && eventType == "entry" {
				matches = true
			}

			if matches {
				res, err := db.Exec(`INSERT INTO violations (vehicle_id, geofence_id, event_type, latitude, longitude, timestamp) VALUES (?, ?, ?, ?, ?, ?)`,
					req.VehicleID, item.G.ID, eventType, req.Latitude, req.Longitude, timestampNow)
				if err == nil {
					eventID, _ := res.LastInsertId()
					violation := Violation{
						ID:            eventID,
						VehicleID:     req.VehicleID,
						VehicleNumber: v.VehicleNumber,
						DriverName:    v.DriverName,
						GeofenceID:    item.G.ID,
						GeofenceName:  item.G.Name,
						Category:      item.G.Category,
						EventType:     eventType,
						Latitude:      req.Latitude,
						Longitude:     req.Longitude,
						Timestamp:     timestampNow,
					}
					triggeredEvents = append(triggeredEvents, violation)

					// Broadcast asynchronously via WebSocket non-blocking
					go func(vio Violation, gItem Geofence) {
						payload := WebSocketAlertPayload{
							EventID:   vio.ID,
							EventType: vio.EventType,
							Timestamp: vio.Timestamp,
							Vehicle: VehicleShortInfo{
								ID:            v.ID,
								VehicleNumber: v.VehicleNumber,
								DriverName:    v.DriverName,
								VehicleType:   v.VehicleType,
							},
							Geofence: GeofenceShortInfo{
								ID:       gItem.ID,
								Name:     gItem.Name,
								Category: gItem.Category,
							},
							Location: LocationCoordinate{
								Latitude:  vio.Latitude,
								Longitude: vio.Longitude,
							},
						}
						select {
						case wsHub.broadcast <- payload:
						default:
							// Channel full, drop or log without blocking HTTP request
							log.Println("WebSocket broadcast channel full, skipped alert")
						}
					}(violation, item.G)
				}
			}
		}
	}

	RespondJSON(c, http.StatusOK, gin.H{
		"message":            "Location updated successfully",
		"vehicle_id":         req.VehicleID,
		"latitude":           req.Latitude,
		"longitude":          req.Longitude,
		"occupied_geofences": occupiedGeofences,
		"triggered_events":   triggeredEvents,
	})
}

// 6. GET /vehicles/location/:vehicle_id
func getVehicleLocation(c *gin.Context) {
	idStr := c.Param("vehicle_id")
	vehicleID, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		RespondError(c, http.StatusBadRequest, "Invalid vehicle_id")
		return
	}

	var v Vehicle
	var lastLat, lastLon sql.NullFloat64
	var lastUpdated sql.NullString
	err = db.QueryRow(`SELECT id, vehicle_number, driver_name, vehicle_type, phone_number, last_latitude, last_longitude, last_updated, created_at FROM vehicles WHERE id = ?`,
		vehicleID).Scan(&v.ID, &v.VehicleNumber, &v.DriverName, &v.VehicleType, &v.PhoneNumber, &lastLat, &lastLon, &lastUpdated, &v.CreatedAt)
	if err != nil {
		RespondError(c, http.StatusNotFound, "Vehicle not found")
		return
	}

	if lastLat.Valid {
		v.LastLatitude = &lastLat.Float64
	}
	if lastLon.Valid {
		v.LastLongitude = &lastLon.Float64
	}
	if lastUpdated.Valid {
		v.LastUpdated = &lastUpdated.String
	}

	// Compute currently occupied geofences if vehicle has coordinates
	occupied := make([]Geofence, 0)
	if v.LastLatitude != nil && v.LastLongitude != nil {
		rows, err := db.Query(`SELECT id, name, description, category, coordinates, created_at FROM geofences`)
		if err == nil {
			defer rows.Close()
			for rows.Next() {
				var g Geofence
				var coordsJSON string
				if err := rows.Scan(&g.ID, &g.Name, &g.Description, &g.Category, &coordsJSON, &g.CreatedAt); err == nil {
					_ = json.Unmarshal([]byte(coordsJSON), &g.Coordinates)
					if PointInPolygon(*v.LastLatitude, *v.LastLongitude, g.Coordinates) {
						occupied = append(occupied, g)
					}
				}
			}
		}
	}

	RespondJSON(c, http.StatusOK, gin.H{
		"vehicle":            v,
		"occupied_geofences": occupied,
	})
}

// 7. POST /alerts/configure
func configureAlert(c *gin.Context) {
	var req struct {
		GeofenceID int64  `json:"geofence_id" binding:"required"`
		VehicleID  *int64 `json:"vehicle_id"` // null for all vehicles
		EventType  string `json:"event_type" binding:"required"` // entry, exit, both
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		RespondError(c, http.StatusBadRequest, "Invalid request body: "+err.Error())
		return
	}

	if req.EventType != "entry" && req.EventType != "exit" && req.EventType != "both" {
		RespondError(c, http.StatusBadRequest, "event_type must be 'entry', 'exit', or 'both'")
		return
	}

	// Verify geofence exists
	var gCount int
	_ = db.QueryRow(`SELECT COUNT(*) FROM geofences WHERE id = ?`, req.GeofenceID).Scan(&gCount)
	if gCount == 0 {
		RespondError(c, http.StatusBadRequest, "Referenced geofence does not exist")
		return
	}

	// Verify vehicle if specified
	if req.VehicleID != nil {
		var vCount int
		_ = db.QueryRow(`SELECT COUNT(*) FROM vehicles WHERE id = ?`, *req.VehicleID).Scan(&vCount)
		if vCount == 0 {
			RespondError(c, http.StatusBadRequest, "Referenced vehicle does not exist")
			return
		}
	}

	res, err := db.Exec(`INSERT INTO alert_rules (geofence_id, vehicle_id, event_type) VALUES (?, ?, ?)`,
		req.GeofenceID, req.VehicleID, req.EventType)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Failed to save alert rule: "+err.Error())
		return
	}

	ruleID, _ := res.LastInsertId()
	var createdAt string
	_ = db.QueryRow(`SELECT created_at FROM alert_rules WHERE id = ?`, ruleID).Scan(&createdAt)

	RespondJSON(c, http.StatusCreated, gin.H{
		"alert_rule": AlertRule{
			ID:         ruleID,
			GeofenceID: req.GeofenceID,
			VehicleID:  req.VehicleID,
			EventType:  req.EventType,
			CreatedAt:  createdAt,
		},
	})
}

// 8. GET /alerts (geofence_id and vehicle_id filtering)
func getAlerts(c *gin.Context) {
	geofenceIDStr := c.Query("geofence_id")
	vehicleIDStr := c.Query("vehicle_id")

	query := `SELECT id, geofence_id, vehicle_id, event_type, created_at FROM alert_rules WHERE 1=1`
	var args []interface{}

	if geofenceIDStr != "" {
		if gID, err := strconv.ParseInt(geofenceIDStr, 10, 64); err == nil {
			query += ` AND geofence_id = ?`
			args = append(args, gID)
		}
	}
	if vehicleIDStr != "" {
		if vID, err := strconv.ParseInt(vehicleIDStr, 10, 64); err == nil {
			query += ` AND (vehicle_id = ? OR vehicle_id IS NULL)`
			args = append(args, vID)
		}
	}
	query += ` ORDER BY id DESC`

	rows, err := db.Query(query, args...)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Database error: "+err.Error())
		return
	}
	defer rows.Close()

	rules := make([]AlertRule, 0)
	for rows.Next() {
		var r AlertRule
		var vID sql.NullInt64
		if err := rows.Scan(&r.ID, &r.GeofenceID, &vID, &r.EventType, &r.CreatedAt); err != nil {
			continue
		}
		if vID.Valid {
			val := vID.Int64
			r.VehicleID = &val
		}
		rules = append(rules, r)
	}

	RespondJSON(c, http.StatusOK, gin.H{
		"alert_rules": rules,
		"count":       len(rules),
	})
}

// 9. GET /violations/history (vehicle_id, geofence_id, start_date, end_date, limit)
func getViolationsHistory(c *gin.Context) {
	vehicleIDStr := c.Query("vehicle_id")
	geofenceIDStr := c.Query("geofence_id")
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	limitStr := c.Query("limit")

	query := `
	SELECT 
		v.id, v.vehicle_id, veh.vehicle_number, veh.driver_name,
		v.geofence_id, g.name, g.category,
		v.event_type, v.latitude, v.longitude, v.timestamp
	FROM violations v
	JOIN vehicles veh ON v.vehicle_id = veh.id
	JOIN geofences g ON v.geofence_id = g.id
	WHERE 1=1
	`
	var args []interface{}

	if vehicleIDStr != "" {
		if vID, err := strconv.ParseInt(vehicleIDStr, 10, 64); err == nil {
			query += ` AND v.vehicle_id = ?`
			args = append(args, vID)
		}
	}
	if geofenceIDStr != "" {
		if gID, err := strconv.ParseInt(geofenceIDStr, 10, 64); err == nil {
			query += ` AND v.geofence_id = ?`
			args = append(args, gID)
		}
	}
	if startDate != "" {
		query += ` AND v.timestamp >= ?`
		args = append(args, startDate)
	}
	if endDate != "" {
		query += ` AND v.timestamp <= ?`
		args = append(args, endDate)
	}

	query += ` ORDER BY v.id DESC`

	limit := 100
	if limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			limit = l
		}
	}
	query += ` LIMIT ?`
	args = append(args, limit)

	rows, err := db.Query(query, args...)
	if err != nil {
		RespondError(c, http.StatusInternalServerError, "Database error: "+err.Error())
		return
	}
	defer rows.Close()

	violations := make([]Violation, 0)
	for rows.Next() {
		var vio Violation
		if err := rows.Scan(
			&vio.ID, &vio.VehicleID, &vio.VehicleNumber, &vio.DriverName,
			&vio.GeofenceID, &vio.GeofenceName, &vio.Category,
			&vio.EventType, &vio.Latitude, &vio.Longitude, &vio.Timestamp,
		); err != nil {
			continue
		}
		violations = append(violations, vio)
	}

	RespondJSON(c, http.StatusOK, gin.H{
		"violations": violations,
		"count":      len(violations),
	})
}

// WebSocket handler
func handleWebSocket(c *gin.Context) {
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("WebSocket upgrade failed: %v", err)
		return
	}

	wsHub.register <- conn

	// Keep alive & read loop for disconnect detection
	go func() {
		defer func() {
			wsHub.unregister <- conn
		}()
		for {
			_, _, err := conn.ReadMessage()
			if err != nil {
				break
			}
		}
	}()
}

// -------------------------------------------------------------
// Main Function
// -------------------------------------------------------------

func main() {
	initDB()

	wsHub = newHub()
	go wsHub.run()

	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.Recovery())

	// Custom CORS Middleware to handle credentials and all methods
	router.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS, PUT, DELETE")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Accept, Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	})

	router.Use(ExecutionTimeMiddleware())

	// 9 Mandatory REST Endpoints
	router.POST("/geofences", createGeofence)
	router.GET("/geofences", getGeofences)

	router.POST("/vehicles", createVehicle)
	router.GET("/vehicles", getVehicles)

	router.POST("/vehicles/location", updateVehicleLocation)
	router.GET("/vehicles/location/:vehicle_id", getVehicleLocation)

	router.POST("/alerts/configure", configureAlert)
	router.GET("/alerts", getAlerts)

	router.GET("/violations/history", getViolationsHistory)

	// WebSocket endpoint
	router.GET("/ws/alerts", handleWebSocket)

	// Health check
	router.GET("/health", func(c *gin.Context) {
		RespondJSON(c, http.StatusOK, gin.H{"status": "healthy", "service": "mapup-geofencing-api"})
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("MapUp Geofencing Server starting on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatalf("Server failed to run: %v", err)
	}
}

