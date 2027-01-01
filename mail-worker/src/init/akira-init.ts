// Fork-specific migrations use an independent namespace and version.
// Keep the upstream v3_xDB() numbering untouched.
export const AKIRA_DB_VERSION = 3;

async function hasColumn(db: D1Database, table: string, column: string) {
	// Only static table/column names declared in this module are passed here.
	const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
	return results.some(row => row.name === column);
}

async function addColumn(db: D1Database, table: string, column: string, definition: string) {
	if (await hasColumn(db, table, column)) return;
	try {
		await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
	} catch (error) {
		// Another request may have completed the same ALTER concurrently.
		// Never hide an error unless the required column now exists.
		if (!await hasColumn(db, table, column)) throw error;
	}
}

// Upstream's 3.7 batches log SQL errors rather than rethrowing. Do not
// advance the setting cache version when the expected schema is incomplete.
export async function verifyUpstream37Schema(c: {env: {db: D1Database}}) {
	const required = {
		email: ['trash_time', 'folder_id', 'summary'],
		setting: ['trash_clean_days'],
		role: ['folder_count'],
		folder: ['folder_id', 'user_id', 'name', 'sort', 'create_time'],
		cache: ['key', 'value', 'expire_time']
	};
	for (const [table, columns] of Object.entries(required)) {
		const { results } = await c.env.db.prepare(`PRAGMA table_info(${table})`).all();
		for (const column of columns) {
			if (!results.some(row => row.name === column)) {
				throw new Error(`Upstream 3.7 migration incomplete: ${table}.${column}`);
			}
		}
	}
}

export const akiraDbInit = {
	async init(c: {env: {db: D1Database}}) {
		await this.akira_001DB(c);
		await this.akira_002DB(c);
		await this.akira_003DB(c);
	},
	async akira_003DB(c: {env: {db: D1Database}}) {
		await c.env.db.prepare(`CREATE TABLE IF NOT EXISTS akira_send_as_permission (
			role_id INTEGER PRIMARY KEY REFERENCES role(role_id) ON DELETE CASCADE,
			policy TEXT NOT NULL
		)`).run();
	},
	async akira_001DB(c: {env: {db: D1Database}}) {
		await addColumn(c.env.db, 'setting', 'group_config', "TEXT NOT NULL DEFAULT '{}'");
	},
	async akira_002DB(c: {env: {db: D1Database}}) {
		await addColumn(c.env.db, 'account', 'signature', "TEXT NOT NULL DEFAULT ''");
	}
};
