# Changelog

## 3.1.0

3.0.0 stopped working because the site behind it, snapdouyin.app, changed its API: every call ended in an error. This version works again and has no dependencies.

### Fixed

- `downloadTiktok` returns media again. The links now come from tikwm.com and point straight to TikTok's CDN.
- A failed request rejects. Before, an error answer came back as if it were a result, and the code broke later on `result.medias`.
- `getBufferFromURL` rejects on an HTTP error. Before, it returned the error page as the file.
- An error of `downloadTiktok` names the service that failed, and every error keeps the original one in `error.cause`.
- The README called the package `downloadTiktok`; the right name is `downloadtiktok`.

### Added

- Photo posts: the images and the music.
- TypeScript declarations (#2).
- Parallel calls wait for each other, because tikwm.com allows one request a second.
- Tests and a license file.

### Removed

- The `undici` dependency. Node.js 18 and newer have `fetch` built in, and 3.0.0 already needed Node.js 18.

### Upgrading

The functions, their arguments and the result fields are the same. If your code checked `result.error`, put `downloadTiktok` and `getBufferFromURL` in `try/catch`: a failure is now a rejected promise. `error`, `sid`, `chunked` and `cached` stay for older code and never change.

## 3.0.0

Moved to snapdouyin.app, added the filter and size functions.
