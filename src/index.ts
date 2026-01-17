import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';

// Route Imports
import authRoutes from './routes/authRoutes';
import articleRoutes from './routes/articleRoutes';
import userRoutes from './routes/userRoutes';

// Load environment variables
dotenv.config();

const app = express();
const server = http.createServer(app);

/**
 * PRODUCTION CORS CONFIGURATION
 * Supports multiple local development ports to ensure seamless 
 * communication between the custom backend and the Vite frontend.
 */
const allowedOrigins = [
  process.env.FRONTEND_URL, 
  "http://localhost:5173", 
  "http://localhost:3000",
  "http://localhost:5174"
].filter(Boolean) as string[];

// Express Middleware with increased payload limit for Base64 Images
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE"]
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

/**
 * INITIALIZE SOCKET.IO
 * Real-time engine for handshakes and peer-to-peer messaging.
 */
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Attach API Routes
app.use('/api/auth', authRoutes);
app.use('/api/articles', articleRoutes);
app.use('/api/users', userRoutes);

/**
 * GLOBAL ERROR HANDLER
 * Catches internal errors to prevent server crashes.
 */
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error("Internal Server Error:", err.stack);
  res.status(500).json({ error: "System encountered an unexpected protocol error." });
});

/**
 * REAL-TIME COMMUNICATION ENGINE (SOCKET.IO)
 */
io.on('connection', (socket) => {
  console.log(`[Network] Node Connected: ${socket.id}`);

  // User registers their private channel using their Unique ID
  socket.on('join_registry', (userId: string) => {
    if (userId) {
      socket.join(userId);
      console.log(`[Registry] User ${userId} is now online.`);
    }
  });

  // --- HANDSHAKE (CONNECTION) LOGIC ---
  
  // 1. Sending a Request (From User A to User B)
  socket.on('handshake:request', (data) => {
    // Relay the full connection object to User B
    io.to(data.to_id).emit('handshake:incoming', data);
  });

  // 2. Accepting a Request (User B accepts User A)
  socket.on('handshake:accept', (data) => {
    /**
     * Logic: We emit 'handshake:established' to BOTH users.
     * This ensures the chat window pops up for both A and B at the same exact time.
     */
    const activeSession = { ...data, status: 'accepted' };
    io.to(data.from_id).emit('handshake:established', activeSession);
    io.to(data.to_id).emit('handshake:established', activeSession);
    
    console.log(`[Link] Handshake successful: ${data.from_id} <-> ${data.to_id}`);
  });

  // 3. Rejecting a Request (User B ignores User A)
  socket.on('handshake:reject', (data) => {
    /**
     * Logic: Notify the sender (User A) that the request was declined 
     * so their UI can reset the "Connect" button.
     */
    io.to(data.senderId).emit('handshake:rejected', { reqId: data.reqId });
    console.log(`[Link] Handshake declined for request: ${data.reqId}`);
  });

  // --- SECURE CHAT ROOM ENGINE ---

  // Node joins a specific conversation room
  socket.on('chat:join', (roomId: string) => {
    socket.join(roomId);
  });

  // Node transmits a message packet
  socket.on('chat:send', (data) => {
    // Broadcast to the recipient in the room, excluding the sender
    socket.to(data.roomId).emit('chat:receive', data);
  });

  // Node leaves the conversation room
  socket.on('chat:leave', (roomId: string) => {
    socket.leave(roomId);
  });

  // Latency Monitoring
  socket.on('ping', () => socket.emit('pong'));

  socket.on('disconnect', () => {
    console.log(`[Network] Node Disconnected: ${socket.id}`);
  });
});

/**
 * SERVER STARTUP
 */
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(` ✓ Articles Network Backend: Online`);
  console.log(` ✓ Connection Port: ${PORT}`);
  console.log(` ✓ Active Origins: ${allowedOrigins.length}`);
  console.log(`===============================================`);
});