// =========================================
// backend/routes/activity.js
// Read activity log for a board
// =========================================

const express = require('express');
const router  = express.Router();
const db      = require('../db');

// GET /api/activity/board/:boardId — last 100 events, newest first
router.get('/board/:boardId', async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT * FROM activity_log
             WHERE board_id = ?
             ORDER BY created_at DESC
             LIMIT 100`,
            [req.params.boardId]
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
