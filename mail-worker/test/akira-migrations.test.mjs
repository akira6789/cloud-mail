import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { akiraDbInit, AKIRA_DB_VERSION } from '../src/init/akira-init.ts';

// Execute the real migration SQL against an isolated SQLite database using a
// small D1-compatible prepare/batch adapter. No production credentials required.
function database() {
 const sqlite = new DatabaseSync(':memory:');
 const db = {
  prepare(sql) { return { sql, args: [], bind(...args) { this.args=args; return this; }, async run() { return sqlite.prepare(sql).run(...this.args); }, async all() { return {results: sqlite.prepare(sql).all(...this.args)}; } }; },
  async batch(stmts) {
   sqlite.exec('BEGIN');
   try { const results=[]; for (const stmt of stmts) results.push(await stmt.run()); sqlite.exec('COMMIT'); return results; }
   catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  },
 };
 return {sqlite, c: {env:{db}}};
}
const cols=(sqlite,table)=>sqlite.prepare(`PRAGMA table_info(${table})`).all().map(row=>row.name);

// Keep the actual migration body; replace only the unrelated service imports for the SQL test.
import { stripTypeScriptTypes } from 'node:module';
import { runWithContext } from '../src/hono/storage.ts';
const source = await readFile(new URL('../src/init/init.ts', import.meta.url),'utf8');
const moduleSource = stripTypeScriptTypes(source)
 .replace("import { env } from '../hono/context';", `import { current } from ${JSON.stringify(new URL('../src/hono/storage.ts',import.meta.url).href)}; const env = () => current().env;`)
 .replace("from './akira-init';", `from ${JSON.stringify(new URL('../src/init/akira-init.ts', import.meta.url).href)};`);
const {dbInit: actual} = await import('data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64'));
const dbInit = new Proxy(actual,{get(target,key){return c => runWithContext({env:c.env},()=>target[key]());}});

async function legacy(c) {
 for (const name of ['v2_7DB','intDB','v2_3DB','v2_4DB','v2_5DB','v2_6DB','v2_8DB','v3_0DB','v3_1DB','v3_2DB','v3_3DB','v3_4DB','v3_5DB','v3_6DB']) await dbInit[name](c);
 await c.env.db.prepare('ALTER TABLE email DROP COLUMN trash_time').run();
 await c.env.db.prepare('ALTER TABLE email DROP COLUMN folder_id').run();
 await c.env.db.prepare('ALTER TABLE email DROP COLUMN summary').run();
}
function verify(sqlite) {
 for (const [table,fields] of Object.entries({akira_send_as_permission:['role_id','policy'], setting:['group_config','trash_clean_days'], account:['signature'], email:['trash_time','folder_id','summary'], role:['folder_count'], folder:['folder_id','user_id'], cache:['key','value']})) {
  for (const field of fields) assert.ok(cols(sqlite,table).includes(field),`${table}.${field}`);
 }
}
test('fresh schema includes upstream and fork columns, repeat migration is safe',async()=>{
 const {sqlite,c}=database();
 await dbInit.init(c); verify(sqlite);
 await dbInit.init(c); verify(sqlite);
 assert.equal(AKIRA_DB_VERSION,3);
});
test('upgrade from existing fork preserves group configuration, signature and users',async()=>{
 const {sqlite,c}=database(); await legacy(c); await akiraDbInit.init(c);
 const config=JSON.stringify({'staff@example.com':{members:'*',senders:['admin@example.com']}});
 sqlite.prepare('UPDATE setting SET group_config = ?').run(config);
 sqlite.prepare('INSERT INTO account(email,name,user_id,signature) VALUES (?,?,?,?)').run('admin@example.com','Akira',1,'<!--sig:on--><p>Test</p>');
 await dbInit.init(c); verify(sqlite);
 assert.equal(sqlite.prepare('SELECT group_config FROM setting').get().group_config,config);
 const account=sqlite.prepare('SELECT name,signature FROM account WHERE email=?').get('admin@example.com');
 assert.equal(account.name,'Akira');assert.equal(account.signature,'<!--sig:on--><p>Test</p>');
});
test('partially upgraded fork adds missing signature without resetting group configuration',async()=>{
 const {sqlite,c}=database(); await legacy(c); await akiraDbInit.akira_001DB(c);
 sqlite.prepare('UPDATE setting SET group_config=?').run('{"staff@example.com":"*"}');
 await akiraDbInit.init(c);
 assert.ok(cols(sqlite,'account').includes('signature'));
 assert.equal(sqlite.prepare('SELECT group_config FROM setting').get().group_config,'{"staff@example.com":"*"}');
});
test('missing database table is an error, not silently marked as migrated',async()=>{
 const {c}=database(); await assert.rejects(()=>akiraDbInit.init(c));
});

test('incomplete upstream migration cannot be marked successful',async()=>{
 const {sqlite,c}=database(); await legacy(c);
 // A partial manual ALTER means the first upstream batch will roll back.
 sqlite.exec('ALTER TABLE email ADD COLUMN trash_time TEXT');
 await assert.rejects(()=>dbInit.init(c),/Upstream 3.7 migration incomplete|no such column: folder_id/);
});
