
const pool = require("../db/pool");

async function searchFlights(filters) {
  const { from, to, date, page, limit } = filters;

  let where = "WHERE 1=1";
  const params = [];

  if (from) {
    where += " AND f.origin_code = ?";
    params.push(from);
  }

  if (to) {
    where += " AND f.dest_code = ?";
    params.push(to);
  }

  if (date) {
    where += `
      AND f.departure_time >= ?
      AND f.departure_time < DATE_ADD(?, INTERVAL 1 DAY)
    `;
    params.push(date, date);
  }

  const countSql = `
    SELECT COUNT(*) AS total
    FROM flights f
    ${where}
  `;

  const [countRows] = await pool.query(
    countSql,
    params
  );

  const total = countRows[0].total;
  const offset = (page - 1) * limit;

  const flightSql = `
    SELECT
      f.id,
      f.flight_no,
      f.origin_code,
      f.dest_code,
      f.departure_time,
      f.arrival_time,
      f.price,
      a1.city AS origin_city,
      a2.city AS destination_city
    FROM flights f
    JOIN airports a1
      ON f.origin_code = a1.code
    JOIN airports a2
      ON f.dest_code = a2.code
    ${where}
    ORDER BY f.departure_time ASC, f.id ASC
    LIMIT ? OFFSET ?
  `;

  const [flights] = await pool.query(
    flightSql,
    [...params, limit, offset]
  );

  return {
    data: flights,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}


async function getFlightSeats(flightId) {

  const [flights] = await pool.execute(
    `SELECT id, flight_no
     FROM flights
     WHERE id = ?`,
    [flightId]
  );

  if (flights.length === 0) {
    const error = new Error("Flight not found");
    error.statusCode = 404;
    throw error;
  }

  const [seats] = await pool.execute(
    `SELECT id, seat_no, status
     FROM seats
     WHERE flight_id = ?
     ORDER BY
       CAST(LEFT(seat_no, LENGTH(seat_no) - 1)
         AS UNSIGNED),
       RIGHT(seat_no, 1)`,
    [flightId]
  );

  return {
    flight: flights[0],
    totalSeats: seats.length,
    availableSeats: seats.filter(
      seat => seat.status === "AVAILABLE"
    ).length,
    seats
  };
}


module.exports = { searchFlights, getFlightSeats };
