// =========================================
// backend/routes/users.js
// Username-only auth (login = find or create)
// =========================================

const express = require('express');
const router  = express.Router();
const db      = require('../db');

const PALETTE = ['#7c6cf0','#34d399','#f59e0b','#f87171','#60a5fa','#c084fc','#fb923c','#38bdf8'];

function pickColor(username) {
    const sum = [...username].reduce((a, c) => a + c.charCodeAt(0), 0);
    return PALETTE[sum % PALETTE.length];
}

// GET /api/users — all users (for assignee dropdowns)
router.get('/', async (req, res) => {
    try {
        const [users] = await db.query(
            'SELECT id, username, avatar_color FROM users ORDER BY username'
        );
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/users/login — find or create user by username
router.post('/login', async (req, res) => {
    const name = req.body.username?.trim();
    if (!name) return res.status(400).json({ error: 'Username is required' });

    try {
        const [existing] = await db.query('SELECT * FROM users WHERE username = ?', [name]);
        if (existing.length) return res.json(existing[0]);

        const color    = pickColor(name);
        const [result] = await db.query(
            'INSERT INTO users (username, avatar_color) VALUES (?, ?)',
            [name, color]
        );
        res.status(201).json({ id: result.insertId, username: name, avatar_color: color });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
