
const pool = require("../db/pool");


async function createBooking(userId, flightId, seatIds) {
  const sortedSeatIds = [...seatIds].sort((a, b) => a - b);

  const MAX_RETRIES = 3;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const connection = await pool.getConnection();
    let transactionStarted = false;
    let committed = false;

    try {
      await connection.beginTransaction();
      transactionStarted = true;

      // Step 1: Lock requested seats in a fixed order
      for (const seatId of sortedSeatIds) {
        const [rows] = await connection.execute(
          `SELECT id, status
           FROM seats
           WHERE id = ? AND flight_id = ?
           FOR UPDATE`,
          [seatId, flightId]
        );

        if (rows.length === 0) {
          const error = new Error(
            "Seat not found on this flight"
          );
          error.statusCode = 409;
          throw error;
        }

        if (rows[0].status !== "AVAILABLE") {
          const error = new Error(
            "One or more seats are already booked"
          );
          error.statusCode = 409;
          throw error;
        }
      }

      // Step 2: Mark seats as BOOKED
      for (const seatId of sortedSeatIds) {
        const [result] = await connection.execute(
          `UPDATE seats
           SET status = 'BOOKED'
           WHERE id = ?
             AND flight_id = ?
             AND status = 'AVAILABLE'`,
          [seatId, flightId]
        );

        if (result.affectedRows !== 1) {
          const error = new Error(
            "Seat is no longer available"
          );
          error.statusCode = 409;
          throw error;
        }
      }

      // Step 3: Create booking
      const [bookingResult] = await connection.execute(
        `INSERT INTO bookings
         (user_id, flight_id, status)
         VALUES (?, ?, 'PENDING')`,
        [userId, flightId]
      );

      const bookingId = bookingResult.insertId;

      // Step 4: Link seats to booking
      for (const seatId of sortedSeatIds) {
        await connection.execute(
          `INSERT INTO booking_items
           (booking_id, flight_id, seat_id)
           VALUES (?, ?, ?)`,
          [bookingId, flightId, seatId]
        );
      }

      // Step 5: Save transaction
      await connection.commit();
      committed = true;

      return {
        bookingId,
        flightId,
        seatIds: sortedSeatIds,
        status: "PENDING"
      };

    } catch (error) {
      if (transactionStarted && !committed) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          // Connection state may be unknown.
          // Do not retry the transaction.
          connection.destroy();
          throw rollbackError;
        }
      }

      const retryable =
        error.code === "ER_LOCK_DEADLOCK" ||
        error.code === "ER_LOCK_WAIT_TIMEOUT";

      if (
        retryable &&
        attempt < MAX_RETRIES
      ) {
        console.warn(
          `Transaction retry ${attempt}/${MAX_RETRIES}`
        );
        continue;
      }

      throw error;

    } finally {
      if (!committed && !transactionStarted) {
        // No transaction was started on this connection.
      }
      connection.release();
    }
  }
}



async function confirmBooking(bookingId, userId) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT id, status
       FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    );

    if (rows.length === 0) {
      const error = new Error("Booking not found");
      error.statusCode = 404;
      throw error;
    }

    const booking = rows[0];

    if (booking.status !== "PENDING") {
      const error = new Error(
        "Only pending bookings can be confirmed"
      );
      error.statusCode = 409;
      throw error;
    }

    await connection.execute(
      `UPDATE bookings
       SET status = 'CONFIRMED'
       WHERE id = ? AND user_id = ?
         AND status = 'PENDING'`,
      [bookingId, userId]
    );

    await connection.commit();

    return {
      bookingId,
      status: "CONFIRMED"
    };

  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Rollback failed:", rollbackError);
    }

    throw error;

  } finally {
    connection.release();
  }
}



async function cancelBooking(bookingId, userId) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Lock booking and verify ownership
    const [bookings] = await connection.execute(
      `SELECT id, flight_id, status
       FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    );

    if (bookings.length === 0) {
      const error = new Error("Booking not found");
      error.statusCode = 404;
      throw error;
    }

    const booking = bookings[0];

    if (booking.status === "CANCELLED") {
      const error = new Error("Booking already cancelled");
      error.statusCode = 409;
      throw error;
    }

    // 2. Retrieve the seats owned by this booking
    const [items] = await connection.execute(
      `SELECT seat_id
       FROM booking_items
       WHERE booking_id = ?
       ORDER BY seat_id`,
      [bookingId]
    );

    if (items.length === 0) {
      throw new Error("Booking has no seats");
    }

    // 3. Lock each seat in ascending order
    for (const item of items) {
      const [seats] = await connection.execute(
        `SELECT id, status
         FROM seats
         WHERE id = ? AND flight_id = ?
         FOR UPDATE`,
        [item.seat_id, booking.flight_id]
      );

      if (
        seats.length !== 1 ||
        seats[0].status !== "BOOKED"
      ) {
        throw new Error("Inconsistent seat state");
      }

      // Verify that no other active booking owns the seat
      const [owners] = await connection.execute(
        `SELECT b.id
         FROM booking_items bi
         JOIN bookings b
           ON b.id = bi.booking_id
         WHERE bi.seat_id = ?
           AND b.status IN ('PENDING', 'CONFIRMED')
           AND b.id <> ?`,
        [item.seat_id, bookingId]
      );

      if (owners.length > 0) {
        throw new Error(
          "Seat is associated with another active booking"
        );
      }
    }

    // 4. Release seats
    for (const item of items) {
      const [result] = await connection.execute(
        `UPDATE seats
         SET status = 'AVAILABLE'
         WHERE id = ?
           AND flight_id = ?
           AND status = 'BOOKED'`,
        [item.seat_id, booking.flight_id]
      );

      if (result.affectedRows !== 1) {
        throw new Error("Failed to release seat");
      }
    }

    // 5. Update booking status
    const [result] = await connection.execute(
      `UPDATE bookings
       SET status = 'CANCELLED'
       WHERE id = ?
         AND user_id = ?
         AND status IN ('PENDING', 'CONFIRMED')`,
      [bookingId, userId]
    );

    if (result.affectedRows !== 1) {
      throw new Error("Failed to cancel booking");
    }

    await connection.commit();

    return {
      bookingId,
      status: "CANCELLED",
      releasedSeats: items.length
    };

  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Rollback failed:", rollbackError);
      connection.destroy();
      throw rollbackError;
    }

    throw error;

  } finally {
    connection.release();
  }
}



async function getUserBookings(userId) {
  const [rows] = await pool.execute(
    `SELECT
       b.id AS booking_id,
       b.status AS booking_status,
       b.created_at,
       f.id AS flight_id,
       f.flight_no,
       f.origin_code,
       f.dest_code,
       f.departure_time,
       f.arrival_time,
       f.price,
       s.seat_no
     FROM bookings b
     JOIN flights f ON b.flight_id = f.id
     LEFT JOIN booking_items bi
       ON bi.booking_id = b.id
     LEFT JOIN seats s
       ON s.id = bi.seat_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC,
              b.id DESC,
              s.id ASC`,
    [userId]
  );

  const bookingMap = new Map();

  for (const row of rows) {
    if (!bookingMap.has(row.booking_id)) {
      bookingMap.set(row.booking_id, {
        bookingId: row.booking_id,
        status: row.booking_status,
        createdAt: row.created_at,
        flight: {
          id: row.flight_id,
          flightNo: row.flight_no,
          from: row.origin_code,
          to: row.dest_code,
          departureTime: row.departure_time,
          arrivalTime: row.arrival_time,
          price: row.price
        },
        seats: []
      });
    }

    if (row.seat_no !== null) {
      bookingMap.get(row.booking_id).seats.push(
        row.seat_no
      );
    }
  }

  return Array.from(bookingMap.values());
}



module.exports = { createBooking, confirmBooking, cancelBooking, getUserBookings };
