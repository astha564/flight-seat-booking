
const request = require("supertest");
const jwt = require("jsonwebtoken");

const app = require("../src/app");
const pool = require("../src/db/pool");

let flightId;
let seatId;
let userA;
let userB;
let tokenA;
let tokenB;

beforeAll(async () => {
  // Create two different test users
  const emailSuffix = Date.now();

  const [resultA] = await pool.execute(
    `INSERT INTO users (name, email, password_hash)
     VALUES (?, ?, ?)`,
    ["User A", `userA-${emailSuffix}@test.com`, "test-hash"]
  );

  const [resultB] = await pool.execute(
    `INSERT INTO users (name, email, password_hash)
     VALUES (?, ?, ?)`,
    ["User B", `userB-${emailSuffix}@test.com`, "test-hash"]
  );

  userA = resultA.insertId;
  userB = resultB.insertId;

  // Generate JWTs for both users
  tokenA = jwt.sign(
    { userId: userA },
    process.env.JWT_SECRET,
    { expiresIn: "1h", algorithm: "HS256" }
  );

  tokenB = jwt.sign(
    { userId: userB },
    process.env.JWT_SECRET,
    { expiresIn: "1h", algorithm: "HS256" }
  );

  // Create sample airports
  await pool.execute(
    `INSERT IGNORE INTO airports (code, city, name)
     VALUES ('TST', 'Test City', 'Test Airport'),
            ('DST', 'Destination City', 'Destination Airport')`
  );

  // Create a test flight
  const [flight] = await pool.execute(
    `INSERT INTO flights
     (flight_no, origin_code, dest_code,
      departure_time, arrival_time, price)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      "RACE101",
      "TST",
      "DST",
      "2027-02-10 10:00:00",
      "2027-02-10 12:00:00",
      3000
    ]
  );

  flightId = flight.insertId;

  // Create one available seat
  const [seat] = await pool.execute(
    `INSERT INTO seats (flight_id, seat_no)
     VALUES (?, ?)`,
    [flightId, "1A"]
  );

  seatId = seat.insertId;
});

test("only one user can book the same seat", async () => {
  const book = (token) =>
    request(app)
      .post("/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({
        flightId,
        seatIds: [seatId]
      });

  // Launch both booking requests concurrently
  const [responseA, responseB] = await Promise.all([
    book(tokenA),
    book(tokenB)
  ]);

  const statuses = [
    responseA.statusCode,
    responseB.statusCode
  ].sort((a, b) => a - b);

  expect(statuses).toEqual([201, 409]);

  // Check database state
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM booking_items bi
     JOIN bookings b ON b.id = bi.booking_id
     WHERE bi.seat_id = ?
       AND b.status IN ('PENDING', 'CONFIRMED')`,
    [seatId]
  );

  expect(rows[0].total).toBe(1);

  const [seats] = await pool.execute(
    "SELECT status FROM seats WHERE id = ?",
    [seatId]
  );

  expect(seats[0].status).toBe("BOOKED");
});

afterAll(async () => {
  try {
    if (flightId) {
      // Clean child records before parent records
      await pool.execute(
        `DELETE bi FROM booking_items bi
         JOIN bookings b ON b.id = bi.booking_id
         WHERE b.flight_id = ?`,
        [flightId]
      );

      await pool.execute(
        "DELETE FROM bookings WHERE flight_id = ?",
        [flightId]
      );

      await pool.execute(
        "DELETE FROM seats WHERE flight_id = ?",
        [flightId]
      );

      await pool.execute(
        "DELETE FROM flights WHERE id = ?",
        [flightId]
      );
    }

    if (userA) {
      await pool.execute("DELETE FROM users WHERE id = ?", [userA]);
    }

    if (userB) {
      await pool.execute("DELETE FROM users WHERE id = ?", [userB]);
    }
  } finally {
    await pool.end();
  }
});
