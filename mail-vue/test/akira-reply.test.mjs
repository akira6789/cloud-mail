import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
const source = stripTypeScriptTypes(await readFile(new URL('../src/utils/mail-recipients.ts',import.meta.url),'utf8'))
 .replace("'@entity-const'",JSON.stringify(new URL('../../mail-worker/src/const/entity-const.ts',import.meta.url).href))
const {replyAddresses, recipientNames} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))

test('received mail replies to sender', () => {
  assert.deepEqual(replyAddresses({type: 0, sendEmail: 'sender@example.org', toEmail: 'me@example.org'}), ['sender@example.org'])
})
test('sent reply uses original To, never substitutes Send As, Cc or Bcc', () => {
  const sent = {
    type: 1, sendEmail: 'sales@example.org',
    recipient: JSON.stringify([{address: 'team@example.org'}, {address: 'client@example.org'}, {address: 'team@example.org'}]),
    cc: 'cc@example.org', bcc: 'private@example.org'
  }
  assert.deepEqual(replyAddresses(sent), ['team@example.org', 'client@example.org'])
})
test('legacy sent mail falls back to comma-separated To', () => {
  assert.deepEqual(replyAddresses({type: 1, recipient: 'invalid', toEmail: 'a@example.org, b@example.org'}), ['a@example.org','b@example.org'])
  assert.deepEqual(replyAddresses({type: 1, recipient: '[]', sendEmail: 'me@example.org'}), [])
})
test('recipient labels prefer saved names with address prefix fallback', () => {
  assert.equal(recipientNames({recipient: [{name:'Sam', address:'s@example.org'}, {address:'client@example.org'}]}), 'Sam, client')
})
