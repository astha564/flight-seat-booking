
const request = require("supertest");
const jwt = require("jsonwebtoken");

const app = require("../src/app");
const pool = require("../src/db/pool");

let userId;
let flightId;
let seatIds = [];
let token;
let bookingId;

beforeAll(async () => {
  // Create a test user
  const [user] = await pool.execute(
    `INSERT INTO users (name, email, password_hash)
     VALUES (?, ?, ?)`,
    [
      "Booking Test User",
      `booking-${Date.now()}@example.com`,
      "test-only-hash"
    ]
  );

  userId = user.insertId;

  token = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: "1h", algorithm: "HS256" }
  );

  // Create a test flight
  await pool.execute(
    `INSERT INTO airports (code, city, name)
     VALUES ('TST', 'Test City', 'Test Airport')
     ON DUPLICATE KEY UPDATE name = VALUES(name)`
  );

  await pool.execute(
    `INSERT INTO airports (code, city, name)
     VALUES ('DST', 'Destination City', 'Destination Airport')
     ON DUPLICATE KEY UPDATE name = VALUES(name)`
  );

  const [flight] = await pool.execute(
    `INSERT INTO flights
     (flight_no, origin_code, dest_code,
      departure_time, arrival_time, price)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      "TEST101",
      "TST",
      "DST",
      "2027-01-10 10:00:00",
      "2027-01-10 12:00:00",
      1000
    ]
  );

  flightId = flight.insertId;

  // Insert three available seats
  for (const seatNo of ["1A", "1B", "1C"]) {
    const [seat] = await pool.execute(
      `INSERT INTO seats (flight_id, seat_no)
       VALUES (?, ?)`,
      [flightId, seatNo]
    );

    seatIds.push(seat.insertId);
  }
});

afterAll(async () => {
  // Remove test data in foreign-key order
  if (bookingId) {
    await pool.execute(
      "DELETE FROM booking_items WHERE booking_id = ?",
      [bookingId]
    );

    await pool.execute(
      "DELETE FROM bookings WHERE id = ?",
      [bookingId]
    );
  }

  for (const seatId of seatIds) {
    await pool.execute(
      "DELETE FROM seats WHERE id = ?",
      [seatId]
    );
  }

  if (flightId) {
    await pool.execute(
      "DELETE FROM flights WHERE id = ?",
      [flightId]
    );
  }

  if (userId) {
    await pool.execute(
      "DELETE FROM users WHERE id = ?",
      [userId]
    );
  }

  await pool.end();
});


test("books available seats successfully", async () => {
  const response = await request(app)
    .post("/bookings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      flightId,
      seatIds: [seatIds[0], seatIds[1]]
    });

  expect(response.statusCode).toBe(201);
  expect(response.body.booking.status).toBe("PENDING");

  bookingId = response.body.booking.bookingId;

  const [seats] = await pool.execute(
    `SELECT status
     FROM seats
     WHERE id IN (?, ?)`,
    [seatIds[0], seatIds[1]]
  );

  expect(seats.every(
    seat => seat.status === "BOOKED"
  )).toBe(true);
});


test("rejects an already booked seat", async () => {
  const response = await request(app)
    .post("/bookings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      flightId,
      seatIds: [seatIds[0]]
    });

  expect(response.statusCode).toBe(409);

  expect(response.body.message).toBe(
    "One or more seats are already booked"
  );
});


test("does not partially book seats", async () => {
  const response = await request(app)
    .post("/bookings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      flightId,
      seatIds: [seatIds[1], seatIds[2]]
    });

  expect(response.statusCode).toBe(409);

  const [rows] = await pool.execute(
    "SELECT status FROM seats WHERE id = ?",
    [seatIds[2]]
  );

  expect(rows[0].status).toBe("AVAILABLE");
});


test("rejects duplicate seat IDs in one request", async () => {
  const response = await request(app)
    .post("/bookings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      flightId,
      seatIds: [seatIds[2], seatIds[2]]
    });

  expect(response.statusCode).toBe(400);
});


test("confirms a pending booking", async () => {
  const response = await request(app)
    .patch(`/bookings/${bookingId}/confirm`)
    .set("Authorization", `Bearer ${token}`);

  expect(response.statusCode).toBe(200);
  expect(response.body.booking.status).toBe("CONFIRMED");
});


test("cancels booking and releases seats", async () => {
  const response = await request(app)
    .patch(`/bookings/${bookingId}/cancel`)
    .set("Authorization", `Bearer ${token}`);

  expect(response.statusCode).toBe(200);
  expect(response.body.booking.status).toBe("CANCELLED");

  const [seats] = await pool.execute(
    `SELECT status
     FROM seats
     WHERE id IN (?, ?)`,
    [seatIds[0], seatIds[1]]
  );

  expect(seats.every(
    seat => seat.status === "AVAILABLE"
  )).toBe(true);
});

