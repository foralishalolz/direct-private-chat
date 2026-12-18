// Only canonical public player URLs are ever embedded. Tracking parameters,
// untrusted frame markup, and credentials never leave the sender's browser.
export function watchLink(raw: string) {
  if (!raw || raw.length > 2048) return;
  let link: URL;
  try {
    link = new URL(raw.trim());
  } catch {
    return;
  }
  if (link.protocol !== 'https:' || link.username || link.password || link.port) return;
  const host = link.hostname.replace(/^(www\.|m\.)/, '');
  const path = link.pathname.replace(/\/$/, '').split('/');
  if (
    host === 'instagram.com' &&
    ['reel', 'reels'].includes(path[1]) &&
    path.length === 3 &&
    /^[\w-]{5,32}$/.test(path[2])
  ) {
    const url = 'https://www.instagram.com/reel/' + path[2] + '/';
    return {
      title: 'Instagram Reel',
      url,
      embed: url + 'embed/',
      vertical: true,
    };
  }
  let id: string | null = null;
  if (host === 'youtu.be' && path.length === 2) id = path[1];
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (path[1] === 'watch' && path.length === 2) id = link.searchParams.get('v');
    if (['shorts', 'embed', 'live'].includes(path[1]) && path.length === 3) id = path[2];
  }
  if (!id || !/^[-\w]{11}$/.test(id)) {
    if ((host === 'vimeo.com' || host === 'player.vimeo.com') && /^\d{5,12}$/.test(path.at(-1) || '')) {
      const v = path.at(-1);
      return {
        title: 'Vimeo',
        url: 'https://vimeo.com/' + v,
        embed: 'https://player.vimeo.com/video/' + v,
        vertical: false,
      };
    }
    if (
      /\.(mp4|webm|ogg|m4v)$/i.test(link.pathname) &&
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(host) &&
      !/^\d/.test(host) &&
      !/\.(local|internal|localhost|test)$/i.test(host)
    ) {
      link.hash = '';
      return {
        title: 'Video',
        url: link.href,
        embed: link.href,
        vertical: false,
        native: true,
      };
    }
    return;
  }
  const vertical = path[1] === 'shorts';
  const pos = link.searchParams.get('start') || link.searchParams.get('t') || '';
  const start = /^\d{1,5}s?$/.test(pos) ? parseInt(pos, 10) : 0;
  const url =
    'https://www.youtube.com/' +
    (vertical ? 'shorts/' + id + (start ? '?t=' + start : '') : 'watch?v=' + id + (start ? '&t=' + start : ''));
  return {
    title: vertical ? 'YouTube Short' : 'YouTube',
    url,
    vertical,
    embed: 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1&autoplay=1&mute=1&rel=0&start=' + start,
  };
}
