# 🚀 LogPulse — Real-Time Log Monitoring Dashboard

A containerized, multi-service log monitoring platform. Any running application sends logs → the system collects, parses, stores, and displays them live on a dashboard with real-time alerts on ERROR/CRITICAL events.

**Deploy with a single command:** `docker compose up --build`

---

## 📐 Architecture

```
┌─────────────────┐     TCP:5000      ┌─────────────────┐
│   Application   │ ───────────────▶  │  Log Collector   │
│  (any service)  │   raw log line    │   (Node.js)      │
└─────────────────┘                   └────────┬─────────┘
                                               │ RPUSH
                                               ▼
                                      ┌─────────────────┐
                                      │     Redis 7      │
                                      │   "log-queue"    │
                                      └────────┬─────────┘
                                               │ BLPOP
                                               ▼
                                      ┌─────────────────┐
                                      │   Log Parser     │
                                      │ (Spring Boot)    │
                                      │  Regex → struct  │
                                      └────────┬─────────┘
                                               │ save
                                               ▼
                                      ┌─────────────────┐
                              ┌──────▶│   MongoDB 7      │◀──────┐
                              │       │  "logs" / alerts  │       │
                              │       └─────────────────┘       │
                              │                                   │
                     ┌────────┴────────┐              ┌───────────┴──────┐
                     │  Alert Service   │              │    Dashboard     │
                     │   (Node.js)      │              │  (Express + UI)  │
                     │ poll ERROR/CRIT  │              │  REST API + live │
                     └──────────────────┘              │  feed + graphs   │
                                                       └──────────────────┘
                                                          http://localhost:3000
```

---

## 📋 Prerequisites

| Tool           | Version   |
|----------------|-----------|
| Docker         | 20.10+    |
| Docker Compose | v2.0+     |
| Java (dev)     | 17        |
| Maven (dev)    | 3.9+      |

> Docker and Docker Compose are the only requirements for running the full stack.
> Java and Maven are only needed for local development of the log-parser.

---

## ⚡ Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/your-username/log-monitoring.git
cd log-monitoring

# 2. Build and start all services
docker compose up --build

# 3. Wait for health checks to pass (30-60 seconds)
# Watch for: "logpulse-dashboard | [Dashboard] Server running on http://0.0.0.0:3000"

# 4. Open the dashboard
open http://localhost:3000
```

---

## 📤 Sending Test Logs

Use `nc` (netcat) to send logs to the collector on port 5000:

```bash
# Single log entry
echo "2025-04-18 14:23:01 ERROR payment-service Connection refused" | nc localhost 5000

# Multiple log entries
echo "2025-04-18 14:23:01 INFO auth-service User login successful
2025-04-18 14:23:02 WARN cache-service Cache miss rate above 80%
2025-04-18 14:23:03 ERROR payment-service Connection timeout
2025-04-18 14:23:04 CRITICAL database-service Disk usage at 98%
2025-04-18 14:23:05 DEBUG api-gateway Health check passed" | nc localhost 5000

# Continuous random logs (bash loop)
while true; do
  LEVELS=("INFO" "WARN" "ERROR" "CRITICAL" "DEBUG")
  SERVICES=("payment-service" "auth-service" "api-gateway" "user-service" "cache-service")
  MSGS=("Connection refused" "Timeout exceeded" "Request processed" "Cache miss" "Disk full")
  LEVEL=${LEVELS[$RANDOM % ${#LEVELS[@]}]}
  SVC=${SERVICES[$RANDOM % ${#SERVICES[@]}]}
  MSG=${MSGS[$RANDOM % ${#MSGS[@]}]}
  TS=$(date '+%Y-%m-%d %H:%M:%S')
  echo "$TS $LEVEL $SVC $MSG" | nc localhost 5000
  sleep 1
done
```

---

## 🖥️ Dashboard

Open **http://localhost:3000** in your browser.

### Features
- **Live Log Feed** — Auto-refreshes every 2 seconds with color-coded severity
- **Error Rate Graph** — Bar chart showing errors per minute over the last 60 minutes
- **Filter Controls** — Filter by log level, service name, or text search
- **Alerts Panel** — Real-time sidebar showing latest 20 ERROR/CRITICAL alerts
- **Stats Bar** — Live counters for total logs, errors, critical events, and alerts

---

## 🧪 Running Tests (Log Parser)

```bash
cd log-parser

# Run tests only
./mvnw test

# Full build + test
./mvnw clean verify

# Generate test reports
# Reports at: target/surefire-reports/
```

### Test Coverage
| Test Case                    | Description                                       |
|------------------------------|---------------------------------------------------|
| Valid log parsing             | Correct timestamp, level, service, message         |
| ERROR level                  | Level field equals "ERROR"                         |
| CRITICAL level               | Level field equals "CRITICAL"                      |
| All 5 severity levels        | DEBUG, INFO, WARN, ERROR, CRITICAL                 |
| Malformed input              | Returns UNKNOWN level, raw string as message       |
| Empty string                 | No exception, returns UNKNOWN entry                |
| Null input                   | No exception, returns UNKNOWN entry                |

---

## 🔄 CI/CD Pipelines

### GitHub Actions (`.github/workflows/ci.yml`)

Triggered on push/PR to `main`:
1. **Build & Test** — Sets up Java 17, caches Maven, runs `mvn clean verify`
2. **Docker Build & Push** — Builds all images and pushes to GHCR (main branch only)

### Jenkins (`Jenkinsfile`)

Declarative pipeline with 6 stages:
1. **Checkout** — Clone repository
2. **Build** — Maven package (skip tests)
3. **Test** — Maven test + Surefire reports
4. **Dockerize** — `docker compose build`
5. **Push** — `docker compose push`
6. **Deploy** — `docker compose up -d --remove-orphans`

---

## 🔧 Environment Variables

| Variable                    | Service        | Default                           | Description                    |
|-----------------------------|----------------|-----------------------------------|--------------------------------|
| `REDIS_HOST`                | collector, parser | `redis`                         | Redis hostname                 |
| `REDIS_PORT`                | collector, parser | `6379`                          | Redis port                     |
| `MONGO_URI`                 | parser, alerts, dashboard | `mongodb://mongodb:27017/logsdb` | MongoDB connection string |
| `TCP_PORT`                  | collector      | `5000`                            | TCP listener port              |
| `PORT`                      | dashboard      | `3000`                            | Dashboard HTTP port            |
| `SPRING_DATA_MONGODB_URI`   | parser         | `mongodb://mongodb:27017/logsdb`  | Spring MongoDB URI             |
| `SPRING_DATA_REDIS_HOST`    | parser         | `redis`                           | Spring Redis host              |
| `SPRING_DATA_REDIS_PORT`    | parser         | `6379`                            | Spring Redis port              |

---

## 🏗️ Project Structure

```
log-monitoring/
├── log-collector/          # TCP listener → Redis
│   ├── index.js
│   ├── Dockerfile
│   └── package.json
├── log-parser/             # Redis → Parse → MongoDB (Spring Boot)
│   ├── src/main/java/com/logparser/
│   │   ├── LogParserApplication.java
│   │   ├── service/LogParserService.java
│   │   └── model/LogEntry.java
│   ├── src/test/java/com/logparser/
│   │   └── LogParserServiceTest.java
│   ├── pom.xml
│   ├── mvnw
│   └── Dockerfile
├── alert-service/          # MongoDB watcher → alerts
│   ├── index.js
│   ├── Dockerfile
│   └── package.json
├── dashboard/              # Express + static HTML dashboard
│   ├── server.js
│   ├── public/
│   │   ├── index.html
│   │   ├── style.css
│   │   └── app.js
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
├── Jenkinsfile
├── .github/workflows/ci.yml
└── README.md
```

---

## 🛑 Stopping the Stack

```bash
# Stop all services
docker compose down

# Stop and remove volumes (clears all data)
docker compose down -v
```

---

## 📝 License

MIT
