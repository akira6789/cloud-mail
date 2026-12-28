import { allowedSenders } from '../akira/send-as/service.js';
import userService from '../service/user-service';
import app from '../hono/hono';
import emailService from '../service/email-service';
import result from '../model/result';
import userContext from '../security/user-context';
import attService from '../service/att-service';

app.get('/email/message', async (c) => {
	const data = await emailService.message(c, c.req.query('emailId'), { userId: userContext.getUserId(c) });
	c.header('Cache-Control', 'private, max-age=3600');
	c.header('Vary', 'Authorization', { append: true });
	return c.json(result.ok(data));
});

app.get('/email/list', async (c) => {
	const data = await emailService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.get('/email/latest', async (c) => {
	const list = await emailService.latest(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

app.put('/email/restore', async (c) => {
	await emailService.restore(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.delete('/email/trashDelete', async (c) => {
	await emailService.trashDelete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.delete('/email/delete', async (c) => {
	await emailService.delete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.get('/email/attList', async (c) => {
	const attList = await attService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(attList));
});

app.post('/email/send', async (c) => {
	const email = await emailService.send(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(email));
});

app.put('/email/read', async (c) => {
	await emailService.read(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/unread', async (c) => {
	await emailService.read(c, { ...await c.req.json(), unread: 0 }, userContext.getUserId(c));
	return c.json(result.ok());
})

app.get('/email/senders', async c => {
	const actor = await userService.selectById(c, userContext.getUserId(c));
	const { q, id, manage } = c.req.query();
	c.header('Cache-Control', 'private, no-store');
	const rows = await allowedSenders(c, actor, {
		query: q, manage: manage === '1', id: id === undefined ? undefined : Number(id),
		signature: id !== undefined && manage !== '1'
	});
	return c.json(result.ok(rows.map(({userId, ...row}) => ({ ...row, delegated: userId !== actor.userId }))));
});
