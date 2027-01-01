import type {Email,EmailInto} from '../../entity/email';
import type {AttachmentDto} from '../../entity/dto/att';
import type emailService from '../../service/email-service';
import type attService from '../../service/att-service';
// Persist independently. A notification failure never turns a saved row into a retry.
export async function deliver<T, R>(items: T[], persist: (item: T) => Promise<R>, notify: (row: R) => void) {
	const rows: R[] = [];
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

export async function deliverIncoming({ members, params, attachments, r2Domain, mail, files, notify, name }: {members: {email: string,userId: number,accountId: number}[], params: EmailInto, attachments: AttachmentDto[], r2Domain: string, mail: typeof emailService, files: typeof attService, notify: (row: Email) => void, name: (email:string)=>string}) {
	if (!members.length) return { rows: [], failed: 0 };
	if (attachments.length) {
		await files.prepareAttachments(attachments);
		await files.uploadAttachments(attachments, undefined, { required: true });
	}
	const content = mail.imgReplace(params.content ?? "", attachments.filter(item => item.contentId), r2Domain);
	return deliver(members, member => mail.insertEmailWithAttachments( {
		...params, content, toEmail: member.email, toName: name(member.email),
		userId: member.userId, accountId: member.accountId, bcc: '[]'
	}, attachments), notify);
}
