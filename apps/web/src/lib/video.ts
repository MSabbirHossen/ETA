/** The player address of a YouTube or Vimeo video, or null when the link can only be opened */
export function embedUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, '');
  const path = url.pathname.split('/').filter(Boolean);
  const youtubeId =
    host === 'youtu.be'
      ? path[0]
      : host === 'youtube.com'
        ? (url.searchParams.get('v') ?? (['embed', 'live', 'shorts'].includes(path[0]) ? path[1] : undefined))
        : undefined;
  if (youtubeId && /^[\w-]{11}$/.test(youtubeId)) return `https://www.youtube-nocookie.com/embed/${youtubeId}`;
  if (host === 'vimeo.com' && /^\d+$/.test(path[0] ?? '')) return `https://player.vimeo.com/video/${path[0]}`;
  return null;
}
