// =========================================
// frontend/script.js — Sprint Board v2
// SPA: Login → Boards → Board (Kanban)
// =========================================

// ---------- PALETTE (matches CSS) ----------
const PALETTE = ['#7c6cf0','#34d399','#f59e0b','#f87171','#60a5fa','#c084fc','#fb923c','#38bdf8'];

// ---------- GLOBAL STATE ----------
const state = {
    user:          null,    // { id, username, avatar_color }
    currentBoard:  null,    // { id, name }
    tasks:         [],      // all tasks for current board
    allUsers:      [],      // all users from DB (for assignee dropdown)
    editingTaskId: null,    // null = new task, number = edit existing
    addingStatus:  'todo',  // default status for new task modal
};

// ---------- SOCKET ----------
const socket = io();

// ==========================================================
//  INIT
// ==========================================================
document.addEventListener('DOMContentLoaded', init);

async function init() {
    setupColorSwatches();
    setupSocketListeners();
    setupEventListeners();

    const saved = localStorage.getItem('sb_user');
    if (saved) {
        try {
            state.user = JSON.parse(saved);
            syncHeaderUser();
            showView('boards');
            await loadBoards();
        } catch {
            localStorage.removeItem('sb_user');
            showView('login');
        }
    } else {
        showView('login');
    }
}

// ==========================================================
//  VIEW SWITCHER
// ==========================================================
function showView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById(`${name}-view`).classList.remove('hidden');
}

// ==========================================================
//  COLOR PICKER (Login)
// ==========================================================
let selectedColor = PALETTE[0];

function setupColorSwatches() {
    const container = document.getElementById('color-swatches');
    PALETTE.forEach((color, i) => {
        const btn = document.createElement('button');
        btn.className    = 'color-swatch' + (i === 0 ? ' active' : '');
        btn.style.background = color;
        btn.dataset.color    = color;
        btn.title            = color;
        btn.addEventListener('click', () => {
            selectedColor = color;
            container.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
            btn.classList.add('active');
        });
        container.appendChild(btn);
    });
}

// ==========================================================
//  AUTH — Login / Logout
// ==========================================================
async function login() {
    const username = document.getElementById('login-username').value.trim();
    if (!username) { showError('login-error', 'Please enter your name.'); return; }

    try {
        const user = await api('/api/users/login', 'POST', {
            username,
            avatar_color: selectedColor
        });
        state.user = user;
        localStorage.setItem('sb_user', JSON.stringify(user));
        syncHeaderUser();
        hideError('login-error');
        showView('boards');
        await loadBoards();
    } catch (err) {
        showError('login-error', err.message);
    }
}

function logout() {
    if (state.currentBoard) {
        socket.emit('leave-board', { boardId: state.currentBoard.id });
    }
    localStorage.removeItem('sb_user');
    state.user         = null;
    state.currentBoard = null;
    state.tasks        = [];
    showView('login');
    document.getElementById('login-username').value = '';
}

// ==========================================================
//  BOARDS LIST
// ==========================================================
async function loadBoards() {
    const grid  = document.getElementById('boards-grid');
    const empty = document.getElementById('boards-empty');
    grid.innerHTML = '<div class="loading-state">Loading boards…</div>';
    empty.classList.add('hidden');

    try {
        const [boards, users] = await Promise.all([
            api('/api/boards'),
            api('/api/users'),
        ]);
        state.allUsers = users;
        grid.innerHTML = '';

        if (boards.length === 0) {
            empty.classList.remove('hidden');
            return;
        }
        boards.forEach(b => grid.appendChild(makeBoardCard(b)));
    } catch (err) {
        grid.innerHTML = `<div class="error-state">⚠️ Failed to load boards: ${escHtml(err.message)}</div>`;
    }
}

function makeBoardCard(board) {
    const colors = ['#7c6cf0','#34d399','#f59e0b','#60a5fa','#f87171','#c084fc','#fb923c'];
    const accent = colors[board.id % colors.length];

    const card = document.createElement('div');
    card.className = 'board-card';
    card.dataset.id = board.id;
    card.style.setProperty('--board-accent', accent);

    card.innerHTML = `
        <div class="board-card-accent"></div>
        <div class="board-card-body">
            <h3 class="board-card-name">${escHtml(board.name)}</h3>
            ${board.description ? `<p class="board-card-desc">${escHtml(board.description)}</p>` : ''}
            <div class="board-card-meta">
                <span class="meta-badge">📋 ${board.task_count || 0} tasks</span>
                <span class="meta-badge">👥 ${board.member_count || 0} members</span>
            </div>
        </div>
        <div class="board-card-footer">
            <button class="btn btn-primary btn-sm" data-open="${board.id}">Open Board →</button>
            <button class="btn btn-ghost btn-icon" data-delete-board="${board.id}" title="Delete board">🗑</button>
        </div>`;

    card.querySelector('[data-open]').addEventListener('click', () => openBoard(board));
    card.querySelector('[data-delete-board]').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteBoard(board.id, card);
    });
    return card;
}

async function createBoard() {
    const name = document.getElementById('board-name-input').value.trim();
    const desc = document.getElementById('board-desc-input').value.trim();
    if (!name) { showError('board-modal-error', 'Board name is required.'); return; }

    try {
        const board = await api('/api/boards', 'POST', {
            name, description: desc, userId: state.user?.id
        });
        closeModal('board-modal');
        document.getElementById('board-name-input').value = '';
        document.getElementById('board-desc-input').value = '';
        showToast(`✅ Board "${board.name}" created!`);
        await loadBoards();
    } catch (err) {
        showError('board-modal-error', err.message);
    }
}

async function deleteBoard(id, cardEl) {
    if (!confirm('Delete this board and ALL its tasks? This cannot be undone.')) return;
    try {
        await api(`/api/boards/${id}`, 'DELETE');
        cardEl.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => {
            cardEl.remove();
            if (!document.querySelector('.board-card')) {
                document.getElementById('boards-empty').classList.remove('hidden');
            }
        }, 300);
        showToast('🗑 Board deleted');
    } catch (err) {
        showToast(`❌ ${err.message}`);
    }
}

// ==========================================================
//  OPEN A BOARD  (Kanban view)
// ==========================================================
async function openBoard(board) {
    state.currentBoard = board;
    state.tasks        = [];
    clearKanban();
    document.getElementById('board-name-header').textContent = board.name;
    syncBoardHeaderUser();
    showView('board');
    socket.emit('join-board', { boardId: board.id, user: state.user });
    await Promise.all([loadTasks(), loadActivity()]);
    setupDragAndDrop();
}

function backToBoards() {
    if (state.currentBoard) socket.emit('leave-board', { boardId: state.currentBoard.id });
    state.currentBoard = null;
    state.tasks        = [];

    // Close activity sidebar
    document.getElementById('activity-sidebar').classList.remove('open');

    showView('boards');
    loadBoards();
}

function clearKanban() {
    ['todo','doing','done'].forEach(s => {
        const el = document.getElementById(`list-${s}`);
        if (el) el.innerHTML = '';
        const cnt = document.getElementById(`count-${s}`);
        if (cnt) cnt.textContent = '0';
    });
    const feed = document.getElementById('activity-feed');
    if (feed) feed.innerHTML = '';
    const bar = document.getElementById('online-users-bar');
    if (bar) bar.innerHTML = '';
}

// ==========================================================
//  TASKS — load & render
// ==========================================================
async function loadTasks() {
    if (!state.currentBoard) return;
    try {
        const tasks = await api(`/api/tasks/board/${state.currentBoard.id}`);
        state.tasks = tasks;
        tasks.forEach(t => appendTaskCard(t));
    } catch (err) {
        showToast(`❌ Failed to load tasks: ${err.message}`);
    }
}

function appendTaskCard(task, prepend = false) {
    const list = document.getElementById(`list-${task.status}`);
    if (!list) return;
    const card = buildTaskCard(task);
    prepend ? list.prepend(card) : list.appendChild(card);
    refreshCount(task.status);
}

function buildTaskCard(task) {
    const card         = document.createElement('div');
    card.className     = 'task-card';
    card.dataset.id    = task.id;
    card.dataset.status= task.status;
    card.draggable     = true;

    const assigneeHtml = task.assigned_username
        ? `<div class="card-assignee" style="background:${task.assigned_color}" title="Assigned to ${escHtml(task.assigned_username)}">${initials(task.assigned_username)}</div>`
        : '';

    const descHtml = task.description
        ? `<p class="card-desc">${escHtml(task.description.slice(0, 100))}${task.description.length > 100 ? '…' : ''}</p>`
        : '';

    card.innerHTML = `
        <div class="card-status-bar ${task.status}-bar"></div>
        <div class="card-content">
            <div class="card-top">
                <span class="card-title">${escHtml(task.title)}</span>
                <div class="card-actions">
                    <button class="card-btn" data-edit="${task.id}" title="Edit">✏️</button>
                    <button class="card-btn" data-trash="${task.id}" title="Delete">✕</button>
                </div>
            </div>
            ${descHtml}
            <div class="card-footer">
                <span class="card-id">#${task.id}</span>
                ${assigneeHtml}
            </div>
        </div>`;

    card.querySelector('[data-edit]').addEventListener('click',  e => { e.stopPropagation(); openEditModal(task.id); });
    card.querySelector('[data-trash]').addEventListener('click', e => { e.stopPropagation(); deleteTask(task.id); });

    // Drag events
    card.addEventListener('dragstart', onDragStart);
    card.addEventListener('dragend',   onDragEnd);

    return card;
}

function refreshCount(status) {
    const list = document.getElementById(`list-${status}`);
    const cnt  = document.getElementById(`count-${status}`);
    if (list && cnt) cnt.textContent = list.children.length;
}

// ==========================================================
//  ADD / EDIT TASK MODAL
// ==========================================================
function openAddModal(status = 'todo') {
    state.editingTaskId = null;
    state.addingStatus  = status;
    document.getElementById('task-modal-title').textContent = 'Add New Task';
    document.getElementById('task-title-input').value       = '';
    document.getElementById('task-desc-input').value        = '';
    document.getElementById('task-status-input').value      = status;
    document.getElementById('task-assignee-input').value    = '';
    document.getElementById('task-delete-btn').classList.add('hidden');
    hideError('task-modal-error');
    populateAssignees();
    openModal('task-modal');
    document.getElementById('task-title-input').focus();
}

function openEditModal(taskId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;
    state.editingTaskId = taskId;
    document.getElementById('task-modal-title').textContent = 'Edit Task';
    document.getElementById('task-title-input').value       = task.title;
    document.getElementById('task-desc-input').value        = task.description || '';
    document.getElementById('task-status-input').value      = task.status;
    document.getElementById('task-delete-btn').classList.remove('hidden');
    hideError('task-modal-error');
    populateAssignees(task.assigned_to);
    openModal('task-modal');
    document.getElementById('task-title-input').focus();
}

function populateAssignees(selectedId = null) {
    const sel = document.getElementById('task-assignee-input');
    sel.innerHTML = '<option value="">— Unassigned —</option>';
    state.allUsers.forEach(u => {
        const opt     = document.createElement('option');
        opt.value     = u.id;
        opt.textContent = u.username;
        if (u.id === selectedId) opt.selected = true;
        sel.appendChild(opt);
    });
}

async function saveTask() {
    const title      = document.getElementById('task-title-input').value.trim();
    const description= document.getElementById('task-desc-input').value.trim();
    const status     = document.getElementById('task-status-input').value;
    const rawAssign  = document.getElementById('task-assignee-input').value;
    const assigned_to= rawAssign ? parseInt(rawAssign) : null;

    if (!title) { showError('task-modal-error', 'Task title is required.'); return; }
    hideError('task-modal-error');

    const saveBtn = document.getElementById('task-save-btn');
    saveBtn.disabled    = true;
    saveBtn.textContent = 'Saving…';

    try {
        if (state.editingTaskId) {
            // --- UPDATE ---
            const updated = await api(`/api/tasks/${state.editingTaskId}`, 'PUT', {
                title, description, status, assigned_to, updated_by: state.user?.id
            });
            applyLocalTaskUpdate(updated);
        } else {
            // --- CREATE ---
            const newTask = await api(`/api/tasks/board/${state.currentBoard.id}`, 'POST', {
                title, description, status, assigned_to, created_by: state.user?.id
            });
            // Socket will broadcast to others; we add it immediately for ourselves
            const exists = state.tasks.find(t => t.id === newTask.id);
            if (!exists) {
                state.tasks.unshift(newTask);
                appendTaskCard(newTask, true);
            }
        }
        closeModal('task-modal');
        showToast(`✅ Task ${state.editingTaskId ? 'updated' : 'created'}!`);
    } catch (err) {
        showError('task-modal-error', err.message);
    } finally {
        saveBtn.disabled    = false;
        saveBtn.textContent = 'Save Task';
    }
}

async function deleteTask(taskId) {
    if (!confirm('Delete this task permanently?')) return;
    try {
        await api(`/api/tasks/${taskId}`, 'DELETE', {
            userId: state.user?.id, username: state.user?.username
        });
        removeCardFromDOM(taskId);
        state.tasks = state.tasks.filter(t => t.id !== taskId);
        closeModal('task-modal');
        showToast('🗑 Task deleted');
    } catch (err) {
        showToast(`❌ ${err.message}`);
    }
}

function removeCardFromDOM(taskId) {
    const card = document.querySelector(`.task-card[data-id="${taskId}"]`);
    if (!card) return;
    const status = card.dataset.status;
    card.style.animation = 'fadeOut 0.25s ease forwards';
    setTimeout(() => { card.remove(); refreshCount(status); }, 250);
}

// Apply a task update to DOM + state (used by us AND by socket events)
function applyLocalTaskUpdate(updated) {
    const idx = state.tasks.findIndex(t => t.id === updated.id);
    const oldStatus = idx !== -1 ? state.tasks[idx].status : null;

    if (idx !== -1) state.tasks[idx] = updated;
    else state.tasks.unshift(updated);

    // Remove old card
    const oldCard = document.querySelector(`.task-card[data-id="${updated.id}"]`);
    if (oldCard) { oldCard.remove(); if (oldStatus) refreshCount(oldStatus); }

    // Insert rebuilt card
    appendTaskCard(updated, true);
}

// ==========================================================
//  DRAG AND DROP
// ==========================================================
let dragId    = null;
let dragFrom  = null;

function onDragStart(e) {
    dragId   = parseInt(this.dataset.id);
    dragFrom = this.dataset.status;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
}
function onDragEnd() {
    this.classList.remove('dragging');
    dragId   = null;
    dragFrom = null;
}

function setupDragAndDrop() {
    document.querySelectorAll('.task-list').forEach(list => {
        list.addEventListener('dragover',  e => { e.preventDefault(); list.classList.add('drag-over'); });
        list.addEventListener('dragleave', ()  => list.classList.remove('drag-over'));
        list.addEventListener('drop',      e  => handleDrop(e, list));
    });
}

async function handleDrop(e, list) {
    e.preventDefault();
    list.classList.remove('drag-over');
    if (!dragId) return;

    const newStatus = list.dataset.status;
    if (newStatus === dragFrom) return;

    const task = state.tasks.find(t => t.id === dragId);
    if (!task) return;

    // Optimistic UI update
    const card = document.querySelector(`.task-card[data-id="${dragId}"]`);
    if (card) {
        card.remove();
        refreshCount(dragFrom);
    }
    task.status = newStatus;
    if (card) {
        card.dataset.status = newStatus;
        const bar = card.querySelector('.card-status-bar');
        if (bar) bar.className = `card-status-bar ${newStatus}-bar`;
        list.prepend(card);
        refreshCount(newStatus);
    }

    try {
        await api(`/api/tasks/${dragId}`, 'PUT', { status: newStatus, updated_by: state.user?.id });
    } catch (err) {
        // Revert
        task.status = dragFrom;
        showToast(`❌ Failed to move task: ${err.message}`);
        await loadTasks(); // re-sync
    }
}

// ==========================================================
//  ACTIVITY FEED
// ==========================================================
async function loadActivity() {
    if (!state.currentBoard) return;
    try {
        const items = await api(`/api/activity/board/${state.currentBoard.id}`);
        const feed  = document.getElementById('activity-feed');
        feed.innerHTML = '';
        // Oldest first in the feed (append), newest last
        [...items].reverse().forEach(a => appendActivity(a, false));
        // Scroll to bottom
        feed.scrollTop = feed.scrollHeight;
    } catch { /* non-fatal */ }
}

function prependActivity(activity) {
    const feed = document.getElementById('activity-feed');
    if (!feed) return;
    appendActivity(activity, true);
    feed.scrollTop = feed.scrollHeight;
}

function appendActivity(activity, top = false) {
    const feed = document.getElementById('activity-feed');
    if (!feed) return;

    const item = document.createElement('div');
    item.className = 'activity-item';

    const userColor = getUserColor(activity.username);
    const inits     = initials(activity.username || '?');
    const timeStr   = fmtTime(activity.created_at);

    item.innerHTML = `
        <div class="activity-avatar" style="background:${userColor}">${inits}</div>
        <div class="activity-text">
            <strong>${escHtml(activity.username || 'Someone')}</strong>
            ${escHtml(activity.action)}
            ${activity.task_title ? `<em> "${escHtml(activity.task_title)}"</em>` : ''}
        </div>
        <span class="activity-time">${timeStr}</span>`;

    top ? feed.prepend(item) : feed.appendChild(item);
}

function getUserColor(username) {
    if (!username) return PALETTE[0];
    const user = state.allUsers.find(u => u.username === username);
    if (user) return user.avatar_color;
    const sum = [...username].reduce((a, c) => a + c.charCodeAt(0), 0);
    return PALETTE[sum % PALETTE.length];
}

// ==========================================================
//  ONLINE USERS BAR
// ==========================================================
function renderOnlineUsers(users) {
    const bar = document.getElementById('online-users-bar');
    if (!bar) return;
    bar.innerHTML = '';
    const visible = users.slice(0, 7);
    visible.forEach(u => {
        const av    = document.createElement('div');
        av.className= 'avatar sm';
        av.style.background = u.avatar_color || PALETTE[0];
        av.textContent = initials(u.username);
        av.title = u.username;
        bar.appendChild(av);
    });
    if (users.length > 7) {
        const more = document.createElement('div');
        more.className     = 'avatar sm';
        more.style.background = '#4e5b72';
        more.textContent   = `+${users.length - 7}`;
        bar.appendChild(more);
    }
}

// ==========================================================
//  SOCKET LISTENERS
// ==========================================================
function setupSocketListeners() {
    // Task added by another client
    socket.on('task-added', task => {
        if (!state.currentBoard || task.board_id != state.currentBoard.id) return;
        const exists = state.tasks.find(t => t.id === task.id);
        if (exists) return; // we added it ourselves already
        state.tasks.unshift(task);
        appendTaskCard(task, true);
        showToast(`🔔 ${task.creator_username || 'Someone'} added: "${task.title}"`);
    });

    // Task updated by another client
    socket.on('task-updated', task => {
        if (!state.currentBoard || task.board_id != state.currentBoard.id) return;
        applyLocalTaskUpdate(task);
    });

    // Task deleted by another client
    socket.on('task-deleted', ({ id, status }) => {
        state.tasks = state.tasks.filter(t => t.id !== id);
        removeCardFromDOM(id);
    });

    // Activity event (includes our own actions + others')
    socket.on('new-activity', activity => {
        prependActivity(activity);
    });

    // Online users list updated
    socket.on('online-users', users => {
        renderOnlineUsers(users);
    });
}

// ==========================================================
//  MODALS
// ==========================================================
function openModal(id) {
    const m = document.getElementById(id);
    m.classList.remove('hidden');
}
function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

// ==========================================================
//  HEADER USER SYNC
// ==========================================================
function syncHeaderUser() {
    if (!state.user) return;
    setAvatar('header-avatar', state.user);
    setText('header-username', state.user.username);
    syncBoardHeaderUser();
}
function syncBoardHeaderUser() {
    if (!state.user) return;
    setAvatar('board-user-avatar', state.user);
    setText('board-username', state.user.username);
}
function setAvatar(id, user) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.background = user.avatar_color;
    el.textContent = initials(user.username);
}
function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}

// ==========================================================
//  EVENT LISTENERS (wired up once at init)
// ==========================================================
function setupEventListeners() {
    // Login
    $('login-btn').addEventListener('click', login);
    $('login-username').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });

    // Logout
    $('logout-btn').addEventListener('click', logout);

    // Boards
    $('create-board-btn').addEventListener('click', () => { hideError('board-modal-error'); openModal('board-modal'); });
    $('empty-create-btn').addEventListener('click', () => { hideError('board-modal-error'); openModal('board-modal'); });
    $('board-save-btn').addEventListener('click', createBoard);
    $('board-name-input').addEventListener('keydown', e => { if (e.key === 'Enter') createBoard(); });

    // Board view
    $('back-to-boards').addEventListener('click', backToBoards);
    $('share-board-btn').addEventListener('click', () => {
        navigator.clipboard.writeText(window.location.href)
            .then(() => showToast('🔗 Board link copied!'))
            .catch(() => showToast('🔗 Share: ' + window.location.href));
    });
    $('toggle-activity-btn').addEventListener('click', toggleActivity);
    $('close-activity').addEventListener('click',      toggleActivity);

    // Column + buttons
    ['todo','doing','done'].forEach(s => {
        const btn = document.getElementById(`add-${s}-btn`);
        if (btn) btn.addEventListener('click', () => openAddModal(s));
    });

    // Task modal
    $('task-save-btn').addEventListener('click', saveTask);
    $('task-delete-btn').addEventListener('click', () => {
        if (state.editingTaskId) deleteTask(state.editingTaskId);
    });
    $('task-title-input').addEventListener('keydown', e => { if (e.key === 'Enter') saveTask(); });

    // Close buttons (data-close-modal)
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    // Click overlay to close
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(overlay.id); });
    });

    // Escape key
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => closeModal(m.id));
        }
    });
}

function toggleActivity() {
    document.getElementById('activity-sidebar').classList.toggle('open');
}

// ==========================================================
//  UTILITIES
// ==========================================================
function $(id) { return document.getElementById(id); }

async function api(url, method = 'GET', body = null) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body !== null) opts.body = JSON.stringify(body);
    const res  = await fetch(url, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
}

function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('show'), 3500);
}

function showError(id, msg) {
    const el = document.getElementById(id);
    if (el) { el.textContent = msg; el.classList.remove('hidden'); }
}
function hideError(id) {
    const el = document.getElementById(id);
    if (el) { el.textContent = ''; el.classList.add('hidden'); }
}

function initials(name = '') {
    return (name || '?').split(/\s+/).map(w => w[0] || '').join('').toUpperCase().slice(0, 2) || '?';
}

function escHtml(str) {
    const d = document.createElement('div');
    d.textContent = String(str);
    return d.innerHTML;
}

function fmtTime(iso) {
    if (!iso) return '';
    const diff = Math.floor((Date.now() - new Date(iso)) / 1000);
    if (diff < 5)     return 'just now';
    if (diff < 60)    return `${diff}s ago`;
    if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(iso).toLocaleDateString();
}
