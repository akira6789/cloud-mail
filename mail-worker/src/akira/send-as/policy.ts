export interface SendAsPolicy {scope: 'off'|'all'|'domain'|'accounts'; domains:string[]; accounts:number[]; reply:boolean; forward:boolean}
export interface SenderOptions {query?: string; id?: number; signature?:boolean; manage?:boolean}
export const emptyPolicy = (): SendAsPolicy => ({ scope: 'off', domains: [], accounts: [], reply: false, forward: false });

export function validatePolicy(input: unknown, domains: string[]): SendAsPolicy | null {
	if (!input || typeof input !== 'object') return null;
	const candidate = input as Partial<SendAsPolicy>;
	if (!candidate.scope || !['off', 'all', 'domain', 'accounts'].includes(candidate.scope)) return null;
	const policy = { ...emptyPolicy(), scope: candidate.scope, reply: candidate.reply === true, forward: candidate.forward === true };
	if (candidate.scope === 'domain') {
		const valid = new Set(domains.map(d => d.replace(/^@/, '').toLowerCase()));
		if (!Array.isArray(candidate.domains) || !candidate.domains.length || candidate.domains.some(d => !valid.has(d))) return null;
		policy.domains = [...new Set(candidate.domains)];
	}
	if (candidate.scope === 'accounts') {
		if (!Array.isArray(candidate.accounts) || !candidate.accounts.length ||
			candidate.accounts.some(id => !Number.isSafeInteger(id) || id <= 0)) return null;
		policy.accounts = [...new Set(candidate.accounts)];
	}
	return policy;
}

export function policyKeys(policy: SendAsPolicy) {
	const keys = [];
	if (['all', 'domain', 'accounts'].includes(policy.scope)) keys.push('email:send-as');
	if (policy.reply) keys.push('all-email:reply');
	if (policy.forward) keys.push('all-email:forward');
	return keys;
}

export function mayAct(policy: SendAsPolicy, permissions: string[], action: string, admin: boolean) {
	return ['reply', 'forward'].includes(action) && (admin ||
		(permissions.includes('all-email:query') && permissions.includes('email:send') && policy[action as "reply" | "forward"] === true));
}

// Used for search and the final authorization check. Only return fields needed by the composer.
export function senderQuery(actor: {userId:number,email:string}, policy: SendAsPolicy, admin: string | undefined, { query = '', id, signature = false }: SenderOptions = {}) {
	const bind: (string|number)[] = [actor.userId];
	let grant = '0';
	if ((admin && actor.email === admin) || policy.scope === 'all') grant = '1';
	else if (policy.scope === 'domain') {
		grant = "lower(substr(a.email, instr(a.email, '@')+1)) IN (SELECT value FROM json_each(?))";
		bind.push(JSON.stringify(policy.domains));
	} else if (policy.scope === 'accounts') {
		grant = 'a.account_id IN (SELECT value FROM json_each(?))';
		bind.push(JSON.stringify(policy.accounts));
	}
	let sql = 'SELECT a.account_id AS accountId, a.email, a.name, a.user_id AS userId' +
		(signature ? ', a.signature' : '') +
		' FROM account a JOIN user u ON u.user_id=a.user_id WHERE a.is_del=0 AND u.is_del=0 AND u.status=0' +
		' AND (a.user_id=? OR (' + grant + '))';
	if (actor.email !== admin) {
		// Never delegate the configured administrator identity.
		sql += ' AND lower(u.email)<>lower(?)';
		bind.push(admin || '');
	}
	if (id !== undefined) {
		sql += ' AND a.account_id=?';
		bind.push(id);
	} else {
		sql += ' AND instr(lower(a.email),lower(?))>0 ORDER BY a.account_id DESC LIMIT 30';
		bind.push(String(query).trim().slice(0,254));
	}
	return { sql, bind };
}

// Sender mailbox owns the sent copy. The authenticated actor pays the quota.
export function deliveryIdentity(actorId: number, sender: {accountId: number, userId: number,email: string}) {
	return { accountId: sender.accountId, userId: sender.userId, actorId, sendEmail: sender.email };
}
