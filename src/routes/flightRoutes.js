
const express = require("express");

const {
  getFlights,
  getSeats
} = require("../controllers/flightController");

const router = express.Router();

router.get("/", getFlights);

router.get("/:id/seats", getSeats);

module.exports = router;
