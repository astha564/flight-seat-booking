

const path = require("path");
const dotenv = require("dotenv");

dotenv.config({
  path: path.join(__dirname, "../.env.test"),
  override: true,
  quiet: true
});

if (
  process.env.NODE_ENV !== "test" ||
  process.env.DB_NAME !== "flight_booking_test"
) {
  throw new Error("Unsafe test database configuration");
}
