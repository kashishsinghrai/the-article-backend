import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middlewares/auth';

const router = express.Router();
const prisma = new PrismaClient();

/**
 * Route: GET /api/users
 * Functional: Fetch all network members for the directory
 */
router.get('/', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        full_name: true,
        username: true,
        serial_id: true,
        avatar_url: true,
        bio: true,
        role: true,
        budget: true,
      }
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch network members.' });
  }
});

/**
 * Route: GET /api/users/requests
 * Functional: Fetch all incoming PENDING requests for the logged-in user
 */
router.get('/requests', authenticate, async (req: any, res) => {
  try {
    const requests = await prisma.chatRequest.findMany({
      where: { 
        to_id: req.user.id,
        status: 'PENDING'
      },
      include: {
        from_node: {
          select: { id: true, full_name: true, avatar_url: true, serial_id: true }
        }
      }
    });
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch requests." });
  }
});

/**
 * Route: PUT /api/users/update
 * Functional: Update own identity profile
 */
router.put('/update', authenticate, async (req: any, res) => {
  const { full_name, bio, avatar_url } = req.body;

  try {
    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        full_name: full_name ?? undefined,
        bio: bio ?? undefined,
        avatar_url: avatar_url ?? undefined,
      },
    });

    const { password, ...sanitizedUser } = updatedUser;
    res.json({ message: "Identity updated", user: sanitizedUser });
  } catch (error) {
    res.status(500).json({ error: 'System failed to update identity registry.' });
  }
});

/**
 * Route: POST /api/users/connect
 * Functional: Send a connection request. 
 * Prevents duplicates if one is already PENDING.
 */
router.post('/connect', authenticate, async (req: any, res) => {
  const { to_id } = req.body;
  const from_id = req.user.id;

  if (to_id === from_id) {
    return res.status(400).json({ error: "You cannot connect with yourself." });
  }

  try {
    // Check if there is already a PENDING request between these two nodes
    const existingRequest = await prisma.chatRequest.findFirst({
      where: {
        from_id,
        to_id,
        status: 'PENDING'
      }
    });

    if (existingRequest) {
      return res.status(400).json({ error: "A connection request is already pending." });
    }

    // Use upsert to create or update if it was previously REJECTED or ACCEPTED
    const request = await prisma.chatRequest.upsert({
      where: {
        from_id_to_id: { from_id, to_id }
      },
      update: {
        status: 'PENDING'
      },
      create: {
        from_id,
        to_id,
        status: 'PENDING'
      },
      include: {
        from_node: {
          select: { id: true, full_name: true, avatar_url: true, serial_id: true }
        }
      }
    });

    res.json(request);
  } catch (error) {
    console.error("Connect Error:", error);
    res.status(500).json({ error: "Protocol error during connection request." });
  }
});

/**
 * Route: PUT /api/users/connect/respond
 * Functional: Accept or Reject an incoming request
 */
router.put('/connect/respond', authenticate, async (req: any, res) => {
  const { request_id, status } = req.body; // Expects status: 'ACCEPTED' or 'REJECTED'

  try {
    // Verify the request exists and belongs to the current user
    const request = await prisma.chatRequest.findUnique({
      where: { id: request_id }
    });

    if (!request || request.to_id !== req.user.id) {
      return res.status(403).json({ error: "Unauthorized response." });
    }

    const updated = await prisma.chatRequest.update({
      where: { id: request_id },
      data: { status },
      include: {
        from_node: { select: { id: true, full_name: true } },
        to_node: { select: { id: true, full_name: true } }
      }
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: "Failed to update connection status." });
  }
});

export default router;