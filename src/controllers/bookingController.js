
const { z } = require("zod");

const {
  createBooking,
  confirmBooking,
  cancelBooking,
  getUserBookings
} = require("../services/bookingService");

const bookingSchema = z.object({
  flightId: z.number().int().positive(),
  seatIds: z.array(
    z.number().int().positive()
  ).min(1).max(6)
}).strict();

async function bookSeats(req, res, next) {
  try {
    const validation = bookingSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid booking details",
        errors: validation.error.issues
      });
    }

    const { flightId, seatIds } = validation.data;

    // Prevent duplicate seat IDs in one request
    if (new Set(seatIds).size !== seatIds.length) {
      return res.status(400).json({
        message: "Duplicate seat IDs are not allowed"
      });
    }

    const booking = await createBooking(
      req.user.id,
      flightId,
      seatIds
    );

    return res.status(201).json({
      message: "Seats reserved successfully",
      booking
    });

  } catch (error) {
    next(error);
  }
}


async function confirm(req, res, next) {
  try {
    const bookingId = Number(req.params.id);

    if (
      !Number.isSafeInteger(bookingId) ||
      bookingId <= 0
    ) {
      return res.status(400).json({
        message: "Invalid booking ID"
      });
    }

    const result = await confirmBooking(
      bookingId,
      req.user.id
    );

    return res.status(200).json({
      message: "Booking confirmed successfully",
      booking: result
    });

  } catch (error) {
    next(error);
  }
}


async function cancel(req, res, next) {
  try {
    const bookingId = Number(req.params.id);

    if (
      !Number.isSafeInteger(bookingId) ||
      bookingId <= 0
    ) {
      return res.status(400).json({
        message: "Invalid booking ID"
      });
    }

    const result = await cancelBooking(
      bookingId,
      req.user.id
    );

    return res.status(200).json({
      message: "Booking cancelled successfully",
      booking: result
    });

  } catch (error) {
    next(error);
  }
}


async function myBookings(req, res, next) {
  try {
    const userId = req.user.id;

    const bookings = await getUserBookings(userId);

    return res.status(200).json({
      total: bookings.length,
      bookings
    });

  } catch (error) {
    next(error);
  }
}


module.exports = { bookSeats, confirm, cancel, myBookings };
