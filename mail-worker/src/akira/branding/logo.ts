import BizError from '../../error/biz-error.ts';

export const LOGO_KEY = 'akira:branding:logo:v1';
export const MAX_LOGO_BYTES = 256 * 1024;

export function validLogo(value: unknown): value is string {
	if (typeof value !== 'string' || value.length > 40 + 4 * Math.ceil(MAX_LOGO_BYTES / 3)) return false;
	if (value === '') return true;
	const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
	if (!match) return false;
	let bytes;
	try {
		bytes = atob(match[2]);
		if (btoa(bytes) !== match[2] || bytes.length > MAX_LOGO_BYTES) return false;
	} catch {
		return false;
	}
	// Check the actual file signature; never accept SVG, HTML, or remote URLs.
	switch (match[1]) {
		case 'png': return bytes.length >= 33 && bytes.startsWith('\x89PNG\r\n\x1a\n') && bytes.slice(12, 16) === 'IHDR';
		case 'jpeg': return bytes.length >= 4 && bytes.startsWith('\xff\xd8\xff') && bytes.endsWith('\xff\xd9');
		case 'webp': return bytes.length >= 20 && bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP';
		default: return false;
	}
}

export async function readLogo(kv: KVNamespace) {
	const logo = await kv.get(LOGO_KEY);
	return validLogo(logo) ? logo : '';
}

export async function writeLogo(kv: KVNamespace, logo: unknown) {
	if (!validLogo(logo)) {
		throw new BizError('Invalid logo. Choose a PNG, JPEG or WebP image up to 256 KB.');
	}
	if (logo) {
		await kv.put(LOGO_KEY, logo);
	} else {
		await kv.delete(LOGO_KEY);
	}
	return logo;
}
