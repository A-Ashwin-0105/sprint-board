// =========================================
// backend/routes/boards.js
// CRUD for boards
// =========================================

const express = require('express');
const router  = express.Router();
const db      = require('../db');

// GET /api/boards — list all boards with task + member counts
router.get('/', async (req, res) => {
    try {
        const [boards] = await db.query(`
            SELECT b.*,
                (SELECT COUNT(*) FROM tasks        WHERE board_id = b.id)                              AS task_count,
                (SELECT COUNT(DISTINCT user_id) FROM activity_log WHERE board_id = b.id AND user_id IS NOT NULL) AS member_count
            FROM boards b
            ORDER BY b.created_at DESC
        `);
        res.json(boards);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// POST /api/boards — create a board
router.post('/', async (req, res) => {
    const { name, description, userId } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Board name is required' });

    try {
        const [result] = await db.query(
            'INSERT INTO boards (name, description) VALUES (?, ?)',
            [name.trim(), description?.trim() || null]
        );

        const board = {
            id:           result.insertId,
            name:         name.trim(),
            description:  description?.trim() || null,
            task_count:   0,
            member_count: 0,
            created_at:   new Date().toISOString()
        };

        // Log creation activity
        if (userId) {
            const [users] = await db.query('SELECT username FROM users WHERE id = ?', [userId]);
            if (users.length) {
                await db.query(
                    'INSERT INTO activity_log (board_id, user_id, username, action) VALUES (?, ?, ?, ?)',
                    [board.id, userId, users[0].username, 'created this board']
                );
            }
        }

        res.status(201).json(board);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/boards/:id — delete a board (cascades to tasks & activity)
router.delete('/:id', async (req, res) => {
    try {
        const [del] = await db.query('DELETE FROM boards WHERE id = ?', [req.params.id]);
        if (del.affectedRows === 0) return res.status(404).json({ error: 'Board not found' });
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
