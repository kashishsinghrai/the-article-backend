import { Request, Response } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();

/**
 * Utility: Sanitizes user object to remove sensitive information
 */
const sanitizeUser = (user: any) => {
  const { password, ...sanitized } = user;
  return sanitized;
};

/**
 * Register a new user node
 * Path: POST /api/auth/register
 */
export const register = async (req: Request, res: Response) => {
  const { email, password, full_name, username } = req.body;

  try {
    // 1. Configuration Check
    if (!process.env.JWT_SECRET) {
      console.error("CRITICAL: JWT_SECRET is not defined in environment variables.");
      return res.status(500).json({ error: "Server configuration error." });
    }

    // 2. Input Validation
    if (!email || !password || !username) {
      return res.status(400).json({ error: "Identity forge requires email, password, and username." });
    }

    // 3. Password Hashing
    const hashedPassword = await bcrypt.hash(password, 12);

    // 4. Generate Unique Network Serial ID
    const serialId = `AN-${Math.floor(1000 + Math.random() * 9000)}`;

    // 5. Database Transaction
    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        full_name: full_name?.trim(),
        username: username.toLowerCase().trim().replace(/\s/g, "_"),
        serial_id: serialId,
      },
    });

    // 6. Token Generation
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: "Identity established successfully.",
      token,
      user: sanitizeUser(user),
    });

  } catch (err: any) {
    // Handle Prisma Specific Errors (e.g., Unique Constraints)
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        const target = (err.meta?.target as string[])?.join(' or ');
        return res.status(400).json({ 
          error: `Registration failed: This ${target || 'identifier'} is already in use.` 
        });
      }
    }

    console.error("Registration Error:", err);
    res.status(500).json({ error: "System failure during node registration." });
  }
};

/**
 * Authenticate existing user
 * Path: POST /api/auth/login
 */
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      return res.status(400).json({ error: "Credentials required for access." });
    }

    // 1. Find User
    const user = await prisma.user.findUnique({ 
      where: { email: email.toLowerCase().trim() } 
    });

    // 2. Verify existence and password
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid identity credentials." });
    }

    // 3. Generate Session Token
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });

    res.json({
      message: "Authentication successful.",
      token,
      user: sanitizeUser(user),
    });

  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ error: "Internal authentication protocol error." });
  }
};

/**
 * Retrieve current authenticated profile
 * Path: GET /api/auth/me
 */
export const getMe = async (req: any, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ 
      where: { id: req.user.id } 
    });
    
    if (!user) {
      return res.status(404).json({ error: "Identity not found in current registry." });
    }

    res.json(sanitizeUser(user));
  } catch (err) {
    console.error("GetMe Error:", err);
    res.status(500).json({ error: "Failed to retrieve profile data." });
  }
};

/**
 * Update user security key (Password)
 * Path: PUT /api/auth/update-password
 */
export const updatePassword = async (req: any, res: Response) => {
  const { password } = req.body;

  try {
    if (!password || password.length < 6) {
      return res.status(400).json({ error: "New security key must be at least 6 characters." });
    }

    // 1. Hash new password
    const hashedPassword = await bcrypt.hash(password, 12);

    // 2. Update Registry
    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: hashedPassword }
    });

    res.json({ message: "Security credentials updated successfully." });
  } catch (err) {
    console.error("Update Password Error:", err);
    res.status(500).json({ error: "Failed to process credential update." });
  }
};