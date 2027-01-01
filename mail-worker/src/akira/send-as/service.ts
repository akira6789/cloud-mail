import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';
import { eq, sql } from 'drizzle-orm';
import role from '../../entity/role';
import { current, db, env } from '../../hono/context';
import settingService from '../../service/setting-service';
import type { User } from '../../entity/user';
import type { SQL } from 'drizzle-orm';
import type { RoleVo } from '../../entity/vo/role';
import type { SendAsPolicy, SenderOptions } from './policy';
import BizError from '../../error/biz-error';
import permService from '../../service/perm-service';
import { emptyPolicy, validatePolicy, senderQuery, mayAct } from './policy.js';

export const grants = sqliteTable('akira_send_as_permission', {
	roleId: integer('role_id').primaryKey(),
	policy: text('policy').notNull()
});

export function deny(): never {
	throw new BizError('Send As / All Mail: permission denied', 403);
}

export function isAdmin() {
	return !!env().admin && current().http?.get('user')?.email === env().admin;
}

export async function readPolicy(roleId: number): Promise<SendAsPolicy> {
	const row = await db().select().from(grants).where(eq(grants.roleId, roleId)).get();
	return row ? JSON.parse(row.policy) : emptyPolicy();
}

export async function checkedPolicy(input: unknown) {
	if (input === undefined) return;
	if (!isAdmin()) deny();
	const policy = validatePolicy(input, (await settingService.query()).domainList);
	if (!policy) throw new BizError('Invalid Send As scope', 400);
	if (policy.accounts.length) {
		const row = await env().db.prepare(
			'SELECT count(*) AS n FROM account a JOIN user u ON a.user_id=u.user_id WHERE a.is_del=0 AND u.is_del=0 AND u.status=0 AND lower(u.email)<>lower(?) AND a.account_id IN (SELECT value FROM json_each(?))'
		).bind(env().admin, JSON.stringify(policy.accounts)).first<{n:number}>();
		if (!row || row.n !== policy.accounts.length) throw new BizError('Invalid or unavailable sender account', 400);
	}
	return JSON.stringify(policy);
}

export function policyWrite(db: ReturnType<typeof import("../../hono/context").db>, roleId: number | SQL, policy: string) {
	// INSERT ... SELECT prevents orphan grants when a role no longer exists.
	return db.insert(grants).select(sql`SELECT ${roleId}, ${policy} WHERE EXISTS(SELECT 1 FROM ${role} WHERE ${role.roleId} = ${roleId})`).onConflictDoUpdate({ target: grants.roleId, set: { policy } });
}

export async function attachPolicies(roles: RoleVo[]) {
	if (!isAdmin()) return;
	const rows = await db().select().from(grants).all();
	const byId = new Map(rows.map(row => [row.roleId, JSON.parse(row.policy) as SendAsPolicy]));
	const ids = [...new Set([...byId.values()].flatMap(p => p.accounts))];
	const labels = ids.length ? (await env().db.prepare(
		'SELECT account_id AS accountId, email FROM account WHERE is_del=0 AND account_id IN (SELECT value FROM json_each(?))'
	).bind(JSON.stringify(ids)).all<{accountId:number,email:string}>()).results : [];
	for (const role of roles) {
		role.sendAs = byId.get(role.roleId) || emptyPolicy();
		role.senderLabels = labels.filter(a => role.sendAs?.accounts.includes(a.accountId));
	}
}

export async function allowedSenders(actor: User | undefined, options: SenderOptions) {
	if (options.id !== undefined && (!Number.isSafeInteger(options.id) || options.id <= 0)) deny();
	if (!actor || actor.status !== 0 || actor.isDel !== 0) deny();
	const admin = !!env().admin && actor.email === env().admin;
	if (!admin && (options.manage || !(await permService.userPermKeys(actor.userId)).includes('email:send'))) deny();
	const policy = admin ? emptyPolicy() : await readPolicy(actor.type);
	const { sql: query, bind } = senderQuery(actor, policy, env().admin, options);
	const { results } = await env().db.prepare(query).bind(...bind).all<{accountId:number,email:string,name:string,userId:number,signature?:string}>();
	return results;
}

export async function checkSource(actor: User, params: {fromAllMail?:boolean,sendType:string}, source: {userId:number} | undefined) {
	if (!source) deny();
	if (source.userId === actor.userId && !params.fromAllMail) return;
	if (actor.email === env().admin) return;
	const policy = await readPolicy(actor.type);
	const keys = await permService.userPermKeys(actor.userId);
	if (!mayAct(policy, keys, params.sendType, false)) deny();
}
