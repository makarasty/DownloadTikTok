/// <reference types="node" />

export interface Media {
	/** Direct link to the file on TikTok's CDN. It expires: download it soon, do not store it. */
	url: string;
	/** "hd", "sd" or "watermark" for a video, "hd" for an image, "128kbps" for audio (a label, not a measured bitrate) */
	quality: string;
	/** "mp4", "jpg", "mp3" or "m4a" */
	extension: string;
	/** Size in bytes, 0 when neither the CDN nor the service gave it */
	size: number;
	/** For example "8.62 MB" or "242.57 KB" */
	formattedSize: string;
	/** true for a video, false for audio and images */
	videoAvailable: boolean;
	/** true for a video and for audio, false for images */
	audioAvailable: boolean;
	/** Always false, kept for code written for 3.0.0 */
	chunked: boolean;
	/** Always false, kept for code written for 3.0.0 */
	cached: boolean;
}

export interface TiktokVideo {
	/** Always null, kept for code written for 3.0.0: a failure rejects the promise */
	error: string | null;
	/** The link you passed in */
	url: string;
	/** The caption of the post */
	title: string;
	/** Link to the cover image */
	thumbnail: string;
	/** For example "00:15"; "00:00" for a photo post */
	duration: string;
	/** Always "tiktok" */
	source: string;
	/** A video as hd, sd and watermark, or the images of a photo post; audio comes last */
	medias: Media[];
	/** Always null, kept for code written for 3.0.0 */
	sid: string | null;
}

/**
 * Get the direct links of a TikTok video or photo post.
 * Rejects when the post is deleted or private, the link is wrong or the service is down; `error.cause` holds the reason.
 * @example
 * const result = await dt.downloadTiktok('https://www.tiktok.com/@tiktok/video/7106594312292453675')
 */
export function downloadTiktok(url: string): Promise<TiktokVideo>;

/**
 * Download a file into memory. Rejects on an HTTP error.
 * @example
 * const buffer = await dt.getBufferFromURL(result.medias[0].url)
 */
export function getBufferFromURL(url: string): Promise<Buffer>;

/**
 * The biggest file that fits the limit, or null. Useful for Discord and Telegram upload limits.
 * A file of unknown size (0) counts as fitting and comes last.
 * @example
 * const best = dt.getBestMediaWithinLimit(dt.filterVideo(result.medias), 50 * 1024 * 1024)
 */
export function getBestMediaWithinLimit(medias: Media[], limitedSizeBytes: number): Media | null;

/** Everything except the watermarked video: audio and images stay in the list */
export function filterNoWatermark(medias: Media[]): Media[];

/** Videos only */
export function filterVideo(medias: Media[]): Media[];

/** Audio only */
export function filterAudio(medias: Media[]): Media[];
