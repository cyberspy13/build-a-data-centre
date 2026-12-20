// A pretend Cloudflare D1 database for the tests: the same calls as D1, with SQLite from Node (node:sqlite).
// It starts empty, like a new D1 database: the server makes its own tables.
const { DatabaseSync } = require('node:sqlite');

module.exports = function fakeD1(file = ':memory:') {
  const db = new DatabaseSync(file);
  const plain = r => (r ? { ...r } : null);
  const statement = (sql, args = []) => ({
    sql, args,
    bind: (...a) => statement(sql, a),
    first: async col => { const r = plain(db.prepare(sql).get(...args)); return col ? (r ? r[col] : null) : r; },
    all: async () => ({ results: db.prepare(sql).all(...args).map(plain), success: true, meta: {} }),
    run: async () => { const i = db.prepare(sql).run(...args); return { results: [], success: true, meta: { changes: Number(i.changes), last_row_id: Number(i.lastInsertRowid) } }; },
  });
  return {
    prepare: sql => statement(sql),
    // like D1: all statements together, or none of them
    batch: async list => {
      db.exec('BEGIN');
      try { const out = list.map(s => { const i = db.prepare(s.sql).run(...s.args); return { results: [], success: true, meta: { changes: Number(i.changes) } }; }); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    exec: async sql => { db.exec(sql); return { count: 1 }; },
    sqlite: db,
  };
};
