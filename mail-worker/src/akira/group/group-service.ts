type GroupRule = '*' | string[] | {senders?: '*' | string[], members?: '*' | string[]};
type GroupPlan = {suffix: string, from: string, members: Set<string> | null};
export const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase();
const domain = (address: string) => address.slice(address.lastIndexOf('@'));
const list = (values: unknown) => new Set(Array.isArray(values) ? values.map(normalize).filter(Boolean) : []);

export function groupRules(config: unknown): Map<string, GroupRule> {
	if (typeof config === 'string') {
		try {
			config = JSON.parse(config || '{}');
		} catch {
			console.error({ operation: 'group.invalidConfig' });
			return new Map();
		}
	}
	return new Map(Object.entries((config || {}) as Record<string, GroupRule>).map(([address, rule]) => [normalize(address), rule]));
}

// Only explicitly configured groups expand. A wildcard covers one domain.
export function authorize(rules: Map<string, GroupRule>, address: string, sender: string, domains: string[]): GroupPlan | {error: string} | null {
	const key = normalize(address);
	if (!rules.has(key)) return null;
	const from = normalize(sender);
	const suffix = domain(key);
	const allowed = list(domains);
	if (!from.includes('@') || !(allowed.size ? allowed.has(domain(from)) : domain(from) === suffix)) {
		return { error: 'onlyInternalGroupSend' };
	}
	const rule = rules.get(key);
	const legacy = rule === '*' || Array.isArray(rule);
	const senders = legacy ? '*' : (rule as Exclude<GroupRule, string | string[]>)?.senders ?? '*';
	if (senders !== '*' && !list(senders).has(from)) return { error: 'noGroupSendPerm' };
	const members = legacy ? rule : (rule as Exclude<GroupRule, string | string[]>)?.members;
	return { suffix, from, members: members === '*' ? null : list(members) };
}

export async function resolveMembers<T extends {email: string}>(plan: GroupPlan, rules: Map<string, GroupRule>, lookup: (suffix: string, targets: string[] | null) => Promise<T[]>) {
	const accepts = (key: string) => domain(key) === plan.suffix && key !== plan.from && !rules.has(key);
	const targets = plan.members && [...plan.members].filter(accepts);
	if (targets && !targets.length) return [];
	const accounts = await lookup(plan.suffix, targets);
	const unique = new Map<string, T>();
	for (const row of accounts) {
		const key = normalize(row.email);
		if (accepts(key) && (!plan.members || plan.members.has(key))) unique.set(key, row);
	}
	return [...unique.values()];
}

export async function expand(addresses: string[], settings: {groupConfig: unknown, domainList: string[]}, sender: string, lookup: (suffix: string, targets: string[] | null) => Promise<{email: string}[]>, reject: (error: string, key: string) => Error) {
	const rules = groupRules(settings.groupConfig);
	const results = new Map<string, string>();
	let grouped = false;
	for (const address of addresses) {
		const key = normalize(address);
		const plan = authorize(rules, key, sender, settings.domainList);
		if (!plan) {
			results.set(key, address);
			continue;
		}
		if ('error' in plan) throw reject(plan.error, key);
		grouped = true;
		for (const row of await resolveMembers(plan, rules, lookup)) {
			results.set(normalize(row.email), row.email);
		}
	}
	return { grouped, addresses: [...results.values()] };
}

// Leave room for fixed predicates under the D1 bound parameter limit.
export async function chunked<T, R>(values: T[], query: (keys: T[]) => Promise<R[]> | R[]): Promise<R[]> {
	const rows: R[] = [];
	const keys = [...new Set(values)];
	for (let i = 0; i < keys.length; i += 80) {
		rows.push(...await query(keys.slice(i, i + 80)));
	}
	return rows;
}

export function recipientError(address: string, sender: string, admin: string | undefined, role: {availDomain: string | null, banEmail: string} | undefined, policy: {hasAvailDomainPerm: (domains: string, address: string) => boolean, isBanEmail: (ban: string, sender: string) => boolean}) {
	if (admin && normalize(address) === normalize(admin)) return null;
	if (!role || typeof role.availDomain !== 'string' || typeof role.banEmail !== 'string') return 'role';
	if (!policy.hasAvailDomainPerm(role.availDomain, address)) return 'domain';
	if (policy.isBanEmail(role.banEmail, sender)) return 'blocked';
	return null;
}
