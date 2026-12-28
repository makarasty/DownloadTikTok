// Offline checks on tikwm.com answers saved on 2026-12-28, with made-up names, ids, texts and links.
// Live checks: `npm run test:live`.
const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');

const dt = require('./index.js');
const fixtures = require('./fixtures.json');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/**
 * Answers tikwm.com requests from the list in order, and every file request like the CDN does.
 * @param {(object | Response | Error)[]} answers
 * @param {(url: string) => Response} [cdn]
 */
function stubFetch(answers, cdn = () => new Response('x', { status: 206, headers: { 'content-range': 'bytes 0-0/2000' } })) {
	/** @type {{ url: string, at: number, options: any }[]} */
	const calls = [];
	globalThis.fetch = async (input, options) => {
		const url = String(input);
		if (!url.startsWith('https://www.tikwm.com/')) return cdn(url);
		calls.push({ url, at: performance.now(), options });
		const answer = answers.shift();
		if (answer instanceof Error) throw answer;
		return answer instanceof Response ? answer : Response.json(answer);
	};
	return calls;
}

test('a video keeps the 3.0.0 shape', async () => {
	const calls = stubFetch([fixtures.video]);
	const link = 'https://www.tiktok.com/@tiktok/video/7106594312292453675';
	const result = await dt.downloadTiktok(link);

	assert.equal(calls[0].options.body.get('url'), link);
	assert.deepEqual(Object.keys(result).sort(), ['duration', 'error', 'medias', 'sid', 'source', 'thumbnail', 'title', 'url']);
	assert.equal(result.error, null);
	assert.equal(result.url, link);
	assert.equal(result.title, fixtures.video.data.title);
	assert.equal(result.duration, '00:24');
	assert.equal(result.source, 'tiktok');
	assert.deepEqual(result.medias.map((media) => media.quality), ['hd', 'sd', 'watermark', '128kbps']);
	assert.deepEqual(result.medias[0], {
		url: fixtures.video.data.hdplay,
		quality: 'hd',
		extension: 'mp4',
		size: 2000,
		formattedSize: '1.95 KB',
		videoAvailable: true,
		audioAvailable: true,
		chunked: false,
		cached: false,
	});
	assert.deepEqual(dt.filterVideo(result.medias).map((media) => media.quality), ['hd', 'sd', 'watermark']);
	assert.deepEqual(dt.filterAudio(result.medias).map((media) => media.extension), ['mp3']);
	assert.deepEqual(dt.filterNoWatermark(result.medias).map((media) => media.quality), ['hd', 'sd', '128kbps']);
});

test('sizes fall back to the reported ones when the CDN does not answer', async () => {
	stubFetch([fixtures.video], () => new Response(null, { status: 503 }));
	const { medias } = await dt.downloadTiktok('link');
	assert.deepEqual(medias.map((media) => media.size), [3360445, 3288875, 3308379, 0]);
	assert.equal(medias[0].formattedSize, '3.20 MB');
});

test('the same link twice is not offered as a watermarked version', async () => {
	const { data } = fixtures.video;
	stubFetch([{ ...fixtures.video, data: { ...data, wmplay: data.play } }]);
	const { medias } = await dt.downloadTiktok('link');
	assert.deepEqual(medias.map((media) => media.quality), ['hd', 'sd', '128kbps']);
});

test('a placeholder from the CDN is asked for again, then dropped', async () => {
	/** @param {string} url */
	const cdn = (url) => new Response('B', {
		status: 206,
		headers: { 'content-range': `bytes 0-0/${url === fixtures.video.data.play ? 20 : 2000}` },
	});
	const { data } = fixtures.video;
	const fixed = { ...fixtures.video, data: { ...data, play: 'https://other.example/play' } };

	let calls = stubFetch([fixtures.video, fixed], cdn);
	let result = await dt.downloadTiktok('link');
	assert.equal(calls.length, 2);
	assert.equal(result.medias[1].url, 'https://other.example/play');

	calls = stubFetch([fixtures.video, fixtures.video, fixtures.video], cdn);
	result = await dt.downloadTiktok('link');
	assert.equal(calls.length, 3);
	assert.deepEqual(result.medias.map((media) => media.quality), ['hd', 'watermark', '128kbps']);

	stubFetch([fixtures.video, new Response('<html>', { status: 503 })], cdn);
	result = await dt.downloadTiktok('link');
	assert.deepEqual(result.medias.map((media) => media.quality), ['hd', 'watermark', '128kbps']);
});

test('a photo post gives images and music, no video', async () => {
	stubFetch([fixtures.photo], (url) => new Response('x', {
		status: 206,
		headers: { 'content-range': 'bytes 0-0/2048', 'content-type': url.includes('/photo-') ? 'image/jpeg' : 'audio/mp4' },
	}));
	const { medias, duration } = await dt.downloadTiktok('link');
	assert.equal(duration, '00:00');
	assert.equal(medias.filter((media) => media.extension === 'jpg').length, fixtures.photo.data.images.length);
	assert.equal(medias[0].formattedSize, '2.00 KB');
	assert.deepEqual(dt.filterVideo(medias), []);
	assert.deepEqual(dt.filterAudio(medias).map((media) => media.extension), ['m4a']);
});

test('failures reject and keep their cause', async () => {
	const network = new TypeError('fetch failed');
	stubFetch([
		fixtures.missing,
		new Response('<html>', { status: 503 }),
		new Response('<html>'),
		network,
		{ code: 0, msg: 'success', data: { duration: 0 } },
	]);
	await assert.rejects(dt.downloadTiktok('link'), /^Error: An error occurred: tikwm\.com: Url parsing is failed/);
	await assert.rejects(dt.downloadTiktok('link'), /tikwm\.com: HTTP 503/);
	await assert.rejects(dt.downloadTiktok('link'), (/** @type {Error} */ error) => error.cause instanceof SyntaxError);
	await assert.rejects(dt.downloadTiktok('link'), (/** @type {Error} */ error) => error.cause === network && /tikwm\.com: fetch failed/.test(error.message));
	await assert.rejects(dt.downloadTiktok('link'), /no working media/);
});

test('requests are spaced and a rate limit answer is retried', async () => {
	const limit = { code: -1, msg: 'Free Api Limit: 1 request/second.' };
	const calls = stubFetch([limit, fixtures.video, fixtures.video]);
	await Promise.all([dt.downloadTiktok('a'), dt.downloadTiktok('b')]);
	assert.equal(calls.length, 3);
	for (let i = 1; i < calls.length; i++) assert.ok(calls[i].at - calls[i - 1].at > 1050);

	const refused = stubFetch([limit, limit, limit, limit]);
	await assert.rejects(dt.downloadTiktok('a'), /Free Api Limit/);
	assert.equal(refused.length, 3);
});

test('getBufferFromURL returns the file and rejects an error page', async () => {
	stubFetch([], (url) => new Response('body', { status: url.endsWith('/ok') ? 200 : 403 }));
	assert.deepEqual(await dt.getBufferFromURL('https://cdn.example/ok'), Buffer.from('body'));
	await assert.rejects(dt.getBufferFromURL('https://cdn.example/expired'), /HTTP 403 from cdn\.example/);
	globalThis.fetch = realFetch;
	await assert.rejects(dt.getBufferFromURL('not a url'), (/** @type {Error} */ error) => error.cause instanceof TypeError);
});

test('getBestMediaWithinLimit picks the biggest file that fits, an unknown size last', () => {
	const medias = /** @type {any[]} */ ([{ size: 0 }, { size: 10 }, { size: 30 }, { size: 20 }]);
	assert.equal(dt.getBestMediaWithinLimit(medias, 20)?.size, 20);
	assert.equal(dt.getBestMediaWithinLimit(medias, 5)?.size, 0);
	assert.equal(dt.getBestMediaWithinLimit(medias.slice(1), 5), null);
	assert.equal(dt.getBestMediaWithinLimit([], 5), null);
	assert.deepEqual(medias.map((media) => media.size), [0, 10, 30, 20]);
});
