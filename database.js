const { Pool } = require('pg');
const { AsyncLocalStorage } = require('async_hooks');
const { schema } = require('./postgres-schema');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Add your Neon connection string to the environment.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: Number(process.env.PG_POOL_MAX || 5),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

const transactionContext = new AsyncLocalStorage();

async function initialize() {
  const client = await pool.connect();
  try {
    for (const statement of schema) {
      await client.query(statement);
    }

    const planCheck = await client.query('SELECT COUNT(*)::int AS total FROM plans');
    if (Number(planCheck.rows[0].total) === 0) {
      await client.query(
        `INSERT INTO plans (name, category, description, minimum_amount, risk_level, term)
         VALUES
         ($1, $2, $3, $4, $5, $6),
         ($7, $8, $9, $10, $11, $12),
         ($13, $14, $15, $16, $17, $18)`,
        [
          'Core Wealth', 'Managed portfolios',
          'A portfolio category overview. Product terms and execution require an approved provider.',
          100, 'To be assessed', 'To be confirmed',
          'Global Markets', 'Equities',
          'Explore equity investment information. No trades are placed by this platform.',
          250, 'To be assessed', 'To be confirmed',
          'Fixed Income', 'Bonds',
          'Fixed-income information and plan administration placeholder.',
          500, 'To be assessed', 'To be confirmed'
        ]
      );
    }
    console.log('NexaVest PostgreSQL database connected.');
  } finally {
    client.release();
  }
}

const ready = initialize();

function translateSql(input) {
  let sql = String(input || '').trim().replace(/;\s*$/, '');
  let ignoreConflict = false;

  sql = sql.replace(/^INSERT\s+OR\s+IGNORE\s+INTO\s+/i, () => {
    ignoreConflict = true;
    return 'INSERT INTO ';
  });

  sql = sql.replace(/\b([A-Za-z_][A-Za-z0-9_.]*)\s*=\s*\?(\s+COLLATE\s+NOCASE)/gi,
    (match, column) => `LOWER(${column}) = LOWER(?)`);
  // Translate SQLite-only column types and auto-increment syntax used by the existing route files.
  sql = sql.replace(/INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/gi, 'SERIAL PRIMARY KEY');
  sql = sql.replace(/\bDATETIME\b/gi, 'TIMESTAMP');
  sql = sql.replace(/\bREAL\b/gi, 'DOUBLE PRECISION');
  sql = sql.replace(/\s+COLLATE\s+NOCASE/gi, '');

  let index = 0;
  sql = sql.replace(/\?/g, () => '$' + (++index));

  if (ignoreConflict) {
    sql += ' ON CONFLICT DO NOTHING';
  }
  return sql;
}

function callbackError(callback, error) {
  if (typeof callback === 'function') callback.call({}, error);
  else console.error('Database query error:', error.message);
}

function run(sql, params, callback) {
  if (typeof params === 'function') {
    callback = params;
    params = [];
  }
  params = params || [];
  const original = String(sql || '').trim();
  const command = original.split(/\s+/)[0].toUpperCase();

  // BEGIN IMMEDIATE is represented by a pinned PostgreSQL transaction.
  if (/^BEGIN(?:\s+IMMEDIATE)?$/i.test(original)) {
    ready.then(() => pool.connect()).then(async (client) => {
      try {
        await client.query('BEGIN');
        transactionContext.run({ client }, () => {
          if (callback) callback.call({ lastID: undefined, changes: 0 }, null);
        });
      } catch (error) {
        client.release();
        callbackError(callback, error);
      }
    }).catch(error => callbackError(callback, error));
    return this;
  }

  const finishTransaction = /^COMMIT$/i.test(original) || /^ROLLBACK$/i.test(original);
  const context = transactionContext.getStore();

  const execute = async () => {
    await ready;
    let client = context && context.client;
    let acquired = false;
    if (!client) {
      client = await pool.connect();
      acquired = true;
    }

    try {
      let statement = translateSql(sql);
      const isInsert = /^INSERT\b/i.test(statement);
      if (command === 'INSERT' && isInsert && !/\bRETURNING\b/i.test(statement)) {
        statement += ' RETURNING id';
      }
      const result = await client.query(statement, params);
      const row = result.rows && result.rows[0];
      const meta = {
        lastID: row && row.id !== undefined ? Number(row.id) : undefined,
        changes: Number(result.rowCount || 0)
      };

      if (finishTransaction && context && context.client) {
        // Run post-commit callbacks outside the transaction context. Some callbacks
        // write audit records, which must use a fresh pool connection.
        if (callback) transactionContext.run(undefined, () => callback.call(meta, null));
        context.client.release();
        return;
      }
      if (callback) callback.call(meta, null);
    } catch (error) {
      if (finishTransaction && context && context.client) {
        try { await context.client.query('ROLLBACK'); } catch (_) {}
        context.client.release();
      }
      if (callback) {
        if (finishTransaction) transactionContext.run(undefined, () => callback.call({ lastID: undefined, changes: 0 }, error));
        else callback.call({ lastID: undefined, changes: 0 }, error);
      }
      else console.error('Database query error:', error.message);
    } finally {
      if (acquired) client.release();
    }
  };

  execute().catch(error => callbackError(callback, error));
  return this;
}

function get(sql, params, callback) {
  if (typeof params === 'function') {
    callback = params;
    params = [];
  }
  queryRows(sql, params, (error, rows) => {
    if (callback) callback(error || null, rows && rows[0]);
    else if (error) console.error('Database query error:', error.message);
  });
  return this;
}

function all(sql, params, callback) {
  if (typeof params === 'function') {
    callback = params;
    params = [];
  }
  queryRows(sql, params, (error, rows) => {
    if (callback) callback(error || null, rows || []);
    else if (error) console.error('Database query error:', error.message);
  });
  return this;
}

function queryRows(sql, params, callback) {
  const context = transactionContext.getStore();
  (async () => {
    await ready;
    const client = context && context.client ? context.client : pool;
    const result = await client.query(translateSql(sql), params || []);
    callback(null, result.rows || []);
  })().catch(error => callback(error, []));
}

const db = {
  ready,
  pool,
  run,
  get,
  all,
  serialize(callback) { if (typeof callback === 'function') callback(); return this; },
  close(callback) {
    pool.end().then(() => callback && callback(null)).catch(error => callbackError(callback, error));
  }
};

module.exports = db;
