/**
 * Robust YouTube URL parser and embed generator
 * Supports:
 * - standard watch URLs: https://www.youtube.com/watch?v=VIDEO_ID
 * - shortened URLs: https://youtu.be/VIDEO_ID
 * - direct embed URLs: https://www.youtube.com/embed/VIDEO_ID
 * - playlist URLs: https://www.youtube.com/playlist?list=PLAYLIST_ID
 * - watch with playlist: https://www.youtube.com/watch?v=VIDEO_ID&list=PLAYLIST_ID
 * - clean query parameters for responsive autoplay / controls
 */

export function getYouTubeEmbedUrl(url, options = {}) {
  if (!url || typeof url !== "string") return null;

  const trimmed = url.trim();

  // If already an embed URL
  if (trimmed.includes("youtube.com/embed/")) {
    const cleanUrl = trimmed.split("&")[0];
    const separator = cleanUrl.includes("?") ? "&" : "?";
    return `${cleanUrl}${separator}autoplay=1&rel=0&modestbranding=1`;
  }

  try {
    const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();

    // Handle youtu.be/VIDEO_ID
    if (host.includes("youtu.be")) {
      const videoId = parsed.pathname.slice(1).split("/")[0].split("?")[0];
      if (videoId) {
        return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`;
      }
    }

    // Handle youtube.com
    if (host.includes("youtube.com")) {
      // 1. Check for playlist URL
      const listId = parsed.searchParams.get("list");
      const videoId = parsed.searchParams.get("v");

      if (parsed.pathname.includes("/playlist") && listId) {
        return `https://www.youtube.com/embed/videoseries?list=${listId}&rel=0`;
      }

      if (videoId) {
        const playlistParam = listId ? `&list=${listId}` : "";
        return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1${playlistParam}`;
      }

      // Check for /v/ or /shorts/ or /live/
      const pathParts = parsed.pathname.split("/").filter(Boolean);
      if (pathParts.length >= 2 && ["v", "shorts", "live", "embed"].includes(pathParts[0])) {
        return `https://www.youtube.com/embed/${pathParts[1]}?autoplay=1&rel=0&modestbranding=1`;
      }
    }
  } catch (err) {
    // Fallback regex parsing
  }

  // Regex fallback for any string containing YouTube ID
  const watchMatch = trimmed.match(/(?:v=|\/embed\/|\/shorts\/|youtu\.be\/|\/v\/)([\w-]{11})/);
  if (watchMatch && watchMatch[1]) {
    return `https://www.youtube.com/embed/${watchMatch[1]}?autoplay=1&rel=0&modestbranding=1`;
  }

  const listMatch = trimmed.match(/list=([\w-]+)/);
  if (listMatch && listMatch[1]) {
    return `https://www.youtube.com/embed/videoseries?list=${listMatch[1]}&rel=0`;
  }

  return null;
}

export function isYouTubeUrl(url) {
  if (!url || typeof url !== "string") return false;
  return url.includes("youtube.com") || url.includes("youtu.be");
}
