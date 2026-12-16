import { describe, expect, it } from 'vitest';
import { extractUrls, extractYouTubeLinks } from './youtube';

describe('youtube link extraction', () => {
  it('extracts youtu.be, watch, shorts, and live URLs with thumbnails', () => {
    const text = [
      'Watch https://youtu.be/p9ScLm9S3B4',
      'Also https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
      'Duplicate https://youtube.com/shorts/p9ScLm9S3B4',
    ].join('\n');

    const links = extractYouTubeLinks(text);
    expect(links).toHaveLength(2);
    expect(links[0]).toEqual({
      url: 'https://youtu.be/p9ScLm9S3B4',
      videoId: 'p9ScLm9S3B4',
      thumbnailUrl: 'https://i.ytimg.com/vi/p9ScLm9S3B4/mqdefault.jpg',
    });
    expect(links[1].videoId).toBe('dQw4w9WgXcQ');
  });

  it('extracts general URLs cleanly without trailing punctuation', () => {
    const urls = extractUrls('Docs: https://docs.aws.amazon.com/vpc/, video: https://youtu.be/p9ScLm9S3B4.');
    expect(urls).toEqual([
      'https://docs.aws.amazon.com/vpc/',
      'https://youtu.be/p9ScLm9S3B4',
    ]);
  });
});
