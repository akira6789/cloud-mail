import test from 'node:test';
import assert from 'node:assert/strict';
import { LOGO_KEY, MAX_LOGO_BYTES, validLogo, readLogo, writeLogo } from '../src/akira/branding/logo.ts';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR9kAAAAASUVORK5CYII=';
const data = (type, bytes) => 'data:image/' + type + ';base64,' + btoa(bytes);
function fakeKV() {
	const values = new Map([['setting:', 'unchanged']]);
	return {
		values,
		async get(key) { return values.get(key) ?? null; },
		async put(key, value) { values.set(key, value); },
		async delete(key) { values.delete(key); }
	};
}

test('accept bounded raster logos and validate signatures', () => {
	assert.equal(validLogo(png), true);
	assert.equal(validLogo(data('jpeg', '\xff\xd8\xff\xe0test\xff\xd9')), true);
	assert.equal(validLogo(data('webp', 'RIFF1234WEBPVP8 12345')), true);
	assert.equal(validLogo(png.replace('image/png', 'image/jpeg')), false);
	assert.equal(validLogo(data('png', 'not an image')), false);
	assert.equal(validLogo(data('png', '\x89PNG\r\n\x1a\n1234IHDR' + '0'.repeat(MAX_LOGO_BYTES))), false);
});

test('deny SVG, HTML, URLs and malformed logo payloads', () => {
	for (const value of [null, undefined, {}, 'https://example.com/logo.png', 'javascript:alert(1)',
		'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=',
		'data:image/png;base64,====', png + '!', png.replace('base64,', 'base64,\n')]) {
		assert.equal(validLogo(value), false, String(value));
	}
});

test('persist only the logo key; reset restores default without changing settings', async () => {
	const kv = fakeKV();
	assert.equal(await readLogo(kv), '');
	assert.equal(await writeLogo(kv, png), png);
	assert.equal(kv.values.get(LOGO_KEY), png);
	assert.equal(await readLogo(kv), png);
	await assert.rejects(writeLogo(kv, 'https://example.com/logo'), /Invalid logo/);
	assert.equal(await readLogo(kv), png);
	assert.equal(await writeLogo(kv, ''), '');
	assert.equal(await readLogo(kv), '');
	assert.equal(kv.values.has(LOGO_KEY), false);
	assert.equal(kv.values.get('setting:'), 'unchanged');
});

test('invalid old KV value falls back safely', async () => {
	const kv = fakeKV();
	kv.values.set(LOGO_KEY, 'broken');
	assert.equal(await readLogo(kv), '');
});
