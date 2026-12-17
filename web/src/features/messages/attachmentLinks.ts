/**
 * AttachmentVariant is which copy of a file a link reaches: `original`, the
 * file as it was sent, or `preview`, a picture's light copy
 * (`MessageAttachment.preview`, DG-234).
 */
export type AttachmentVariant = "original" | "preview";

/** Mint asks the server for a five-minute link to one copy of a file. */
export type Mint = (
  id: string,
  variant: AttachmentVariant,
) => Promise<Readonly<{ url: string; expiresAt: string }>>;

/**
 * LinkCache hands out a file's links. `get` gives the held link while it is
 * fresh and mints one otherwise; `renew` drops `stale` (the link that just
 * failed) and mints a new one, unless another caller has already done so.
 */
export type LinkCache = Readonly<{
  get: (id: string, variant: AttachmentVariant) => Promise<string>;
  renew: (
    id: string,
    variant: AttachmentVariant,
    stale: string | null,
  ) => Promise<string>;
}>;

/** HOLD_MS is how long a link is kept: four of its five minutes. */
export const HOLD_MS = 4 * 60 * 1000;

type Held = { url: Promise<string>; until: number; value: string | null };

/**
 * linkCache keeps each link for four minutes, or until a minute before the
 * server says it expires if that is sooner, so a picture, a page or a player
 * that asks again gets the same link and the server is asked once. Calls in
 * flight are shared; a refused call is forgotten, so the next one asks again.
 */
export function linkCache(mint: Mint, now: () => number = Date.now): LinkCache {
  const held = new Map<string, Held>();
  const fetch = (key: string, id: string, variant: AttachmentVariant) => {
    const entry: Held = {
      url: Promise.resolve(""),
      until: now() + HOLD_MS,
      value: null,
    };
    entry.url = mint(id, variant).then(
      (link) => {
        const expires = Date.parse(link.expiresAt);
        if (Number.isFinite(expires))
          entry.until = Math.min(entry.until, expires - 60 * 1000);
        entry.value = link.url;
        return link.url;
      },
      (cause: unknown) => {
        if (held.get(key) === entry) held.delete(key);
        throw cause;
      },
    );
    held.set(key, entry);
    return entry.url;
  };
  return {
    get(id, variant) {
      const key = `${variant}:${id}`;
      const entry = held.get(key);
      if (entry !== undefined && (entry.value === null || entry.until > now()))
        return entry.url;
      return fetch(key, id, variant);
    },
    renew(id, variant, stale) {
      const key = `${variant}:${id}`;
      const entry = held.get(key);
      const fresh =
        entry !== undefined &&
        (entry.value === null || (entry.value !== stale && entry.until > now()));
      if (fresh) return entry.url;
      return fetch(key, id, variant);
    },
  };
}
