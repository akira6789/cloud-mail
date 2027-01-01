import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../hono/context';
import type { SQL } from 'drizzle-orm';
import account from '../../entity/account';
import { isDel } from '../../const/entity-const';
import { chunked } from './group-service.js';

export function accountLookup() {
	return (suffix: string, targets: string[] | null) => {
		const select = (predicate: SQL) => db().select({
			accountId: account.accountId, userId: account.userId, email: account.email
		}).from(account).where(and(eq(account.isDel, isDel.NORMAL), predicate)).all();
		if (targets) return chunked(targets, keys => select(inArray(sql`${account.email} COLLATE NOCASE`, keys)));
		return select(sql`lower(substr(${account.email}, instr(${account.email}, '@'))) = ${suffix}`);
	};
}
