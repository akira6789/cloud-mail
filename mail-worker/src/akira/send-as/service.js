import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';
import { eq } from 'drizzle-orm';
import orm from '../../entity/orm';
import BizError from '../../error/biz-error';
import permService from '../../service/perm-service';
import { emptyPolicy, validatePolicy, senderQuery, mayAct } from './policy.js';

export const grants = sqliteTable('akira_send_as_permission', {
	roleId: integer('role_id').primaryKey(),
	policy: text('policy').notNull()
});

export function deny() {
	throw new BizError('Send As / All Mail: permission denied', 403);
}

export function isAdmin(c) {
	return !!c.env.admin && c.get('user')?.email === c.env.admin;
}

export async function readPolicy(c, roleId) {
	const row = await orm(c).select().from(grants).where(eq(grants.roleId, roleId)).get();
	return row ? JSON.parse(row.policy) : emptyPolicy();
}

export async function checkedPolicy(c, input) {
	if (input === undefined) return;
	if (!isAdmin(c)) deny();
	const policy = validatePolicy(input, c.get('setting').domainList);
	if (!policy) throw new BizError('Invalid Send As scope', 400);
	if (policy.accounts.length) {
		const row = await c.env.db.prepare(
			'SELECT count(*) AS n FROM account a JOIN user u ON a.user_id=u.user_id WHERE a.is_del=0 AND u.is_del=0 AND u.status=0 AND lower(u.email)<>lower(?) AND a.account_id IN (SELECT value FROM json_each(?))'
		).bind(c.env.admin, JSON.stringify(policy.accounts)).first();
		if (row.n !== policy.accounts.length) throw new BizError('Invalid or unavailable sender account', 400);
	}
	return JSON.stringify(policy);
}

export function policyWrite(db, roleId, policy) {
	return db.insert(grants).values({ roleId, policy }).onConflictDoUpdate({ target: grants.roleId, set: { policy } });
}

export async function attachPolicies(c, roles) {
	if (!isAdmin(c)) return;
	const rows = await orm(c).select().from(grants).all();
	const byId = new Map(rows.map(row => [row.roleId, JSON.parse(row.policy)]));
	const ids = [...new Set([...byId.values()].flatMap(p => p.accounts))];
	const labels = ids.length ? (await c.env.db.prepare(
		'SELECT account_id AS accountId, email FROM account WHERE is_del=0 AND account_id IN (SELECT value FROM json_each(?))'
	).bind(JSON.stringify(ids)).all()).results : [];
	for (const role of roles) {
		role.sendAs = byId.get(role.roleId) || emptyPolicy();
		role.senderLabels = labels.filter(a => role.sendAs.accounts.includes(a.accountId));
	}
}

export async function allowedSenders(c, actor, options) {
	if (options.id !== undefined && (!Number.isSafeInteger(options.id) || options.id <= 0)) deny();
	if (!actor || actor.status !== 0 || actor.isDel !== 0) deny();
	const admin = !!c.env.admin && actor.email === c.env.admin;
	if (!admin && (options.manage || !(await permService.userPermKeys(c, actor.userId)).includes('email:send'))) deny();
	const policy = admin ? emptyPolicy() : await readPolicy(c, actor.type);
	const { sql: query, bind } = senderQuery(actor, policy, c.env.admin, options);
	const { results } = await c.env.db.prepare(query).bind(...bind).all();
	return results;
}

export async function checkSource(c, actor, params, source) {
	if (!source) deny();
	if (source.userId === actor.userId && !params.fromAllMail) return;
	if (actor.email === c.env.admin) return;
	const policy = await readPolicy(c, actor.type);
	const keys = await permService.userPermKeys(c, actor.userId);
	if (!mayAct(policy, keys, params.sendType, false)) deny();
}
