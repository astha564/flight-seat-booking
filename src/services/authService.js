
const bcrypt = require("bcrypt");
const pool = require("../db/pool");
const jwt = require("jsonwebtoken");

async function registerUser(name, email, password) {
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const [result] = await pool.execute(
      `INSERT INTO users (name, email, password_hash)
       VALUES (?, ?, ?)`,
      [name, email, passwordHash]
    );

    return {
      id: result.insertId,
      name,
      email
    };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const conflict = new Error("Email already registered");
      conflict.statusCode = 409;
      throw conflict;
    }

    throw error;
  }
}


async function loginUser(email, password) {
  const [rows] = await pool.execute(
    `SELECT id, email, password_hash
     FROM users
     WHERE email = ?`,
    [email]
  );

  const user = rows[0];

  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordMatches) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const token = jwt.sign(
    { userId: user.id },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN,
      algorithm: "HS256"
    }
  );

  return { token };
}

module.exports = { registerUser, loginUser };
