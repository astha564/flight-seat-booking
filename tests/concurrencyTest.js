
const BASE_URL = "http://localhost:3000";

const TOKEN = process.env.TEST_JWT;
const FLIGHT_ID = Number(process.env.TEST_FLIGHT_ID);
const SEAT_ID = Number(process.env.TEST_SEAT_ID);

async function bookSeat() {
  const response = await fetch(`${BASE_URL}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`
    },
    body: JSON.stringify({
      flightId: FLIGHT_ID,
      seatIds: [SEAT_ID]
    })
  });

  return {
    status: response.status,
    body: await response.json()
  };
}

async function runTest() {
  if (
    !TOKEN ||
    !Number.isSafeInteger(FLIGHT_ID) ||
    FLIGHT_ID <= 0 ||
    !Number.isSafeInteger(SEAT_ID) ||
    SEAT_ID <= 0
  ) {
    throw new Error(
      "Set TEST_JWT, TEST_FLIGHT_ID and TEST_SEAT_ID"
    );
  }

  const results = await Promise.all([
    bookSeat(),
    bookSeat()
  ]);

  console.log(JSON.stringify(results, null, 2));

  const successCount = results.filter(
    result => result.status === 201
  ).length;

  const conflictCount = results.filter(
    result => result.status === 409
  ).length;

  if (successCount !== 1 || conflictCount !== 1) {
    throw new Error(
      "Concurrency test failed: expected one 201 and one 409"
    );
  }

  console.log("PASS: Exactly one booking succeeded!");
}

runTest().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
