# RideNow — Smart Ride Booking & Bus Ticket Reservation Platform

RideNow is a full-stack MERN transportation platform connecting **Riders**, **Drivers**, **Bus Operators**, and **Administrators** in a single unified web application with real-time Socket.IO tracking, automated driver matching, dynamic fare estimation, atomic bus seat locking, verified test-mode payments, and administrative oversight.

---

## Folder Structure

```text
ridenow/
├── client/
│   ├── src/
│   │   ├── components/       # Navbar, Footer, RideMap (Leaflet), PaymentModal, ConfirmDialog, Charts
│   │   ├── context/          # AuthContext (JWT + Socket.IO), ToastContext
│   │   ├── dashboards/       # rider/, driver/, operator/, admin/
│   │   ├── pages/            # LandingPage, LoginPage, RegisterPage, Driver/Operator Register, BusBookingPage
│   │   ├── services/         # Axios API client
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── server/
│   ├── config/               # db.js (MongoDB + dev memory-server fallback)
│   ├── controllers/          # auth, rider, driver, ride, bus, operator, payment, admin
│   ├── middleware/           # JWT auth, RBAC, Multer uploads, validation & error handlers
│   ├── models/               # 17 Mongoose schemas with indexes & validation
│   ├── routes/               # RESTful API route groups
│   ├── services/             # fareService, driverMatchingService, paymentService, notificationService, auditService
│   ├── sockets/              # Authenticated Socket.IO rooms & real-time events
│   ├── tests/                # End-to-end API integration suite (node:test)
│   ├── utils/                # helpers.js, seed.js
│   ├── validators/           # express-validator rules
│   ├── .env.example
│   ├── package.json
│   └── server.js
└── README.md
```

---

## Setup Instructions

### Prerequisites
- **Node.js** v18+ (tested on v24.21.0)
- **MongoDB** 6.0+ / MongoDB Atlas URI (in `development`, if local `mongod` is not running on `127.0.0.1:27017`, `server/config/db.js` automatically starts an embedded persistent development MongoDB instance via `mongodb-memory-server` unless `USE_MEMORY_DB_FALLBACK=false`).

### 1. Backend Setup
```bash
cd server
cp .env.example .env
npm install
npm run seed      # Optional: server also auto-seeds on first startup if database is empty
npm run dev       # Starts API + Socket.IO on http://localhost:5000
```

### 2. Frontend Setup
```bash
cd client
cp .env.example .env
npm install
npm run dev       # Starts Vite app on http://localhost:5173
```

---

## Environment Variables

### `server/.env.example`
- `PORT` — Backend port (`5000`)
- `NODE_ENV` — `development` | `production` | `test`
- `MONGO_URI` — MongoDB connection string (`mongodb://127.0.0.1:27017/ridenow`)
- `USE_MEMORY_DB_FALLBACK` — `true` (dev fallback if local `mongod` is unavailable)
- `JWT_SECRET` — Secret key for signing JWT tokens
- `JWT_EXPIRES_IN` — Token lifetime (e.g. `7d`)
- `CLIENT_URL` — Allowed frontend origin (`http://localhost:5173`)
- `MAP_PROVIDER`, `MAP_API_KEY` — Configurable map provider (`osm` | `mapbox` | `google`)
- `PAYMENT_GATEWAY_MODE`, `PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_KEY_SECRET`, `PAYMENT_WEBHOOK_SECRET`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` — Optional email notifications (falls back to console log in dev)
- `DRIVER_OFFER_TIMEOUT_SEC` — Reassignment timeout in seconds (`25`)
- `BUS_SEAT_LOCK_MINUTES` — Temporary seat reservation hold duration (`10`)

### `client/.env.example`
- `VITE_API_URL` — Backend API base URL (`http://localhost:5000/api`)
- `VITE_SOCKET_URL` — Socket.IO URL (`http://localhost:5000`)
- `VITE_MAP_PROVIDER`, `VITE_MAP_API_KEY` — Map provider & key
- `VITE_PAYMENT_MODE` — `test` | `live`

---

## Sample Test Accounts (Seeded Automatically)

Password for all seeded accounts: **`RideNow@123`**

| Role | Email | Notes |
| --- | --- | --- |
| **Rider** | `rider@ridenow.com` | Pre-seeded ride & bus history |
| **Rider 2** | `rohan@ridenow.com` | Secondary rider for concurrency testing |
| **Driver (Cab)** | `driver.cab@ridenow.com` | Approved & Online |
| **Driver (Auto)** | `driver.auto@ridenow.com` | Approved & Online |
| **Driver (Bike)** | `driver.bike@ridenow.com` | Approved & Online |
| **Driver (Pending)** | `driver.pending@ridenow.com` | Pending admin approval |
| **Bus Operator** | `operator@ridenow.com` | Approved (`GreenLine Travels`) |
| **Operator (Pending)** | `operator.pending@ridenow.com` | Pending admin approval |
| **Administrator** | `admin@ridenow.com` | Full admin command center access (`/admin/login`) |

Sample Promo Codes:
- `RIDENOW20` — 20% off local rides (up to ₹100)
- `BUSFIRST150` — Flat ₹150 off bus bookings above ₹700

---

## REST API Overview

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **Riders**: `GET/PUT /api/riders/profile`, `GET /api/riders/bookings`, `GET/PUT /api/riders/notifications`, `POST/GET /api/riders/complaints`, `POST /api/riders/reviews`
- **Drivers**: `POST /api/drivers/register` (multipart), `GET/PUT /api/drivers/profile`, `PUT /api/drivers/availability`, `PUT /api/drivers/location`, `GET /api/drivers/requests`, `PUT /api/drivers/requests/:id/accept|reject`, `PUT /api/drivers/rides/:id/status`, `GET /api/drivers/history`
- **Rides**: `POST /api/rides/estimate`, `POST /api/rides/book`, `POST /api/rides/:id/retry-match`, `GET /api/rides/:id`, `GET /api/rides/:id/track`, `PUT /api/rides/:id/cancel`, `POST /api/rides/:id/messages`
- **Buses & Reservations**: `GET /api/buses/cities`, `GET /api/buses/search`, `GET /api/buses/:id`, `GET /api/buses/:id/seats`, `POST /api/bus-bookings/lock-seats`, `POST /api/bus-bookings/confirm`, `GET /api/bus-bookings/:id`, `PUT /api/bus-bookings/:id/cancel`
- **Operators**: `POST /api/operators/register`, `GET /api/operators/dashboard`, `POST/PUT/DELETE /api/operators/buses`, `POST /api/operators/routes`, `POST/PUT /api/operators/schedules`
- **Payments**: `POST /api/payments/create`, `POST /api/payments/verify`, `POST /api/payments/webhook`, `GET /api/payments/invoice/:bookingType/:bookingId`
- **Admin**: `GET /api/admin/dashboard`, `GET/PUT /api/admin/users`, `GET/PUT /api/admin/drivers`, `GET/PUT /api/admin/operators`, `GET /api/admin/vehicles`, `PUT /api/admin/pricing/:category`, `GET /api/admin/rides`, `GET /api/admin/buses`, `GET /api/admin/payments`, `POST /api/admin/payments/:id/refund`, `GET/POST/PUT /api/admin/promotions`, `GET/PUT /api/admin/safety|complaints`, `GET /api/admin/reports`

---

## External Integrations & Keys

1. **Maps**: Defaults to OpenStreetMap (`MAP_PROVIDER=osm`, no API key required). Set `MAP_PROVIDER=mapbox` + `MAP_API_KEY` / `VITE_MAP_API_KEY` for Mapbox tiles.
2. **Payment Gateway**: Configured with HMAC-SHA256 verified `PAYMENT_GATEWAY_MODE=test` out of the box. For Razorpay or Stripe in production, configure `PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_KEY_SECRET`, and `PAYMENT_WEBHOOK_SECRET`.
3. **Email (SMTP)**: Optional (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`). When omitted in development, password reset links are logged cleanly to the server console.

---

## Testing & Verification

Run backend integration tests:
```bash
cd server
npm test
```

Build frontend production bundle:
```bash
cd client
npm run build
```

---

## Deployment Checklist
1. Set `NODE_ENV=production`, `USE_MEMORY_DB_FALLBACK=false`, and a production `MONGO_URI` (e.g., MongoDB Atlas).
2. Generate strong secrets for `JWT_SECRET` and `PAYMENT_WEBHOOK_SECRET`.
3. Set `CLIENT_URL` and `VITE_API_URL` / `VITE_SOCKET_URL` to your deployed domains over HTTPS.
4. Build the client (`npm run build` in `client/`) and serve via Nginx, Vercel, or Node static hosting alongside the Express API server.

## Project Demonstration Video

Watch the complete RideNow project demonstration:

[▶ Watch RideNow Project Demo](https://drive.google.com/file/d/1sMowXdCv-T-3BXjAqr53LCGNLGX2QnD5/view?usp=sharing)
