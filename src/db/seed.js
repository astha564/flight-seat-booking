
require("dotenv").config();

const pool = require("./pool");

async function seedDatabase() {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existingFlights] = await connection.execute(
  "SELECT COUNT(*) AS total FROM flights"
);

if (existingFlights[0].total > 0) {
  throw new Error(
    "Flights already exist. Skipping seeding to prevent duplicates."
  );
}

    // 1. Insert airports
    const airports = [
      ["BLR", "Bengaluru", "Kempegowda International Airport"],
      ["DEL", "Delhi", "Indira Gandhi International Airport"],
      ["BOM", "Mumbai", "Chhatrapati Shivaji Maharaj International Airport"],
      ["HYD", "Hyderabad", "Rajiv Gandhi International Airport"],
      ["MAA", "Chennai", "Chennai International Airport"]
    ];

    for (const airport of airports) {
      await connection.execute(
        `INSERT INTO airports (code, city, name)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name),
                                 city = VALUES(city)`,
        airport
      );
    }

    // 2. Insert flights
    const flights = [
      ["AI101", "BLR", "DEL", "2026-12-10 08:00:00", "2026-12-10 10:45:00", 5500],
      ["6E202", "BLR", "BOM", "2026-12-10 09:30:00", "2026-12-10 11:15:00", 4200],
      ["AI303", "DEL", "HYD", "2026-12-11 11:00:00", "2026-12-11 13:15:00", 4800],
      ["6E404", "BOM", "MAA", "2026-12-11 14:00:00", "2026-12-11 16:00:00", 3900],
      ["AI505", "HYD", "BLR", "2026-12-12 17:00:00", "2026-12-12 18:15:00", 3500]
    ];

    for (const flight of flights) {
      const [result] = await connection.execute(
        `INSERT INTO flights
         (flight_no, origin_code, dest_code,
          departure_time, arrival_time, price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        flight
      );

      const flightId = result.insertId;

      // 3. Insert 30 seats for each flight
      for (let row = 1; row <= 5; row++) {
        for (const letter of ["A", "B", "C", "D", "E", "F"]) {
          await connection.execute(
            `INSERT INTO seats (flight_id, seat_no)
             VALUES (?, ?)`,
            [flightId, `${row}${letter}`]
          );
        }
      }
    }

    await connection.commit();
    console.log("Database seeded successfully!");

  } catch (error) {
    await connection.rollback();
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;

  } finally {
    connection.release();
    await pool.end();
  }
}

seedDatabase().catch(error => {
  console.error("Unable to start seeding:", error.message);
  process.exitCode = 1;
});
