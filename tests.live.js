// Asks the real service and downloads real files, so it needs the internet and fails when a post below is deleted.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const dt = require('./index.js');

/** @param {Buffer} buffer */
const isMp4 = (buffer) => buffer.subarray(4, 8).toString() === 'ftyp';

for (const link of [
	'https://www.tiktok.com/@tiktok/video/7106594312292453675',
	'https://vt.tiktok.com/ZSkGPK9Kj',
]) {
	test(`video ${link}`, async () => {
		const { medias } = await dt.downloadTiktok(link);
		const videos = dt.filterVideo(medias);
		assert.ok(videos.length >= 2);
		for (const video of videos) {
			const buffer = await dt.getBufferFromURL(video.url);
			assert.ok(isMp4(buffer), `${video.quality} is not an mp4`);
			assert.equal(buffer.length, video.size);
		}
		const [audio] = dt.filterAudio(medias);
		assert.equal((await dt.getBufferFromURL(audio.url)).length, audio.size);
	});
}

for (const link of [
	'https://www.tiktok.com/@burberry/photo/7475761007382629634',
	'https://vt.tiktok.com/ZSprKn3h8',
]) {
	test(`photo post ${link}`, async () => {
		const { medias } = await dt.downloadTiktok(link);
		assert.deepEqual(dt.filterVideo(medias), []);
		const images = medias.filter((media) => media.extension === 'jpg');
		assert.ok(images.length > 1);
		const buffer = await dt.getBufferFromURL(images[0].url);
		assert.equal(buffer.readUInt16BE(0), 0xffd8);
		assert.equal(buffer.length, images[0].size);
	});
}

test('a post that does not exist', async () => {
	await assert.rejects(dt.downloadTiktok('https://www.tiktok.com/@user/video/7300000000000000000'), /tikwm\.com: /);
});
