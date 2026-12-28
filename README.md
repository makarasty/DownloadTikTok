<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/makarasty/DownloadTikTok/main/docs/readme/hero.dark.svg">
  <img alt="downloadtiktok: one TikTok link gives you the video, the photos and the sound" src="https://raw.githubusercontent.com/makarasty/DownloadTikTok/main/docs/readme/hero.light.svg" width="838">
</picture>

[![npm](https://img.shields.io/npm/v/downloadtiktok)](https://www.npmjs.com/package/downloadtiktok) [![downloads](https://img.shields.io/npm/dy/downloadtiktok)](https://www.npmjs.com/package/downloadtiktok) [![license](https://img.shields.io/npm/l/downloadtiktok)](LICENSE)

Give it a TikTok link, get the files: the video **without watermark**, the photos of a slideshow, or just the sound.

- No dependencies, one small file
- Works with `require`, `import` and TypeScript
- Full and short links (`vm.tiktok.com`, `vt.tiktok.com`)

## Install

```sh
npm i downloadtiktok
```

You need Node.js 18 or newer.

## Quick start

Save this as `index.js` and run `node index.js`:

```js
const fs = require('node:fs/promises')
const dt = require('downloadtiktok')

async function main() {
	// Ask for the post
	const result = await dt.downloadTiktok('https://www.tiktok.com/@tiktok/video/7106594312292453675')
	console.log(result.title, result.duration)

	// Take the first video, it has the best quality
	const [video] = dt.filterVideo(result.medias)

	// Download it and save it
	const buffer = await dt.getBufferFromURL(video.url)
	await fs.writeFile('video.mp4', buffer)
}

main()
```

With `import` only the first lines change:

```js
import fs from 'node:fs/promises'
import dt from 'downloadtiktok'
```

## What you get

`result.medias` is a list of files. For the video above it looks like this:

| quality | extension | formattedSize | |
|---|---|---|---|
| `hd` | `mp4` | 3.20 MB | best picture, no watermark |
| `sd` | `mp4` | 3.14 MB | plays almost everywhere, no watermark |
| `watermark` | `mp4` | 3.16 MB | with the TikTok logo |
| `128kbps` | `mp3` | 382.08 KB | the sound |

Every file also has its `url` and its `size` in bytes.

## Examples

These go inside an `async` function, after `const result = await dt.downloadTiktok(link)`.

### Send a video to Discord or Telegram

Bots have an upload limit. Take the biggest video that fits:

```js
const videos = dt.filterNoWatermark(dt.filterVideo(result.medias))
const best = dt.getBestMediaWithinLimit(videos, 10 * 1024 * 1024) // 10 MB

if (best) {
	const buffer = await dt.getBufferFromURL(best.url)
	// send the buffer with your bot
} else {
	console.log('Too big')
}
```

### A video that plays almost everywhere

`hd` is often H.265, and some players and chats show only a black screen for it. In my checks `sd` was always H.264, which is safer:

```js
const video = result.medias.find((media) => media.quality === 'sd')
```

### Only the sound

```js
const [audio] = dt.filterAudio(result.medias)

if (audio) {
	const buffer = await dt.getBufferFromURL(audio.url)
	await fs.writeFile(`sound.${audio.extension}`, buffer)
}
```

### Photos from a slideshow

A photo post has images and no video:

```js
const photos = result.medias.filter((media) => media.extension === 'jpg')

for (const [index, photo] of photos.entries()) {
	const buffer = await dt.getBufferFromURL(photo.url)
	await fs.writeFile(`photo-${index + 1}.jpg`, buffer)
}
```

### When something goes wrong

A deleted post, a private post and a wrong link all end in an error, so catch it:

```js
try {
	const result = await dt.downloadTiktok(link)
} catch (error) {
	console.log(error.message) // An error occurred: tikwm.com: Url parsing is failed! Please check url.
}
```

## All functions

| Function | What it does |
|---|---|
| `downloadTiktok(url)` | gets the post and the list of its files |
| `getBufferFromURL(url)` | downloads a file into a `Buffer` |
| `filterVideo(medias)` | keeps only videos |
| `filterAudio(medias)` | keeps only the sound |
| `filterNoWatermark(medias)` | removes the video with the watermark, keeps the rest |
| `getBestMediaWithinLimit(medias, bytes)` | the biggest file that fits, or `null` |

The first two return a promise.

<details>
<summary>All fields of the result</summary>

**The post**

| Field | Value |
|---|---|
| `url` | the link you passed in |
| `title` | the caption |
| `thumbnail` | link to the cover image |
| `duration` | `"00:15"`, or `"00:00"` for a photo post |
| `source` | `"tiktok"` |
| `medias` | the list of files |
| `error`, `sid` | always `null`, kept for older code |

**A file in `medias`**

| Field | Value |
|---|---|
| `url` | direct link to the file |
| `quality` | `"hd"`, `"sd"`, `"watermark"`, or `"128kbps"` for sound (a label, not a measured bitrate) |
| `extension` | `"mp4"`, `"jpg"`, `"mp3"` or `"m4a"` |
| `size` | bytes, `0` when unknown |
| `formattedSize` | `"8.62 MB"` |
| `videoAvailable`, `audioAvailable` | what is inside; both `false` for an image |
| `chunked`, `cached` | always `false`, kept for older code |

TypeScript types are included; your project also needs `@types/node`.

</details>

## Good to know

- **Links expire.** Download the file soon and do not store its `url`.
- **The links come from [tikwm.com](https://www.tikwm.com/)**, a free outside service, so it sees every TikTok link you pass. If it goes down, this library stops too: [open an issue](https://github.com/makarasty/DownloadTikTok/issues) and I will look for another way.
- **One request a second** is its limit. You can call `downloadTiktok` many times at once, the calls wait for each other.
- **Some files can be missing.** Not every post has every quality, and TikTok's servers sometimes refuse a file. I ask up to three times, then leave it out.

## Updating from 3.0.0

```sh
npm i downloadtiktok@latest
```

3.0.0 no longer works. The functions and fields are the same in the new version. One thing to change: errors are now thrown, so if your code checked `result.error`, use `try/catch` as shown above. Everything else is in the [changelog](https://github.com/makarasty/DownloadTikTok/blob/main/CHANGELOG.md).

## Disclaimer

This is an unofficial project. It is not affiliated with or endorsed by TikTok or tikwm.com, and it hosts no videos itself.

You are responsible for how you use it: download only what you have the right to, and follow copyright law and TikTok's terms where you are. The software comes "as is", without warranty, and the author is not liable for its use, as the [license](LICENSE) says.
