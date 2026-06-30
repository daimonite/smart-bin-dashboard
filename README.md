# Smart Solid-Waste Bin Fill-Level Monitoring — Full Build Guide

This is a complete working system: 2x ESP32 (one on the bin with an ultrasonic
sensor + LoRa transmitter, one as a LoRa-to-WiFi gateway), a Node.js + MySQL
backend, and an HTML/CSS/JS dashboard with login and an admin page.

## How data flows

```
[Ultrasonic sensor] -> [ESP32 #1: sensor node] --LoRa--> [ESP32 #2: gateway]
                                                              |
                                                         WiFi (HTTP POST)
                                                              v
                                                  [Node.js + Express backend]
                                                              |
                                                         MySQL database
                                                              |
                                                  Socket.io (real-time push)
                                                              v
                                                [Browser dashboard (you)]
```

## File structure

```
smart-bin-dashboard/
├── backend/
│   ├── config/db.js              MySQL connection pool
│   ├── controllers/              business logic (auth, sensors, bins/routes)
│   ├── middleware/authMiddleware.js   JWT + device-key checks
│   ├── routes/                   API endpoint definitions
│   ├── models/seedAdmin.js       creates your first login
│   ├── server.js                 app entry point
│   ├── package.json
│   └── .env.example              copy to .env and fill in
├── database/
│   └── schema.sql                run this in MySQL first
├── frontend/
│   ├── login.html
│   ├── dashboard.html
│   ├── admin.html
│   ├── css/style.css
│   └── js/ (config.js, auth.js, login.js, dashboard.js, admin.js)
└── esp32/
    ├── sensor_node/sensor_node.ino     goes on the bin
    └── lora_gateway/lora_gateway.ino   goes at your WiFi-connected base
```

## Step 1 — Set up MySQL

1. Install MySQL if you don't have it, then log in: `mysql -u root -p`
2. Run the schema file: `mysql -u root -p < database/schema.sql`
   This creates the `smart_bin_db` database, all 4 tables, and seeds 5 demo
   bins so you have something to look at immediately.

## Step 2 — Set up the backend

```bash
cd backend
npm install
cp .env.example .env
```

Open `.env` and fill in:
- `DB_PASSWORD` — your MySQL root password
- `JWT_SECRET` — any long random string
- `DEVICE_API_KEY` — any string; you'll paste this same value into the
  gateway ESP32 sketch later, it's how the backend knows requests really
  come from your gateway and not a random script.

Create your first login:
```bash
npm run seed:admin
```
This prints a username/password (`admin` / `admin123`). Log in with it once
your dashboard is running, then immediately create a proper admin account
from the Admin page and delete the seed one.

Start the backend:
```bash
npm run dev      # auto-restarts on changes (needs nodemon, included)
# or
npm start
```
You should see `✅ MySQL connected` and `🚮 Smart Bin backend running on port 5000`.

## Step 3 — Run the dashboard

The frontend is plain HTML/CSS/JS, no build step needed. Easiest way to
serve it locally:

```bash
cd frontend
npx serve .          # or: python3 -m http.server 8080
```

Before opening it, check `frontend/js/config.js` — `API_BASE_URL` must point
at your backend (`http://localhost:5000` for local testing).

Open the printed URL, e.g. `http://localhost:8080/login.html`, and sign in
with the admin account from Step 2. You'll land on `dashboard.html` and see
the 5 demo bins with 0% fill level (no readings yet).

## Step 4 — Flash the two ESP32 boards

In the Arduino IDE, install these libraries via **Sketch > Include Library >
Manage Libraries**:
- `LoRa` by Sandeep Mistry
- `ArduinoJson` by Benoit Blanchon (gateway only)

**ESP32 #1 — sensor node** (`esp32/sensor_node/sensor_node.ino`)
- Wire the ultrasonic sensor and LoRa module per the comments at the top of
  the file (adjust GPIO pins to your exact board).
- Set `SENSOR_ID` to match a `sensor_id` you've registered in the Admin page
  (the demo data already has `BIN01`–`BIN05`).
- Mount the sensor pointing straight down at the waste surface, sensor face
  level with the top rim of the bin.

**ESP32 #2 — LoRa gateway** (`esp32/lora_gateway/lora_gateway.ino`)
- Wire only the LoRa module (no ultrasonic sensor here).
- Set `WIFI_SSID` / `WIFI_PASSWORD`.
- Set `BACKEND_URL` to your computer's **LAN IP**, not `localhost` — e.g.
  `http://192.168.1.50:5000/api/sensors/data`. Find your LAN IP with
  `ipconfig` (Windows) or `ifconfig`/`ip a` (Mac/Linux).
- Set `DEVICE_API_KEY` to exactly match `DEVICE_API_KEY` in `backend/.env`.

Both sketches use frequency `433E6` — change this to `868E6` or `915E6` to
match your specific LoRa module/region if needed, and make sure both
sketches use the *same* frequency.

Open the Serial Monitor (115200 baud) on each board to confirm:
- Sensor node prints `Sending: {"sensor_id":"BIN01","distance_cm":...}`
- Gateway prints `LoRa packet received:` followed by `Backend response: 201`

Once you see `201`, refresh the dashboard — that bin's gauge will update,
and if you have Socket.io connected it updates automatically within seconds.

## Step 5 — Test without hardware (optional, useful for development)

You can simulate a sensor node with curl while your real hardware isn't
ready yet:

```bash
curl -X POST http://localhost:5000/api/sensors/data \
  -H "Content-Type: application/json" \
  -H "x-api-key: change_this_device_key" \
  -d '{"sensor_id":"BIN01","distance_cm":25}'
```

With a 100cm-tall bin (the default), `distance_cm: 25` means the waste is
75cm deep → fill level 75%.

## Do you need login + an admin page?

Yes — and it's already built in. Reasons this matters for your project:

- **Multiple stakeholders, different needs.** Your brief lists the City
  Council waste team as the *primary operator* and contractors who need
  routing info — but market vendors and the public shouldn't be able to
  edit bin thresholds or see every user account. Role-based access
  (`admin` vs `operator`) keeps that boundary clean.
- **Data integrity.** Anyone who could reach the dashboard without logging
  in could also potentially hit the API and corrupt sensor data or delete
  bins. JWT-protected routes prevent that.
- **It's an easy mark for evaluation.** "Login and admin page" demonstrates
  you understood the system needs both operational users and an
  administrative layer — this is normal for any real council/municipal
  software deliverable.

What's included:
- `login.html` — username/password, issues a JWT.
- `dashboard.html` — open to any logged-in user (admin or operator):
  live bin grid, summary stats, and the route recommendation table.
- `admin.html` — **admin role only** (enforced both by hiding the nav link
  and by a hard redirect if a non-admin opens the URL directly, plus the
  backend rejects non-admin requests too): register/delete bins, create
  and delete dashboard users.

## Mapping to your deliverables

| # | Deliverable | Where it lives |
|---|---|---|
| 1 | Sensor node prototype (5+ units, LoRa) | `esp32/sensor_node/sensor_node.ino`, 5 demo bins seeded in `database/schema.sql` |
| 2 | Real-time fill-level dashboard | `frontend/dashboard.html` + Socket.io live updates |
| 3 | Route optimisation module | `GET /api/route/recommendation` in `binController.js` (nearest-neighbour heuristic) |
| 4 | Network architecture & deployment report | Use the data-flow diagram above as your starting point |
| 5 | Collection efficiency comparison analysis | Query the `readings`/`alerts` tables to compare "fixed schedule" vs "alert-triggered" collection trips over your pilot period |

## Common issues

- **"MySQL connection failed"** → check `DB_PASSWORD` in `.env`, and that
  MySQL is actually running (`sudo service mysql status` on Linux).
- **Gateway prints `Backend response: -1`** → wrong `BACKEND_URL` IP, or
  your PC's firewall is blocking port 5000. Make sure both ESP32 and PC are
  on the same WiFi network.
- **Dashboard shows bins but fill level never changes** → check the gateway
  Serial Monitor for `201` responses; if it shows `404`, the `sensor_id` in
  the ESP32 sketch doesn't match any bin registered in the Admin page.
- **CORS errors in the browser console** → the backend already has `cors()`
  enabled for all origins; double-check `API_BASE_URL` in
  `frontend/js/config.js` has no typo and matches the backend's actual port.
