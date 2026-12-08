require('dotenv').config({ path: require('path').join(__dirname, '.env.migration') });
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { Pool } = require('pg');
const { schema, tables } = require('./postgres-schema');

const sourcePath = path.join(__dirname, 'nexavest.db');
if (!fs.existsSync(sourcePath)) {
  console.error('Source database not found:', sourcePath);
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Add it to server/.env.migration.');
  process.exit(1);
}

const sqlite = new sqlite3.Database(sourcePath, sqlite3.OPEN_READONLY);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 1,
  connectionTimeoutMillis: 20000
});

function sqliteAll(sql) {
  return new Promise((resolve, reject) => {
    sqlite.all(sql, (error, rows) => error ? reject(error) : resolve(rows));
  });
}
function closeSqlite() {
  return new Promise(resolve => sqlite.close(() => resolve()));
}
function quoteIdentifier(value) {
  return '"' + String(value).replace(/"/g, '""') + '"';
}

(async () => {
  const client = await pool.connect();
  let inTransaction = false;
  try {
    console.log('Connecting to Neon and checking destination...');
    for (const statement of schema) await client.query(statement);

    const existing = {};
    let destinationHasData = false;
    for (const table of tables) {
      const result = await client.query(`SELECT COUNT(*)::int AS total FROM ${quoteIdentifier(table)}`);
      existing[table] = Number(result.rows[0].total);
      if (existing[table] > 0) destinationHasData = true;
    }
    if (destinationHasData) {
      console.error('STOPPED: Neon already contains records. No records were changed.');
      console.error('Existing Neon counts:', existing);
      console.error('This migration only runs automatically when all NexaVest destination tables are empty.');
      process.exitCode = 2;
      return;
    }

    await client.query('BEGIN');
    inTransaction = true;
    const report = {};
    let grandTotal = 0;

    for (const table of tables) {
      const rows = await sqliteAll(`SELECT * FROM ${quoteIdentifier(table)}`);
      report[table] = rows.length;
      grandTotal += rows.length;
      if (!rows.length) continue;

      const columns = Object.keys(rows[0]);
      const columnSql = columns.map(quoteIdentifier).join(', ');
      const placeholders = columns.map((_, index) => '$' + (index + 1)).join(', ');
      const insertSql = `INSERT INTO ${quoteIdentifier(table)} (${columnSql}) VALUES (${placeholders})`;

      for (const row of rows) {
        await client.query(insertSql, columns.map(column => row[column] === undefined ? null : row[column]));
      }

      if (columns.includes('id')) {
        await client.query(
          `SELECT setval(pg_get_serial_sequence($1, 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM ${quoteIdentifier(table)}), 0), 1), EXISTS(SELECT 1 FROM ${quoteIdentifier(table)}))`,
          [table]
        );
      }
    }

    const verified = {};
    for (const table of tables) {
      const result = await client.query(`SELECT COUNT(*)::int AS total FROM ${quoteIdentifier(table)}`);
      verified[table] = Number(result.rows[0].total);
      if (verified[table] !== report[table]) {
        throw new Error(`Verification failed for ${table}: source ${report[table]}, Neon ${verified[table]}`);
      }
    }

    await client.query('COMMIT');
    inTransaction = false;
    console.log('\nMIGRATION SUCCESSFUL');
    console.log('Total source records copied and verified:', grandTotal);
    console.log('Table counts:', JSON.stringify(report, null, 2));
    console.log('\nYour original nexavest.db file was opened read-only and was not modified.');
  } catch (error) {
    if (inTransaction) {
      try { await client.query('ROLLBACK'); } catch (_) {}
    }
    console.error('\nMIGRATION FAILED. Neon changes from this run were rolled back.');
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
    await closeSqlite();
  }
})();
