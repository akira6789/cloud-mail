// Persist independently. A notification failure never turns a saved row into a retry.
export async function deliver(items, persist, notify) {
	const rows = [];
	let failed = 0;
	for (const item of items) {
		let row;
		try {
			row = await persist(item);
		} catch {
			failed++;
			continue;
		}
		rows.push(row);
		try {
			notify(row);
		} catch {
			console.error({ operation: 'group.notify' });
		}
	}
	if (failed) console.error({ operation: 'group.persist', failed, saved: rows.length });
	return { rows, failed };
}

export async function deliverIncoming({ c, members, params, attachments, r2Domain, mail, files, notify, name }) {
	if (!members.length) return { rows: [], failed: 0 };
	if (attachments.length) {
		await files.prepareAttachments(attachments);
		await files.uploadAttachments(c, attachments, undefined, { required: true });
	}
	const content = mail.imgReplace(params.content, attachments.filter(item => item.contentId), r2Domain);
	return deliver(members, member => mail.insertEmailWithAttachments(c, {
		...params, content, toEmail: member.email, toName: name(member.email),
		userId: member.userId, accountId: member.accountId, bcc: '[]'
	}, attachments), notify);
}
