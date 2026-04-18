# Sprint Board – Real-Time Collaborative Task Manager

A real-time task board where team members can manage tasks together. Any change made by one user (adding, editing, moving, or deleting a task) is instantly visible to everyone else on the board — no page refresh needed.

## What it does

- Create multiple project boards
- Add task cards with a title, description, and status (To Do / Doing / Done)
- Assign tasks to specific team members
- Drag and drop cards between columns to update their status
- See who else is currently on the board (live presence)
- Activity feed that shows what everyone is doing in real time
- Share a board link with teammates to invite them

## Tech stack

- **Frontend** – Vanilla JavaScript, HTML, CSS
- **Backend** – Node.js with Express
- **Real-time** – Socket.io
- **Database** – MySQL

## How to run it locally

1. Clone the repo
2. Run `npm install`
3. Update your MySQL password in `backend/db.js`
4. Import the database schema:
   ```
   mysql -u root -p < database/schema.sql
   ```
5. Start the server:
   ```
   npm run dev
   ```
6. Open `http://localhost:3000`

## Project structure

```
sprint-board/
├── backend/
│   ├── server.js        (Express + Socket.io setup)
│   ├── db.js            (MySQL connection)
│   └── routes/
│       ├── boards.js    (board APIs)
│       ├── users.js     (login API)
│       ├── tasks.js     (task APIs + real-time events)
│       └── activity.js  (activity log API)
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
└── database/
    └── schema.sql
```
