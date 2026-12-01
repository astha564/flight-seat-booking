
const request = require("supertest");
const app = require("../src/app");
const pool = require("../src/db/pool");

const email = `test-${Date.now()}@example.com`;
const password = "SecurePass123";

let token;

describe("Authentication API", () => {

  afterAll(async () => {
    await pool.execute(
      "DELETE FROM users WHERE email = ?",
      [email]
    );

    await pool.end();
  });

  test("registers a new user", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({
        name: "Test User",
        email,
        password
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.user.email).toBe(email);
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test("rejects duplicate registration", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({
        name: "Test User",
        email,
        password
      });

    expect(res.statusCode).toBe(409);
  });

  test("rejects invalid registration input", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({
        name: "A",
        email: "invalid-email",
        password: "123"
      });

    expect(res.statusCode).toBe(400);
  });

  test("logs in with correct credentials", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email, password });

    expect(res.statusCode).toBe(200);
    expect(typeof res.body.token).toBe("string");

    token = res.body.token;
  });

  test("rejects an incorrect password", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({
        email,
        password: "WrongPassword"
      });

    expect(res.statusCode).toBe(401);
  });

  test("rejects access without a JWT", async () => {
    const res = await request(app)
      .get("/auth/me");

    expect(res.statusCode).toBe(401);
  });

  test("allows access with a valid JWT", async () => {
    const res = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.userId).toBeDefined();
  });

});
