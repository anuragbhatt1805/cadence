const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  database: process.env.POSTGRES_DB || 'cadence_db',
  user: process.env.POSTGRES_USER || 'cadence_user',
  password: process.env.POSTGRES_PASSWORD || 'cadence_password',
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
