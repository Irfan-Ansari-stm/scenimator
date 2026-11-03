const ApiError = require('../utils/ApiError');

/**
 * A small, explicit query helper for straightforward per-table CRUD used by
 * the simpler modules (tracks, keyframes, effects, comments, versions,
 * notification preferences, etc). It deliberately does NOT try to be a full
 * ORM: every column list is whitelisted by the caller, so there is no risk
 * of a client-controlled field name ever reaching raw SQL. Complex modules
 * (auth, projects, ai-animate, billing) use hand-written queries instead of
 * this helper because their logic doesn't reduce cleanly to plain CRUD.
 */
function buildInsert(table, data) {
  const columns = Object.keys(data);
  if (columns.length === 0) throw ApiError.badRequest('No fields provided.');
  const values = columns.map((c) => data[c]);
  const placeholders = columns.map((_, i) => `$${i + 1}`);
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
  return { sql, values };
}

function buildUpdate(table, id, data, { idColumn = 'id' } = {}) {
  const columns = Object.keys(data);
  if (columns.length === 0) throw ApiError.badRequest('No fields provided to update.');
  const setClauses = columns.map((c, i) => `${c} = $${i + 1}`);
  const values = columns.map((c) => data[c]);
  values.push(id);
  const sql = `UPDATE ${table} SET ${setClauses.join(', ')} WHERE ${idColumn} = $${values.length} RETURNING *`;
  return { sql, values };
}

async function insert(client, table, data) {
  const { sql, values } = buildInsert(table, data);
  const { rows } = await client.query(sql, values);
  return rows[0];
}

async function updateById(client, table, id, data, opts) {
  const { sql, values } = buildUpdate(table, id, data, opts);
  const { rows } = await client.query(sql, values);
  if (rows.length === 0) throw ApiError.notFound('Record not found.');
  return rows[0];
}

async function findById(client, table, id, { idColumn = 'id' } = {}) {
  const { rows } = await client.query(`SELECT * FROM ${table} WHERE ${idColumn} = $1`, [id]);
  if (rows.length === 0) throw ApiError.notFound('Record not found.');
  return rows[0];
}

async function deleteById(client, table, id, { idColumn = 'id' } = {}) {
  const { rowCount } = await client.query(`DELETE FROM ${table} WHERE ${idColumn} = $1`, [id]);
  if (rowCount === 0) throw ApiError.notFound('Record not found.');
}

module.exports = { insert, updateById, findById, deleteById, buildInsert, buildUpdate };
