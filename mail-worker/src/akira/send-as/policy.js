export const emptyPolicy = () => ({ scope: 'off', domains: [], accounts: [], reply: false, forward: false });

export function validatePolicy(input, domains) {
	if (!input || !['off', 'all', 'domain', 'accounts'].includes(input.scope)) return null;
	const policy = { ...emptyPolicy(), scope: input.scope, reply: input.reply === true, forward: input.forward === true };
	if (input.scope === 'domain') {
		const valid = new Set(domains.map(d => d.replace(/^@/, '').toLowerCase()));
		if (!Array.isArray(input.domains) || !input.domains.length || input.domains.some(d => !valid.has(d))) return null;
		policy.domains = [...new Set(input.domains)];
	}
	if (input.scope === 'accounts') {
		if (!Array.isArray(input.accounts) || !input.accounts.length ||
			input.accounts.some(id => !Number.isSafeInteger(id) || id <= 0)) return null;
		policy.accounts = [...new Set(input.accounts)];
	}
	return policy;
}

export function policyKeys(policy) {
	const keys = [];
	if (['all', 'domain', 'accounts'].includes(policy.scope)) keys.push('email:send-as');
	if (policy.reply) keys.push('all-email:reply');
	if (policy.forward) keys.push('all-email:forward');
	return keys;
}

export function mayAct(policy, permissions, action, admin) {
	return ['reply', 'forward'].includes(action) && (admin ||
		(permissions.includes('all-email:query') && permissions.includes('email:send') && policy[action] === true));
}

// Used for search and the final authorization check. Only return fields needed by the composer.
export function senderQuery(actor, policy, admin, { query = '', id, signature = false } = {}) {
	const bind = [actor.userId];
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
export function deliveryIdentity(actorId, sender) {
	return { accountId: sender.accountId, userId: sender.userId, actorId, sendEmail: sender.email };
}
