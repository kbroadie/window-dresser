/**
 * Pictures of surfaces are kept after their first use so the house still shows offline, and are never asked for again.
 * Once a visit, while online, ask the site about each one kept: one it no longer has is dropped, and so is one that has
 * changed since it was kept, so the new one is fetched the next time it is used.
 */
export async function freshenSurfaces(): Promise<string[]> {
  if (!('caches' in window) || !navigator.onLine) return [];
  const cache = await caches.open('surfaces'), dropped: string[] = [];
  for (const req of await cache.keys()) {
    const kept = await cache.match(req);
    let now: Response;
    try { now = await fetch(req.url, { method: 'HEAD', cache: 'no-store' }); } catch { continue; }
    const gone = now.status === 404 || now.status === 410;
    const tag = (r: Response | undefined) => r?.headers.get('etag') ?? r?.headers.get('last-modified') ?? '';
    const changed = now.ok && !!tag(now) && !!tag(kept) && tag(now) !== tag(kept);
    if (gone || changed) { await cache.delete(req); dropped.push(req.url.split('/').pop()!); }
  }
  return dropped;
}
