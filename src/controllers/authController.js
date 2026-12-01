
const { z } = require("zod");
const { registerUser, loginUser } = require("../services/authService");

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(255),
  password: z.string().min(8).max(72)
});

const loginSchema = z.object({
  email: z.email().max(255),
  password: z.string().min(1).max(72)
});

async function register(req, res, next) {
  try {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid input",
        errors: validation.error.issues
      });
    }

    const { name, email, password } = validation.data;

    const user = await registerUser(
      name,
      email.toLowerCase(),
      password
    );

    return res.status(201).json({
      message: "User registered successfully",
      user
    });

  } catch (error) {
    next(error);
  }
}


async function login(req, res, next) {
  try {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid input",
        errors: validation.error.issues
      });
    }

    const { email, password } = validation.data;

    const result = await loginUser(
      email.toLowerCase(),
      password
    );

    return res.status(200).json({
      message: "Login successful",
      token: result.token
    });

  } catch (error) {
    next(error);
  }
}


module.exports = { register, login };
