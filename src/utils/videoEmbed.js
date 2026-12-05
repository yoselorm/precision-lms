// Bunny Stream links (what trainers copy from Bunny): a share page like
//   https://iframe.mediadelivery.net/play/{library}/{video}
// or the embed URL
//   https://iframe.mediadelivery.net/embed/{library}/{video}
// Both play through Bunny's embed player. Returns that embed URL, or null if
// `url` isn't a Bunny Stream link (then it's a plain video file).
//
// Lesson video_url values are signed and expire (token/expires query
// parameters), so the original query string is carried over — dropping it
// would break playback.
export function bunnyEmbedUrl(url, { autoPlay = false } = {}) {
  const raw = String(url || "").trim();
  const match = /^https?:\/\/(?:iframe|player)\.mediadelivery\.net\/(?:play|embed)\/(\d+)\/([0-9a-f-]+)/i.exec(raw);
  if (!match) return null;
  const [, library, video] = match;
  const params = new URLSearchParams(raw.includes("?") ? raw.slice(raw.indexOf("?") + 1).split("#")[0] : "");
  params.set("autoplay", autoPlay ? "true" : "false");
  if (!params.has("preload")) params.set("preload", "true");
  if (!params.has("responsive")) params.set("responsive", "true");
  return `https://iframe.mediadelivery.net/embed/${library}/${video}?${params.toString()}`;
}
