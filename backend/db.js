// =========================================
// backend/db.js
// MySQL database connection setup
// =========================================

const mysql = require('mysql2');

// Create a connection pool (more efficient than single connection)
const pool = mysql.createPool({
    host: 'localhost',       // MySQL server host
    user: 'root',            // MySQL username — change if different
    password: 'ACHU@143',            // MySQL password — change to your password
    database: 'sprint_board',// Database name (must match schema.sql)
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Export the promise-based version for async/await support
const db = pool.promise();

module.exports = db;
