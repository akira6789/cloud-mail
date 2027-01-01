import { z } from 'zod';
import { allowedSenders } from '../akira/send-as/service';
import userService from '../service/user-service';
import { userId } from '../hono/context';
import { zValidator } from '../hono/validator';
import { emailIdDto, emailListDto, emailLatestDto, emailIdsDto, emailSendDto, emailReadDto } from '../entity/dto/email';
import app from '../hono/hono';
import emailService from '../service/email-service';
import result from '../model/result';
import attService from '../service/att-service';

// 邮件接口。

// 获取邮件详情。
app.get('/email/message', zValidator('query', emailIdDto), async (c) => {
	const data = await emailService.message(c.req.valid('query').emailId, { userId: userId() });
	c.header('Cache-Control', 'private, max-age=3600');
	c.header('Vary', 'Authorization', { append: true });
	return c.json(result.ok(data));
});

// 查询列表。
app.get('/email/list', zValidator('query', emailListDto), async (c) => {
	const data = await emailService.list(c.req.valid('query'), userId());
	return c.json(result.ok(data));
});

// 拉取最新邮件。
app.get('/email/latest', zValidator('query', emailLatestDto), async (c) => {
	const list = await emailService.latest(c.req.valid('query'), userId());
	return c.json(result.ok(list));
});

// 恢复记录。
app.put('/email/restore', zValidator('json', emailIdsDto), async (c) => {
	await emailService.restore(c.req.valid('json'), userId());
	return c.json(result.ok());
});

// 彻底删除回收站邮件。
app.delete('/email/trashDelete', zValidator('query', emailIdsDto), async (c) => {
	await emailService.trashDelete(c.req.valid('query'), userId());
	return c.json(result.ok());
});

// 删除记录。
app.delete('/email/delete', zValidator('query', emailIdsDto), async (c) => {
	await emailService.delete(c.req.valid('query'), userId());
	return c.json(result.ok());
});

// 查询附件。
app.get('/email/attList', zValidator('query', emailIdDto), async (c) => {
	const attList = await attService.list(c.req.valid('query'), userId());
	return c.json(result.ok(attList));
});

// 发送邮件。
app.post('/email/send', zValidator('json', emailSendDto), async (c) => {
	const email = await emailService.send(c.req.valid('json'), userId());
	return c.json(result.ok(email));
});

// 设置已读状态。
app.put('/email/read', zValidator('json', emailReadDto), async (c) => {
	await emailService.read(c.req.valid('json'), userId());
	return c.json(result.ok());
})


app.get('/email/senders', zValidator('query', z.object({q:z.string().optional(),id:z.coerce.number().int().positive().optional(),manage:z.enum(['0','1']).optional()})), async c => {
 const actor = await userService.selectById(userId());
 const {q,id,manage} = c.req.valid('query');
 c.header('Cache-Control', 'private, no-store');
 const rows = await allowedSenders(actor, {query:q,id,manage:manage==='1',signature:id!==undefined&&manage!=='1'});
 return c.json(result.ok(rows.map(({userId: ownerId,...row})=>({...row,delegated:ownerId!==userId()}))));
});
app.put('/email/unread', zValidator('json', emailReadDto.omit({unread:true})), async c => {
 await emailService.read({...c.req.valid('json'),unread:0},userId());
 return c.json(result.ok());
});
