
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

const authRoutes = require("./routes/authRoutes");
const flightRoutes = require("./routes/flightRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const authenticate = require("./middleware/authMiddleware");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL ||
    "http://localhost:5173"
}));

app.use(express.json({ limit: "20kb" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.get("/health", (req, res) => {
  res.status(200).json({
    message: "Flight Booking API is running"
  });
});

app.use("/auth", authLimiter, authRoutes);

app.get("/auth/me", authenticate, (req, res) => {
  res.status(200).json({
    message: "You are authenticated",
    userId: req.user.id
  });
});

app.use("/flights", flightRoutes);
app.use("/bookings", bookingRoutes);

app.use(errorHandler);

module.exports = app;
