# SkyBook — Flight Seat Booking System

A full-stack flight seat reservation application built with **React, Node.js, Express, and MySQL 8 (InnoDB)**. Users can register, log in, search flights, view seat availability, reserve multiple seats, confirm or cancel bookings, and view booking history.

The key backend feature is **concurrency-safe seat reservation** using MySQL transactions and `SELECT ... FOR UPDATE` row locks, designed to prevent two competing booking requests from reserving the same seat.

> **Project status:** Working local-development application. The booking protocol and concurrency tests cover the primary double-booking scenario, but additional hardening is required before production deployment (see [Known limitations](#known-limitations-and-future-improvements)). This project uses sample flight data, not live airline inventory or payment processing.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, Axios, Lucide React |
| Backend | Node.js, Express, `mysql2` (raw SQL), Zod |
| Authentication | bcrypt, JSON Web Tokens (`jsonwebtoken`) |
| Database | MySQL 8, InnoDB |
| Security middleware | CORS, Helmet, express-rate-limit |
| Testing | Jest, Supertest |
| Local database runtime | Docker (or an existing MySQL 8 server) |

## Features

- User registration and login with bcrypt password hashing and JWT authentication
- Flight search by origin, destination, and date, with pagination
- Per-flight seat inventory and availability
- Authenticated booking of one or more seats (up to six per request)
- Transactional reservation with row-level locking and conflict responses
- Booking confirmation and cancellation; cancellation releases reserved seats
- Authenticated booking history (`GET /bookings/me`)
- Automated API, booking lifecycle, and concurrent-request tests

## Architecture

```mermaid
flowchart TD
    UI[React / Vite frontend] -->|HTTP + JSON| API[Express REST API]
    API --> ROUTES[Routes]
    ROUTES --> CONTROLLERS[Controllers / Validation]
    CONTROLLERS --> SERVICES[Services / Business logic]
    SERVICES --> POOL[mysql2 connection pool]
    POOL --> DB[(MySQL 8 / InnoDB)]
    ROUTES --> AUTH[JWT authentication middleware]
```

The backend separates **routes**, **controllers**, **services**, **middleware**, and the **database connection pool**. Transactions use one acquired MySQL connection from `BEGIN` through `COMMIT` or `ROLLBACK`.

## Database schema

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : creates
    AIRPORTS ||--o{ FLIGHTS : origin_of
    AIRPORTS ||--o{ FLIGHTS : destination_of
    FLIGHTS ||--o{ SEATS : contains
    FLIGHTS ||--o{ BOOKINGS : booked_on
    BOOKINGS ||--o{ BOOKING_ITEMS : contains
    SEATS ||--o{ BOOKING_ITEMS : referenced_by

    USERS {
      int id PK
      varchar name
      varchar email UK
      varchar password_hash
      timestamp created_at
    }
    AIRPORTS {
      char code PK
      varchar city
      varchar name
    }
    FLIGHTS {
      int id PK
      varchar flight_no
      char origin_code FK
      char dest_code FK
      datetime departure_time
      datetime arrival_time
      decimal price
    }
    SEATS {
      int id PK
      int flight_id FK
      varchar seat_no
      enum status
    }
    BOOKINGS {
      int id PK
      int user_id FK
      int flight_id FK
      enum status
      timestamp created_at
    }
    BOOKING_ITEMS {
      int id PK
      int booking_id FK
      int flight_id FK
      int seat_id FK
    }
```

Notable constraints and indexes:

- `users.email` is unique.
- `seats` uses `UNIQUE(flight_id, seat_no)` to prevent duplicate seat labels within one flight.
- `flights` has a composite search index on `(origin_code, dest_code, departure_time)`.
- Foreign keys preserve relationships among flights, seats, bookings, and booking items; composite foreign keys also ensure a booking's referenced seats belong to the same flight.
- `seats.status` is `AVAILABLE` or `BOOKED`; `bookings.status` is `PENDING`, `CONFIRMED`, or `CANCELLED`.

SQL definitions are in `src/db/schema.sql`.

## How double-booking is prevented

When a client calls `POST /bookings`:

1. JWT middleware authenticates the request. The user ID comes from the verified token, not the request body.
2. The service acquires **one MySQL connection** and starts a transaction.
3. It sorts requested seat IDs to reduce deadlock risk.
4. It reads each requested seat using `SELECT ... FOR UPDATE`, acquiring row locks and verifying that the seat belongs to the flight and remains `AVAILABLE`.
5. If any seat is missing or unavailable, the transaction rolls back and the API returns **409 Conflict**.
6. Otherwise, the service updates the seats to `BOOKED`, inserts a `PENDING` booking, and adds its `booking_items`.
7. It commits the transaction, making all the changes visible together.

Another transaction attempting to lock the same seat must wait. Once the first transaction commits, the second sees the updated seat status and cannot reserve it again through this booking path. Booking failures don't leave partially completed reservations.

**Important:** This guarantee assumes seat allocation follows the transactional locking protocol. The current schema does **not** independently enforce a unique *active* owner for each seat across historical booking items. A stronger database ownership constraint and tests of all mutation paths are future work.

## API reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | No | Basic server health response |
| POST | `/auth/register` | No | Register a user |
| POST | `/auth/login` | No | Login and get JWT |
| GET | `/auth/me` | Yes | Verify token and return user ID |
| GET | `/flights?from=BLR&to=DEL&date=2026-12-10&page=1&limit=10` | No | Filter and paginate flights |
| GET | `/flights/:id/seats` | No | List seats and availability |
| POST | `/bookings` | Yes | Reserve one or more seats |
| PATCH | `/bookings/:id/confirm` | Yes | Confirm a pending booking |
| PATCH | `/bookings/:id/cancel` | Yes | Cancel and release seats |
| GET | `/bookings/me` | Yes | Retrieve the logged-in user's bookings |

Protected routes expect `Authorization: Bearer <JWT>`.

Example booking request:

```http
POST /bookings
Authorization: Bearer <JWT>
Content-Type: application/json
```

```json
{
  "flightId": 11,
  "seatIds": [301, 302]
}
```

Use flight and seat IDs returned from your running database; those above are examples.

Typical responses include **200 OK** for successful reads and updates, **201 Created** for registration and reservation, **400 Bad Request** for invalid input, **401 Unauthorized** for missing/invalid credentials, **404 Not Found** for inaccessible/nonexistent resources, and **409 Conflict** for unavailable seats or invalid booking state changes.

## Local setup (Windows / PowerShell)

### Requirements

- Node.js (LTS; Node 18+ for the optional manual `fetch` test)
- npm
- Docker Desktop with Docker Engine running, **or** a separately installed MySQL 8 server

### 1. Install backend dependencies

From the repository root:

```powershell
npm install
```

### 2. Start MySQL in Docker

This maps port **3307** on the PC to port **3306** inside the container, avoiding a conflict with an existing local MySQL installation:

```powershell
docker run --name flight-mysql -e MYSQL_ROOT_PASSWORD=rootpass -e MYSQL_DATABASE=flight_booking -p 127.0.0.1:3307:3306 -v flight_mysql_data:/var/lib/mysql -d mysql:8.0
```

If you already created the container, run `docker start flight-mysql` instead. The named Docker volume persists data across container recreation. `rootpass` is a **development-only** example; do not use it in deployment.

### 3. Configure environment variables

Create `.env` at the repository root (use `.env.example` as a reference):

```dotenv
NODE_ENV=development
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=root
DB_PASSWORD=rootpass
DB_NAME=flight_booking
JWT_SECRET=PASTE_A_LONG_RANDOM_SECRET_HERE
JWT_EXPIRES_IN=1h
FRONTEND_URL=http://localhost:5173
```

Generate a secret locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit `.env` or `.env.test` to Git.

### 4. Create tables

Run from the repository root:

```powershell
Get-Content .\src\db\schema.sql -Raw | docker exec -i flight-mysql mysql -uroot -prootpass flight_booking
```

Run this once on a **fresh database**. The schema contains `CREATE TABLE` statements and is not designed to reapply over populated tables.

### 5. Seed sample flights and seats

```powershell
npm run seed
```

The seed data provides **5 Indian airports**, **5 sample domestic flights**, and **30 seats per flight** (150 seats total). **Do not rerun seeding on populated data**: the original seed inserts flight rows each time, and a later guard may reject a repeat run. The sample schedules are not live flights.

### 6. Start the backend

```powershell
npm run dev
```

Backend: `http://localhost:3000`  
Health: `http://localhost:3000/health`

### 7. Start the frontend

In a second terminal:

```powershell
cd client
npm install
npm run dev
```

Frontend: `http://localhost:5173`

Register an account, log in, search flights, select a seat, submit a booking, and confirm or cancel it from **My Bookings**.

## Testing

The project uses **Jest + Supertest**. The last user-reported full-suite result was **4 passing test suites and 15 passing tests**; rerun tests after any changes.

Create a dedicated test database:

```powershell
docker exec -it flight-mysql mysql -uroot -prootpass -e "CREATE DATABASE IF NOT EXISTS flight_booking_test;"
Get-Content .\src\db\schema.sql -Raw | docker exec -i flight-mysql mysql -uroot -prootpass flight_booking_test
```

Create `.env.test` with `NODE_ENV=test`, the same Docker connection values, `DB_NAME=flight_booking_test`, and a separate `JWT_SECRET`. The Jest setup guards against accidentally using the development database.

Run the suite:

```powershell
npm test
```

Run concurrency tests alone:

```powershell
npm test -- tests/concurrency.test.js
```

The concurrency integration test creates two authenticated users and one available seat, fires two overlapping booking requests, checks for **one 201 and one 409**, and verifies exactly one active booking references the seat. Concurrency tests are evidence for the tested scenario, not a substitute for comprehensive load testing or formal correctness guarantees.

Run a frontend production build:

```powershell
cd client
npm run build
```

## Project structure

```text
flight-seat-booking/
├── src/
│   ├── db/                 # pool.js, schema.sql, seed.js
│   ├── routes/             # auth, flight, booking routes
│   ├── controllers/        # request validation, HTTP responses
│   ├── services/           # SQL and business logic
│   ├── middleware/         # JWT verification, error handling
│   ├── app.js              # Express app and middleware
│   └── server.js           # startup and DB connectivity
├── client/
│   ├── src/                # React UI, API client, styles
│   └── package.json
├── tests/                   # Jest/Supertest and concurrency tests
├── jest.config.js
├── .env.example
├── .gitignore
└── package.json
```

## Known limitations and future improvements

- **Booking idempotency:** Add client request IDs/idempotency keys to safely handle retries and ambiguous commit outcomes.
- **Pending reservation expiry:** Introduce a hold expiration time and a reliable release process so abandoned pending reservations don't lock seats indefinitely.
- **Database-level active ownership:** Explicitly enforce only one *active* booking per seat, while preserving cancelled booking history; consider an active reservation table or a dedicated ownership field with carefully designed constraints.
- **Transaction reliability:** Expand deadlock, lock-timeout, and failure-injection tests; use robust connection handling when transaction/commit outcomes are uncertain.
- **Security:** Replace development root DB credentials with a least-privilege account; use HTTPS, hardened JWT/session handling, rate limits, and appropriate token storage for production.
- **Dates and international flights:** The current sample uses Indian-local departure times. For wider use, store well-defined UTC timestamps and airport time-zone identifiers.
- **Frontend and operations:** Add richer loading/error states, pagination UX, deployment configuration, monitoring, and CI.
- **No payment integration:** `CONFIRMED` is a booking state, not evidence of a completed payment.

## Interview talking point

> I built a full-stack flight seat booking application with Express, React, and MySQL. The central problem was preventing double booking under concurrent requests. I implemented InnoDB transactions with row-level locking using `SELECT ... FOR UPDATE`, so a competing request waits and rechecks availability before booking. I also added foreign keys, indexes, JWT authentication, and Jest/Supertest tests that issue overlapping booking requests and verify the resulting database state.

## License

Add a `LICENSE` file if you intend to publish this repository under an open-source license.
