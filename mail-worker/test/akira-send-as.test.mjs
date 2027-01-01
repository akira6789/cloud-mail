import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { akiraDbInit } from '../src/init/akira-init.ts';
import { emptyPolicy, validatePolicy, policyKeys, mayAct, senderQuery, deliveryIdentity } from '../src/akira/send-as/policy.ts';
import { authorize, groupRules } from '../src/akira/group/group-service.ts';

const admin = 'admin@example.org';
const actor = { userId: 2, email: 'agent@example.org' };
const directory = new DatabaseSync(':memory:');
directory.exec(`
	CREATE TABLE user(user_id INTEGER PRIMARY KEY, email TEXT, is_del INTEGER DEFAULT 0, status INTEGER DEFAULT 0);
	CREATE TABLE account(account_id INTEGER PRIMARY KEY, user_id INTEGER, email TEXT, name TEXT, signature TEXT, is_del INTEGER DEFAULT 0);
	INSERT INTO user(user_id,email) VALUES(1,'admin@example.org'),(2,'agent@example.org'),(3,'sales@example.org'),(4,'disabled@example.org');
	INSERT INTO account(account_id,user_id,email,signature) VALUES
		(10,1,'admin@example.org','admin'),(20,2,'agent@example.org','own'),(30,3,'sales@example.org','sales'),
		(31,3,'support@other.net','support'),(32,3,'old@example.org','old'),(40,4,'disabled@example.org','disabled');
	UPDATE account SET is_del=1 WHERE account_id=32;
	UPDATE user SET status=1 WHERE user_id=4;
`);
function find(policy, options, who=actor) {
	const { sql, bind } = senderQuery(who, policy, admin, options);
	return directory.prepare(sql).all(...bind);
}
const ids = rows => rows.map(a => a.accountId);
test('existing roles have no delegated identities or All Mail rights', () => {
	assert.deepEqual(ids(find(emptyPolicy())),[20]);
	assert.deepEqual(policyKeys(emptyPolicy()),[]);
	assert.deepEqual(find(emptyPolicy(),{id:30,signature:true}),[]);
});
test('account scope is enforced on both search and exact ID, including revocation', () => {
	const policy=validatePolicy({scope:'accounts',accounts:[30,30]},[]);
	assert.deepEqual(ids(find(policy)),[30,20]);
	assert.deepEqual(ids(find(policy,{query:'SALE'})),[30]);
	assert.equal(find(policy,{query:'SALE'})[0].signature,undefined);
	assert.equal(find(policy,{id:30,signature:true})[0].signature,'sales');
	assert.deepEqual(find(policy,{id:31}),[]);
	assert.deepEqual(find({...policy,accounts:[]},{id:30}),[]);
});
test('domain, all and admin scopes exclude deleted accounts and locked owners', () => {
	const domain=validatePolicy({scope:'domain',domains:['other.net']},['@other.net']);
	assert.deepEqual(ids(find(domain)),[31,20]);
	assert.deepEqual(ids(find({scope:'all'})),[31,30,20]);
	assert.deepEqual(ids(find(emptyPolicy(),{}, {email:admin,userId:1})),[31,30,20,10]);
});
test('invalid or empty scopes cannot become unrestricted grants', () => {
	for (const input of [{scope:'other'},{scope:'domain',domains:['bad.org']},{scope:'accounts',accounts:[]},{scope:'accounts',accounts:['30']}]) {
		assert.equal(validatePolicy(input,['@example.org']),null);
	}
});
test('All Mail actions require independent permissions plus read and send', () => {
	const permissions=['all-email:query','email:send'];
	const p={scope:'all',reply:true,forward:false};
	assert.equal(mayAct(p,permissions,'reply',false),true);
	assert.equal(mayAct(p,permissions,'forward',false),false);
	assert.equal(mayAct(p,['email:send'],'reply',false),false);
	assert.equal(mayAct(p,['all-email:query'],'reply',false),false);
	assert.equal(mayAct({...p,reply:false,forward:true},permissions,'forward',false),true);
	assert.equal(mayAct(emptyPolicy(),[],'forward',true),true);
});
test('group permission follows represented address, quota follows actor', () => {
	const sender=find({scope:'all'},{id:30})[0];
	const identity=deliveryIdentity(actor.userId,sender);
	assert.deepEqual(identity,{userId:3,actorId:2,accountId:30,sendEmail:'sales@example.org'});
	const rules=groupRules({'team@example.org':{senders:['sales@example.org'],members:'*'}});
	assert.ok(!authorize(rules,'team@example.org',identity.sendEmail,[]).error);
	assert.equal(authorize(rules,'team@example.org',actor.email,[]).error,'noGroupSendPerm');
});
test('migration is repeatable, role deletion clears grants',async()=>{
	const db=new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys=ON; CREATE TABLE role(role_id INTEGER PRIMARY KEY); INSERT INTO role VALUES (7)');
	const c={env:{db}};
	await akiraDbInit.akira_003DB(c);
	db.prepare('INSERT INTO akira_send_as_permission VALUES(?,?)').run(7,JSON.stringify({scope:'all'}));
	await akiraDbInit.akira_003DB(c);
	assert.equal(db.prepare('SELECT role_id FROM akira_send_as_permission').get().role_id,7);
	db.exec('DELETE FROM role WHERE role_id=7');
	assert.equal(db.prepare('SELECT count(*) n FROM akira_send_as_permission').get().n,0);
});
