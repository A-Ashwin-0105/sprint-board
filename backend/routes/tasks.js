// =========================================
// backend/routes/tasks.js
// Full CRUD for tasks with real-time emission
// =========================================

const express = require('express');
const router  = express.Router();
const db      = require('../db');

// Shared SELECT with JOINs so every response has assignee + creator info
const TASK_SQL = `
    SELECT  t.*,
            u.username     AS assigned_username,
            u.avatar_color AS assigned_color,
            c.username     AS creator_username,
            c.avatar_color AS creator_color
    FROM    tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    LEFT JOIN users c ON t.created_by  = c.id
`;

async function logActivity(boardId, userId, username, action, taskId, taskTitle) {
    await db.query(
        `INSERT INTO activity_log (board_id, user_id, username, action, task_id, task_title)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [boardId, userId || null, username || 'Someone', action, taskId || null, taskTitle || null]
    );
}

// ----------------------------------------
// GET /api/tasks/board/:boardId
// ----------------------------------------
router.get('/board/:boardId', async (req, res) => {
    try {
        const [tasks] = await db.query(
            TASK_SQL + ' WHERE t.board_id = ? ORDER BY t.created_at DESC',
            [req.params.boardId]
        );
        res.json(tasks);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ----------------------------------------
// POST /api/tasks/board/:boardId  —  Create
// ----------------------------------------
router.post('/board/:boardId', async (req, res) => {
    const boardId = req.params.boardId;
    const { title, description, status, assigned_to, created_by } = req.body;

    if (!title?.trim()) return res.status(400).json({ error: 'Task title is required' });

    try {
        const [result] = await db.query(
            `INSERT INTO tasks (board_id, title, description, status, assigned_to, created_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [boardId, title.trim(), description?.trim() || null,
             status || 'todo', assigned_to || null, created_by || null]
        );

        const [rows] = await db.query(TASK_SQL + ' WHERE t.id = ?', [result.insertId]);
        const task   = rows[0];

        await logActivity(boardId, created_by, task.creator_username, 'added task', task.id, task.title);

        const activity = {
            id:         Date.now(),
            username:   task.creator_username || 'Someone',
            action:     'added task',
            task_title: task.title,
            created_at: new Date().toISOString()
        };

        // Broadcast to ALL in board room (frontend deduplicates own events)
        req.io.to(`board:${boardId}`).emit('task-added',    task);
        req.io.to(`board:${boardId}`).emit('new-activity',  activity);

        res.status(201).json(task);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// ----------------------------------------
// PUT /api/tasks/:id  —  Update
// ----------------------------------------
router.put('/:id', async (req, res) => {
    const taskId = req.params.id;
    const { title, description, status, assigned_to, updated_by } = req.body;

    try {
        const [existing] = await db.query('SELECT * FROM tasks WHERE id = ?', [taskId]);
        if (!existing.length) return res.status(404).json({ error: 'Task not found' });
        const cur = existing[0];

        const newTitle    = title       !== undefined ? (title.trim()  || cur.title)        : cur.title;
        const newStatus   = status      || cur.status;
        const newAssigned = assigned_to !== undefined ? (assigned_to   || null)             : cur.assigned_to;
        const newDesc     = description !== undefined ? (description?.trim() || null)       : cur.description;

        await db.query(
            'UPDATE tasks SET title = ?, description = ?, status = ?, assigned_to = ? WHERE id = ?',
            [newTitle, newDesc, newStatus, newAssigned, taskId]
        );

        const [rows] = await db.query(TASK_SQL + ' WHERE t.id = ?', [taskId]);
        const task   = rows[0];

        // Resolve updater name
        let updaterName = 'Someone';
        if (updated_by) {
            const [ud] = await db.query('SELECT username FROM users WHERE id = ?', [updated_by]);
            if (ud.length) updaterName = ud[0].username;
        }

        // Compose action string
        let action = 'updated task';
        if (cur.status !== newStatus)           action = `moved task to "${newStatus}"`;
        else if (cur.assigned_to !== newAssigned) {
            action = newAssigned ? `assigned task to ${task.assigned_username}` : 'unassigned task';
        }

        await logActivity(cur.board_id, updated_by, updaterName, action, taskId, task.title);

        const activity = {
            id:         Date.now(),
            username:   updaterName,
            action,
            task_title: task.title,
            created_at: new Date().toISOString()
        };

        req.io.to(`board:${cur.board_id}`).emit('task-updated',  task);
        req.io.to(`board:${cur.board_id}`).emit('new-activity',  activity);

        res.json(task);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// ----------------------------------------
// DELETE /api/tasks/:id
// ----------------------------------------
router.delete('/:id', async (req, res) => {
    const { userId, username } = req.body;

    try {
        const [existing] = await db.query('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
        if (!existing.length) return res.status(404).json({ error: 'Task not found' });
        const task = existing[0];

        await db.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);

        await logActivity(task.board_id, userId, username || 'Someone',
                          'deleted task', task.id, task.title);

        const activity = {
            id:         Date.now(),
            username:   username || 'Someone',
            action:     'deleted task',
            task_title: task.title,
            created_at: new Date().toISOString()
        };

        req.io.to(`board:${task.board_id}`).emit('task-deleted',  { id: task.id, status: task.status });
        req.io.to(`board:${task.board_id}`).emit('new-activity',  activity);

        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
