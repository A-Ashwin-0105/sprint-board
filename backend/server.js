// =========================================
// backend/server.js  —  Sprint Board v2
// Express + Socket.io + MySQL
// =========================================

const express  = require('express');
const http     = require('http');
const { Server } = require('socket.io');
const cors     = require('cors');
const path     = require('path');

const boardRoutes    = require('./routes/boards');
const userRoutes     = require('./routes/users');
const taskRoutes     = require('./routes/tasks');
const activityRoutes = require('./routes/activity');

// ----------------------------------------
// App & Server
// ----------------------------------------
const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
    cors: { origin: '*', methods: ['GET','POST','PUT','DELETE'] }
});

// ----------------------------------------
// Middleware
// ----------------------------------------
app.use(cors());
app.use(express.json());

// Attach `io` to every request so route handlers can emit events
app.use((req, _res, next) => { req.io = io; next(); });

// Serve the frontend folder as static files
app.use(express.static(path.join(__dirname, '../frontend')));

// ----------------------------------------
// API Routes
// ----------------------------------------
app.use('/api/boards',   boardRoutes);
app.use('/api/users',    userRoutes);
app.use('/api/tasks',    taskRoutes);
app.use('/api/activity', activityRoutes);

// ----------------------------------------
// Socket.io — Real-time rooms per board
// boardUsers: Map<boardId, Map<socketId, user>>
// ----------------------------------------
const boardUsers = new Map();

function getOnlineList(boardId) {
    const room = boardUsers.get(String(boardId));
    return room ? Array.from(room.values()) : [];
}

io.on('connection', (socket) => {
    console.log(`✅ Connected: ${socket.id}`);

    // --- Join a board room ---
    socket.on('join-board', ({ boardId, user }) => {
        const roomKey = String(boardId);
        const room    = `board:${boardId}`;

        socket.join(room);
        socket.boardId = boardId;

        if (!boardUsers.has(roomKey)) boardUsers.set(roomKey, new Map());
        boardUsers.get(roomKey).set(socket.id, user);

        // Broadcast updated online list to everyone in room
        io.to(room).emit('online-users', getOnlineList(roomKey));

        // Notify others (not sender) that this user joined
        socket.to(room).emit('new-activity', {
            id:         Date.now(),
            username:   user.username,
            action:     'joined the board',
            task_title: null,
            created_at: new Date().toISOString()
        });
    });

    // --- Leave a board room ---
    socket.on('leave-board', ({ boardId }) => {
        const roomKey = String(boardId);
        socket.leave(`board:${boardId}`);
        if (boardUsers.has(roomKey)) {
            boardUsers.get(roomKey).delete(socket.id);
            io.to(`board:${boardId}`).emit('online-users', getOnlineList(roomKey));
        }
    });

    // --- Disconnect ---
    socket.on('disconnect', () => {
        const boardId = socket.boardId;
        if (boardId) {
            const roomKey = String(boardId);
            const user    = boardUsers.has(roomKey) ? boardUsers.get(roomKey).get(socket.id) : null;

            if (boardUsers.has(roomKey)) {
                boardUsers.get(roomKey).delete(socket.id);
                io.to(`board:${boardId}`).emit('online-users', getOnlineList(roomKey));
            }

            if (user) {
                io.to(`board:${boardId}`).emit('new-activity', {
                    id:         Date.now(),
                    username:   user.username,
                    action:     'left the board',
                    task_title: null,
                    created_at: new Date().toISOString()
                });
            }
        }
        console.log(`❌ Disconnected: ${socket.id}`);
    });
});

// ----------------------------------------
// Start Server
// ----------------------------------------
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🚀 Sprint Board v2 running at http://localhost:${PORT}`);
});
