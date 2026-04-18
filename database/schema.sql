-- =========================================
-- Sprint Board — Full Schema (v2)
-- Run this entire file in MySQL to reset DB
-- =========================================

CREATE DATABASE IF NOT EXISTS sprint_board;
USE sprint_board;

-- Drop in reverse FK order
DROP TABLE IF EXISTS activity_log;
DROP TABLE IF EXISTS tasks;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS boards;

-- ----------------------------------------
-- BOARDS
-- ----------------------------------------
CREATE TABLE boards (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    description VARCHAR(500),
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------
-- USERS  (username-only auth, no passwords)
-- ----------------------------------------
CREATE TABLE users (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    username     VARCHAR(100) NOT NULL UNIQUE,
    avatar_color VARCHAR(7)  DEFAULT '#7c6cf0',
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------
-- TASKS
-- ----------------------------------------
CREATE TABLE tasks (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    board_id    INT NOT NULL,
    title       VARCHAR(255) NOT NULL,
    description TEXT,
    status      ENUM('todo','doing','done') NOT NULL DEFAULT 'todo',
    assigned_to INT NULL,
    created_by  INT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (board_id)    REFERENCES boards(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_to) REFERENCES users(id)  ON DELETE SET NULL,
    FOREIGN KEY (created_by)  REFERENCES users(id)  ON DELETE SET NULL
);

-- ----------------------------------------
-- ACTIVITY LOG
-- ----------------------------------------
CREATE TABLE activity_log (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    board_id   INT NOT NULL,
    user_id    INT NULL,
    username   VARCHAR(100),
    action     VARCHAR(500) NOT NULL,
    task_id    INT NULL,
    task_title VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
);

-- ----------------------------------------
-- SAMPLE DATA
-- ----------------------------------------
INSERT INTO boards (name, description) VALUES
    ('My First Sprint',  'Getting started with Sprint Board'),
    ('Product Roadmap',  'Q2 2026 goals and milestones');

INSERT INTO users (username, avatar_color) VALUES
    ('Alice',   '#7c6cf0'),
    ('Bob',     '#34d399'),
    ('Charlie', '#f59e0b');

INSERT INTO tasks (board_id, title, status, created_by, assigned_to) VALUES
    (1, 'Design landing page',          'done',  1, 1),
    (1, 'Set up backend API',           'doing', 2, 2),
    (1, 'Write unit tests',             'todo',  3, 3),
    (1, 'Create user onboarding flow',  'todo',  1, NULL);

INSERT INTO activity_log (board_id, user_id, username, action, task_title) VALUES
    (1, 1, 'Alice',   'created this board',       NULL),
    (1, 1, 'Alice',   'added task', 'Design landing page'),
    (1, 2, 'Bob',     'added task', 'Set up backend API'),
    (1, 3, 'Charlie', 'added task', 'Write unit tests');
