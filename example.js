// node example.js [link]
const { writeFile } = require('node:fs/promises');
const dt = require('./index.js'); // require('downloadtiktok')

async function main() {
	const result = await dt.downloadTiktok(process.argv[2] ?? 'https://www.tiktok.com/@tiktok/video/7106594312292453675');
	console.log(result);

	const videos = dt.filterNoWatermark(dt.filterVideo(result.medias));
	const best = dt.getBestMediaWithinLimit(videos, 50 * 1024 * 1024);
	if (!best) return console.log('No video under 50 MB here. A photo post has only images and audio.');

	await writeFile('video.mp4', await dt.getBufferFromURL(best.url));
	console.log(`Saved video.mp4, ${best.quality}, ${best.formattedSize}`);
}

main();
