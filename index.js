const { setTimeout: delay } = require('node:timers/promises');

/** @typedef {import('./index').Media} Media */

const apiUrl = 'https://www.tikwm.com/api/';

// tikwm.com refuses a second free request within a second. Measured 2026-12-28 on five calls in a row:
// a 1000 ms step lost one of them, 1100 ms lost none.
const requestStep = 1100;
let lastRequestAt = -requestStep;
let queue = Promise.resolve();

function waitForTurn() {
	queue = queue.then(async () => {
		const wait = lastRequestAt + requestStep - performance.now();
		if (wait > 0) await delay(wait);
		lastRequestAt = performance.now();
	});
	return queue;
}

/** @param {string} url */
async function askTikwm(url) {
	for (let attempt = 1; ; attempt++) {
		await waitForTurn();
		const response = await fetch(apiUrl, {
			method: 'POST',
			body: new URLSearchParams({ url, hd: '1' }),
			signal: AbortSignal.timeout(30_000),
		});
		if (!response.ok) throw new Error(`HTTP ${response.status}`);

		const answer = await response.json();
		if (answer.code === 0) return answer.data;

		// Another process behind the same IP address can still take our second.
		if (attempt < 3 && /limit/i.test(answer.msg)) continue;
		throw new Error(answer.msg);
	}
}

/**
 * The size and type as the CDN reports them: tikwm.com gives no size for audio and images, and its video sizes
 * can be a few percent off. A one-byte GET, because the CDN answers HEAD with 503 for many videos.
 * @param {string} url
 */
async function probe(url) {
	try {
		const response = await fetch(url, { headers: { range: 'bytes=0-0' }, signal: AbortSignal.timeout(10_000) });
		await response.body?.cancel();
		if (!response.ok) return {};
		const size = response.headers.get('content-range')?.split('/')[1] ?? response.headers.get('content-length');
		return { size: Number(size) || 0, type: response.headers.get('content-type') };
	} catch {
		return {};
	}
}

/** @param {number} bytes */
function formatSize(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(2)} KB`;
	return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
}

/**
 * @param {'video' | 'audio' | 'image'} kind
 * @param {string} url
 * @param {string} quality
 * @param {number} [reportedSize]
 * @returns {Promise<Media>}
 */
async function createMedia(kind, url, quality, reportedSize = 0) {
	const { size = 0, type } = await probe(url);
	const bytes = size || reportedSize;
	return {
		url,
		quality,
		extension: kind === 'video' ? 'mp4' : kind === 'image' ? 'jpg' : type === 'audio/mp4' ? 'm4a' : 'mp3',
		size: bytes,
		formattedSize: formatSize(bytes),
		videoAvailable: kind === 'video',
		audioAvailable: kind !== 'image',
		chunked: false,
		cached: false,
	};
}

/** @param {any} data */
function collectMedias(data) {
	const medias = [];
	if (data.images?.length) {
		// In a photo post the "play" links hold the music, not a video.
		for (const image of data.images) medias.push(createMedia('image', image, 'hd'));
	} else {
		if (data.hdplay) medias.push(createMedia('video', data.hdplay, 'hd', data.hd_size));
		if (data.play) medias.push(createMedia('video', data.play, 'sd', data.size));
		// The same link in both fields means there is no watermarked version.
		if (data.wmplay && data.wmplay !== data.play) {
			medias.push(createMedia('video', data.wmplay, 'watermark', data.wm_size));
		}
	}
	if (data.music) medias.push(createMedia('audio', data.music, '128kbps'));
	return Promise.all(medias);
}

/**
 * Some CDN servers answer 200 with a 20-byte filler instead of the file; a new request usually leads to another server.
 * Seen 2026-12-28 on 3 of 14 answers for tiktok.com/@scout2015/video/6718335390845095173.
 * @param {Media} media
 */
function isPlaceholder(media) {
	return media.size > 0 && media.size < 1024;
}

/**
 * The answer with the most working files out of up to three.
 * @param {string} url
 */
async function findWorkingMedias(url) {
	let best;
	for (let attempt = 1; attempt <= 3; attempt++) {
		let data;
		try {
			data = await askTikwm(url);
		} catch (error) {
			// A failed repeat must not lose the files already found.
			if (best) return best;
			throw error;
		}
		const all = await collectMedias(data);
		const medias = all.filter((media) => !isPlaceholder(media));
		if (!best || medias.length > best.medias.length) best = { data, medias };
		if (medias.length === all.length) break;
	}
	return /** @type {NonNullable<typeof best>} */ (best);
}

/** @type {typeof import('./index').downloadTiktok} */
async function downloadTiktok(url) {
	try {
		const { data, medias } = await findWorkingMedias(url);
		if (!medias.length) throw new Error('no working media for this link');

		const minutes = String(Math.floor(data.duration / 60)).padStart(2, '0');
		const seconds = String(data.duration % 60).padStart(2, '0');
		return {
			error: null,
			url,
			title: data.title,
			thumbnail: data.cover,
			duration: `${minutes}:${seconds}`,
			source: 'tiktok',
			medias,
			sid: null,
		};
	} catch (error) {
		throw wrapError(error, 'tikwm.com: ');
	}
}

/** @type {typeof import('./index').getBufferFromURL} */
async function getBufferFromURL(url) {
	try {
		const response = await fetch(url);
		if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
		return Buffer.from(await response.arrayBuffer());
	} catch (error) {
		throw wrapError(error);
	}
}

/**
 * @param {unknown} error
 * @param {string} [source]
 */
function wrapError(error, source = '') {
	return new Error(`An error occurred: ${source}${error instanceof Error ? error.message : error}`, { cause: error });
}

/** @type {typeof import('./index').getBestMediaWithinLimit} */
function getBestMediaWithinLimit(medias, limitedSizeBytes) {
	return medias.filter((media) => media.size <= limitedSizeBytes)
		.sort((a, b) => b.size - a.size)[0] || null;
}

/** @type {typeof import('./index').filterNoWatermark} */
function filterNoWatermark(medias) {
	return medias.filter((media) => media.quality !== 'watermark');
}

/** @type {typeof import('./index').filterVideo} */
function filterVideo(medias) {
	return medias.filter((media) => media.videoAvailable && media.audioAvailable);
}

/** @type {typeof import('./index').filterAudio} */
function filterAudio(medias) {
	return medias.filter((media) => !media.videoAvailable && media.audioAvailable);
}

module.exports = { downloadTiktok, getBufferFromURL, getBestMediaWithinLimit, filterNoWatermark, filterVideo, filterAudio };
