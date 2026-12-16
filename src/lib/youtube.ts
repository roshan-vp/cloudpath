export interface YouTubeLink {
  url: string;
  videoId: string;
  thumbnailUrl: string;
}

const YOUTUBE_URL_RE =
  /https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[^\s<"')]*)?/gi;

const GENERAL_URL_RE = /https?:\/\/[^\s<"')]+/gi;

export function extractYouTubeLinks(text: string): YouTubeLink[] {
  if (!text) return [];
  const results: YouTubeLink[] = [];
  const seen = new Set<string>();
  const re = new RegExp(YOUTUBE_URL_RE.source, 'gi');
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    const rawUrl = match[0].replace(/[.,;:!?)]+$/, '');
    const videoId = match[1];
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);
    results.push({
      url: rawUrl,
      videoId,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    });
  }

  return results;
}

export function extractUrls(text: string): string[] {
  if (!text) return [];
  const urls = new Set<string>();
  const re = new RegExp(GENERAL_URL_RE.source, 'gi');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const clean = match[0].replace(/[.,;:!?)]+$/, '');
    if (clean) urls.add(clean);
  }
  return Array.from(urls);
}
