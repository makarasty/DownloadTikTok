# downloadtiktok

Download TikTok videos without watermark, photo posts and audio from Node.js. One small file, no dependencies, types included.

```sh
npm i downloadtiktok
```

Needs Node.js 18 or newer. Works with `require` and `import`. TypeScript projects also need `@types/node`.

## Usage

```js
const { writeFile } = require('node:fs/promises')
const dt = require('downloadtiktok') // or: import dt from 'downloadtiktok'

async function main() {
	const result = await dt.downloadTiktok('https://www.tiktok.com/@tiktok/video/7106594312292453675')

	const videos = dt.filterNoWatermark(dt.filterVideo(result.medias))
	const best = dt.getBestMediaWithinLimit(videos, 50 * 1024 * 1024) // 50 MB
	if (!best) return console.log('Nothing fits')

	await writeFile('video.mp4', await dt.getBufferFromURL(best.url))
}

main().catch(console.error)
```

Full links and short `vm.tiktok.com` / `vt.tiktok.com` links both work.

### Photo posts

A photo post has images and usually music, but no video:

```js
const images = result.medias.filter((media) => media.extension === 'jpg')
```

### Errors

`downloadTiktok` and `getBufferFromURL` reject when something goes wrong. The original error is in `error.cause`.

```js
try {
	const result = await dt.downloadTiktok(link)
} catch (error) {
	console.log(error.message) // An error occurred: tikwm.com: Url parsing is failed! Please check url.
}
```

That message is what you get for a deleted or private post and for a wrong link: the service does not tell them apart.

## API

| Function | Returns |
|---|---|
| `downloadTiktok(url)` | `Promise<TiktokVideo>`: the post and its files |
| `getBufferFromURL(url)` | `Promise<Buffer>`: the file |
| `getBestMediaWithinLimit(medias, bytes)` | the biggest `Media` that fits, or `null`; a file of unknown size counts as fitting and comes last |
| `filterNoWatermark(medias)` | everything except the watermarked video, so audio and images stay |
| `filterVideo(medias)` | videos only |
| `filterAudio(medias)` | audio only |

### TiktokVideo

| Field | Value |
|---|---|
| `url` | the link you passed in |
| `title` | the caption |
| `thumbnail` | link to the cover image |
| `duration` | `"00:15"`, or `"00:00"` for a photo post |
| `source` | `"tiktok"` |
| `medias` | array of `Media`: hd, sd and watermark videos or the images, then audio |
| `error`, `sid` | always `null`, kept for older code |

### Media

| Field | Value |
|---|---|
| `url` | direct link to the file; it expires, so download it soon |
| `quality` | `"hd"`, `"sd"`, `"watermark"`, or `"128kbps"` for audio (a label, not a measured bitrate) |
| `extension` | `"mp4"`, `"jpg"`, `"mp3"` or `"m4a"` |
| `size` | bytes, `0` when unknown |
| `formattedSize` | `"8.62 MB"` |
| `videoAvailable`, `audioAvailable` | what the file contains; both `false` for an image |
| `chunked`, `cached` | always `false`, kept for older code |

## Good to know

- `hd` is often H.265 (HEVC), which some players and chat apps do not show. In my checks `sd` was always H.264, so take it when the video has to play everywhere: `videos.find((media) => media.quality === 'sd')`.
- Not every post has every quality. TikTok's servers sometimes give a 20-byte dummy instead of the file; I ask again up to three times in total and then leave that file out of `medias`.
- The links come from the free API of [tikwm.com](https://www.tikwm.com/), so that service sees every link you pass. It allows one request a second: parallel calls in one process wait for each other.
- If tikwm.com goes down or changes, this library stops working until I update it. [Open an issue](https://github.com/makarasty/DownloadTikTok/issues) if you see that.

## Disclaimer

This is an unofficial project. It is not affiliated with or endorsed by TikTok or tikwm.com, and it hosts no videos itself.

You are responsible for how you use it: download only what you have the right to, and follow copyright law and TikTok's terms where you are. The software comes "as is", without warranty, and the author is not liable for its use, as the [license](LICENSE) says.

## Upgrading from 3.0.0

`npm i downloadtiktok@latest`. The six functions, their arguments and the result fields are the same, and Node.js 18 is still the minimum.

One thing to check: failures now reject. `downloadTiktok` used to return an object without `medias`, and `getBufferFromURL` used to return the error page as a buffer. If your code looked at `result.error`, put the calls in `try/catch`.

The full list is in the [changelog](https://github.com/makarasty/DownloadTikTok/blob/main/CHANGELOG.md).

## License

[MIT](LICENSE)
