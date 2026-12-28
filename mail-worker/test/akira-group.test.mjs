import test from 'node:test';
import assert from 'node:assert/strict';
import { authorize, chunked, expand, groupRules, recipientError } from '../src/akira/group/group-service.js';
import { deliverIncoming } from '../src/akira/group/group-delivery.js';

const settings = {
	domainList: ['@example.org', '@other.org'],
	groupConfig: JSON.stringify({
		'all@example.org': '*',
		'staff@example.org': ['A@example.org', 'b@example.org', 'external@other.org'],
		'private@example.org': { members: '*', senders: ['Boss@example.org'] }
	})
};
const rules = groupRules(settings.groupConfig);
const sender = 'boss@example.org';
const lookup = async () => ['boss@example.org','A@example.org','b@example.org','c@example.org',
	'staff@example.org','external@other.org','all@example.org'].map(email => ({email}));
const reject = key => new Error(key);
test('wildcard excludes sender, other groups and unrelated domains', async () => {
	const result = await expand(['ALL@example.org'], settings, sender, lookup, reject);
	assert.deepEqual(result.addresses, ['A@example.org','b@example.org','c@example.org']);
});
test('fixed members, direct addresses and overlapping groups are deduplicated', async () => {
	const result = await expand(['a@example.org','staff@example.org'], settings, sender, lookup, reject);
	assert.deepEqual(result.addresses, ['A@example.org','b@example.org']);
	assert.equal((await expand(['all@example.org','staff@example.org'], settings, sender, lookup, reject)).addresses.length, 3);
});
test('restricted sender and internal domain checks run before lookup', async () => {
	for (const [from, error] of [['boss@notexample.org', 'onlyInternalGroupSend'], ['a@example.org','noGroupSendPerm']]) {
		await assert.rejects(expand(['private@example.org'],settings,from,assert.fail,reject), new RegExp(error));
	}
	assert.ok(!authorize(rules,'private@example.org',sender,settings.domainList).error);
	assert.equal(authorize(rules,'other@example.org',sender,[]),null);
});
test('empty groups never expand into a wildcard', async () => {
	const result = await expand(['empty@example.org'], {groupConfig:{'empty@example.org':[]}}, sender, assert.fail, reject);
	assert.deepEqual(result, {grouped:true,addresses:[]});
});
test('D1 partitions 201 distinct values and skips empty queries', async () => {
	const sizes = [];
	const ids = Array.from({length:201},(_,i) => i);
	assert.deepEqual(await chunked([...ids,1], part => { sizes.push(part.length); return part; }), ids);
	assert.deepEqual(sizes,[80,80,41]);
	assert.deepEqual(await chunked([],assert.fail),[]);
});
test('role checks deny unknown, blocked or unauthorized users', () => {
	const policy = {hasAvailDomainPerm: v => v !== 'deny', isBanEmail: v => v === '*'};
	const check = role => recipientError('a@example.org',sender,sender,role,policy);
	assert.equal(check(undefined),'role');
	assert.equal(check({availDomain:'deny',banEmail:''}),'domain');
	assert.equal(check({availDomain:'',banEmail:'*'}),'blocked');
	assert.equal(check({availDomain:'',banEmail:''}),null);
	assert.equal(recipientError(sender,sender,sender,null,policy),null);
});
function fixture() {
	const calls = {prepared:0,uploaded:0,notified:[],writes:[]};
	const options = {
		c:{}, members:Array.from({length:100},(_,i)=>({email:i+'@example.org',userId:i,accountId:i+100})),
		params:{content:'cid:image',bcc:'secret'}, attachments:[{contentId:'image'}], name: address=>address.split('@')[0],
		files:{
			prepareAttachments(items){calls.prepared++;items[0].key='shared';},
			uploadAttachments(c,items,id,opts){calls.uploaded++;assert.ok(opts.required);}
		},
		mail:{
			imgReplace(content,items){return items[0].key;},
			insertEmailWithAttachments(c,row,items){
				if (row.userId === 3) throw new Error('private@example.org');
				calls.writes.push([row,items[0].key]);
				return row;
			}
		},
		notify:row=>calls.notified.push(row.userId)
	};
	return {calls,options};
}
test('100 recipients share one upload, persist independently and log only counts', async t => {
	const {calls,options}=fixture();
	const logs=[];
	t.mock.method(console,'error',entry=>logs.push(entry));
	const result=await deliverIncoming(options);
	assert.equal(result.failed,1);
	assert.equal(calls.prepared,1);
	assert.equal(calls.uploaded,1);
	assert.equal(calls.notified.length,99);
	assert.equal(calls.notified.at(-1),99);
	assert.ok(!calls.notified.includes(3));
	assert.ok(calls.writes.every(([row,key])=>row.content===key && row.bcc==='[]' && row.accountId===row.userId+100));
	assert.deepEqual(logs,[{operation:'group.persist',failed:1,saved:99}]);
});
test('upload failure stops delivery before creating broken references',async()=>{
	const {calls,options}=fixture();
	options.files.uploadAttachments=async()=>{throw new Error('unavailable');};
	await assert.rejects(deliverIncoming(options),/unavailable/);
	assert.equal(calls.writes.length,0);
});
