export interface ParsedEmbed {
  platform: 'youtube' | 'spotify' | 'other';
  embedUrl: string | null;
}

/**
 * Chuyển đường dẫn YouTube, YouTube Music hoặc Spotify thông thường sang đường dẫn nhúng iframe an toàn.
 */
export function parseMeditationEmbedUrl(rawUrl: string): ParsedEmbed {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { platform: 'other', embedUrl: null };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { platform: 'other', embedUrl: null };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube / YouTube Music / youtu.be
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const videoId = parsed.searchParams.get('v');
    const listId = parsed.searchParams.get('list');
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      const playlistParam = listId ? `&list=${encodeURIComponent(listId)}` : '';
      return {
        platform: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0${playlistParam}`,
      };
    }
    if (listId && /^[a-zA-Z0-9_-]{6,64}$/.test(listId)) {
      return {
        platform: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(listId)}`,
      };
    }
    return { platform: 'youtube', embedUrl: null };
  }

  if (host === 'youtu.be') {
    const id = parsed.pathname.replace(/^\//, '').split('/')[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        platform: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
      };
    }
    return { platform: 'youtube', embedUrl: null };
  }

  // Spotify (track, playlist, album, episode)
  if (host === 'open.spotify.com') {
    const cleanPath = parsed.pathname.replace(/^\/intl-[a-z-]+\//, '/');
    const match = cleanPath.match(/^\/(track|playlist|album|episode)\/([a-zA-Z0-9]+)/);
    if (match) {
      return {
        platform: 'spotify',
        embedUrl: `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator`,
      };
    }
    return { platform: 'spotify', embedUrl: null };
  }

  return { platform: 'other', embedUrl: null };
}
