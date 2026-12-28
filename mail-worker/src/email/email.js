import { errorDetails } from '../error/error-details';
import PostalMime from 'postal-mime';
import emailService from '../service/email-service';
import accountService from '../service/account-service';
import settingService from '../service/setting-service';
import { emailConst, isDel, settingConst } from '../const/entity-const';
import emailUtils from '../utils/email-utils';
import roleService from '../service/role-service';
import userService from '../service/user-service';
import telegramService from '../service/telegram-service';
import aiService from '../service/ai-service';
import webhookService from '../service/webhook-service';
import { notifyMailWs } from '../websocket/notify';
import { authorize, chunked, groupRules, recipientError, resolveMembers } from '../akira/group/group-service.js';
import { accountLookup } from '../akira/group/group-store.js';
import { deliverIncoming } from '../akira/group/group-delivery.js';
import attService from '../service/att-service';

export async function email(message, env, ctx) {

	try {

		const {
			receive,
			tgChatId,
			tgBotStatus,
			forwardStatus,
			forwardEmail,
			webhookStatus,
			webhookUrl,
			webhookRetry,
			webhookSecret,
			ruleEmail,
			ruleType,
			r2Domain,
			noRecipient,
			blackSubject,
			blackContent,
			blackFrom,
			aiCode,
			aiCodeFilter,
			groupConfig,
			domainList
		} = await settingService.query({ env });

		if (receive === settingConst.receive.CLOSE) {
			message.setReject('Service suspended');
			return;
		}

		const reader = message.raw.getReader();
		let content = '';

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			content += new TextDecoder().decode(value);
		}

		const email = await PostalMime.parse(content);

		const blockFlag = checkBlock(blackSubject, blackContent, blackFrom, email);

		if (blockFlag) {
			message.setReject('Message rejected');
			return;
		}

		const fromAddress = email.from?.address || '';
		const rules = groupRules(groupConfig);
		const plan = authorize(rules, message.to, fromAddress || message.from, domainList);
		if (plan?.error) {
			message.setReject(plan.error === 'onlyInternalGroupSend'
				? 'Only internal domain addresses can send to company groups.'
				: 'You do not have permission to send to this group.');
			return;
		}

		let account = await accountService.selectByEmailIncludeDel({ env: env }, message.to);

		if (!account) {
			const baseEmail = emailUtils.getBaseEmail(message.to);
			if (baseEmail && baseEmail !== message.to) {
				account = await accountService.selectByEmailIncludeDel({ env: env }, baseEmail);
			}
		}

		if (!account && !plan && noRecipient === settingConst.noRecipient.CLOSE) {
			message.setReject('Recipient not found');
			return;
		}

		let userRow = {};

		if (account) {
			userRow = await userService.selectByIdIncludeDel({ env: env }, account.userId);
		}

		if (account && userRow.email !== env.admin) {

			let { banEmail, availDomain } = await roleService.selectByUserId({ env: env }, account.userId);

			if (!roleService.hasAvailDomainPerm(availDomain, message.to)) {
				message.setReject('The recipient is not authorized to use this domain.');
				return;
			}

			if (roleService.isBanEmail(banEmail, fromAddress || message.from)) {
				message.setReject('The recipient is disabled from receiving emails.');
				return;
			}

		}

		if (!email.to) {
			email.to = [{ address: message.to, name: emailUtils.getName(message.to) }];
		}

		const toName = email.to.find(item => item.address === message.to)?.name || '';
		const code = await aiService.extractCode({ env }, email, { aiCode, aiCodeFilter });

		const params = {
			toEmail: message.to,
			toName: toName,
			sendEmail: fromAddress,
			name: email.from?.name || emailUtils.getName(fromAddress),
			senderEmail: message.from || '',
			subject: email.subject,
			code,
			content: email.html,
			text: email.text,
			cc: email.cc ? JSON.stringify(email.cc) : '[]',
			bcc: email.bcc ? JSON.stringify(email.bcc) : '[]',
			recipient: JSON.stringify(email.to),
			inReplyTo: email.inReplyTo,
			relation: email.references,
			messageId: email.messageId,
			userId: account ? account.userId : 0,
			accountId: account ? account.accountId : 0,
			isDel: isDel.NORMAL,
			status: account ? emailConst.status.RECEIVE : emailConst.status.NOONE
		};

		let emailRow = null;
		if (!plan) {
			emailRow = await emailService.receive({ env }, params, email.attachments, r2Domain);
			notifyMailWs(env, ctx, emailRow);
		} else {
			const c = { env };
			const targets = await resolveMembers(plan, rules, accountLookup(c));
			const roles = await chunked(targets.map(row => row.userId), ids => roleService.selectByUserIds(c, ids));
			const byUser = new Map(roles.map(role => [role.userId, role]));
			const members = targets.filter(row =>
				!recipientError(row.email, plan.from, env.admin, byUser.get(row.userId), roleService));
			if (!members.length) {
				message.setReject('No eligible group recipients.');
				return;
			}
			const result = await deliverIncoming({
				c, members, attachments: email.attachments, r2Domain,
				params: { ...params, status: emailConst.status.RECEIVE },
				mail: emailService, files: attService, name: emailUtils.getName,
				notify: row => notifyMailWs(env, ctx, row)
			});
			if (!result.rows.length) throw new Error('Group delivery failed');
		}

		if (ruleType === settingConst.ruleType.RULE) {
			if (!emailService.matchForwardRule({
				ruleEmail,
				userEmail: userRow?.email
			})) {
				return;
			}
		}

		if (tgBotStatus === settingConst.tgBotStatus.OPEN && tgChatId && emailRow) {
			await telegramService.sendEmailToBot({ env }, emailRow);
		}

		if (forwardStatus === settingConst.forwardStatus.OPEN && forwardEmail) {

			const emails = forwardEmail.split(',');

			await Promise.all(emails.map(async email => {

				try {
					await message.forward(email);
				} catch (e) {
					console.error({ operation: 'email.forward', ...errorDetails(e) });
				}

			}));

		}

		if (webhookStatus === settingConst.webhookStatus.OPEN && webhookUrl && emailRow) {
			await webhookService.sendEmail({ env }, emailRow, webhookUrl, webhookRetry, webhookSecret);
		}

	} catch (e) {
		console.error({ operation: 'email.receive', ...errorDetails(e) });
		throw e;
	}
}

function checkBlock(blackSubjectStr, blackContentStr, blackFromStr, email) {

	const blackFromList = blackFromStr ? blackFromStr.split(',') : [];
	const blackContentList = blackContentStr ? blackContentStr.split(',') : [];
	const blackSubjectList = blackSubjectStr ? blackSubjectStr.split(',') : [];

	for (const blackSubject of blackSubjectList) {
		if (email.subject?.includes(blackSubject)) {
			return true;
		}
	}

	for (const blackContent of blackContentList) {
		if (email.html?.includes(blackContent) || email.text?.includes(blackContent)) {
			return true;
		}
	}

	for (const blackFrom of blackFromList) {
		if (email.from.address === blackFrom || emailUtils.getDomain(email.from.address) === blackFrom) {
			return true;
		}
	}

	return false;

}
