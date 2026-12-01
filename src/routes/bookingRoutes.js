
const express = require("express");

const authenticate = require("../middleware/authMiddleware");

const {
  bookSeats,
  confirm,
  cancel,
  myBookings
} = require("../controllers/bookingController");

const router = express.Router();

router.post("/", authenticate, bookSeats);

router.get("/me", authenticate, myBookings);

router.patch("/:id/confirm", authenticate, confirm);

router.patch("/:id/cancel", authenticate, cancel);

module.exports = router;
