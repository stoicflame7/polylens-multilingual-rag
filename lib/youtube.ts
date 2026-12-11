const ID = /^[\w-]{11}$/;

export const parseYouTubeId = (input: string): string | null => {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;

  if (host === "youtu.be") {
    id = url.pathname.slice(1).split("/")[0] ?? null;
  } else if (host === "youtube.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      const [, kind, rest] = url.pathname.split("/");
      if (kind === "shorts" || kind === "embed" || kind === "live") id = rest ?? null;
    }
  }

  return id && ID.test(id) ? id : null;
};

export const canonicalUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
