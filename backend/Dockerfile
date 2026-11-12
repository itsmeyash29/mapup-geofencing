# Multi-stage build for Go Backend
FROM golang:1.23-alpine AS builder

WORKDIR /app

# Install git and ca-certificates if needed
RUN apk add --no-cache git ca-certificates

# Cache dependencies
COPY go.mod go.sum ./
RUN go mod download

# Copy source code and build statically
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o server main.go

# Production runtime image
FROM alpine:3.20

WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata

COPY --from=builder /app/server /app/server

# Directory for persistent SQLite storage
RUN mkdir -p /data

ENV PORT=8080
ENV DB_PATH=/data/geofencing.db

EXPOSE 8080

CMD ["/app/server"]

