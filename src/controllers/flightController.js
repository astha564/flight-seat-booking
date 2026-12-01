
const { z } = require("zod");
const {
  searchFlights,
  getFlightSeats
} = require("../services/flightService");

const flightSearchSchema = z.object({
  from: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  to: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  date: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10)
});

async function getFlights(req, res, next) {
  try {
    const validation = flightSearchSchema.safeParse(
      req.query
    );

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid query parameters",
        errors: validation.error.issues
      });
    }

    const filters = validation.data;

    if (filters.from) {
      filters.from = filters.from.toUpperCase();
    }

    if (filters.to) {
      filters.to = filters.to.toUpperCase();
    }

    const result = await searchFlights(filters);

    return res.status(200).json(result);

  } catch (error) {
    next(error);
  }
}


async function getSeats(req, res, next) {
  try {
    const flightId = Number(req.params.id);

    if (
      !Number.isSafeInteger(flightId) ||
      flightId <= 0
    ) {
      return res.status(400).json({
        message: "Invalid flight ID"
      });
    }

    const result = await getFlightSeats(flightId);

    return res.status(200).json(result);

  } catch (error) {
    next(error);
  }
}


module.exports = { getFlights, getSeats };
