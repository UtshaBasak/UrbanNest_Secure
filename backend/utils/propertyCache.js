/**
 * Short-lived cache of decrypted property listings.
 *
 * Listing pages need every active property decrypted in memory (fields are
 * RSA-encrypted, so the database cannot filter or search them) and the
 * documents carry base64 images, so each uncached request re-downloads and
 * re-decrypts the whole collection. Entries expire after a few seconds and
 * are cleared whenever a property or its availability changes.
 */
export const LIST_TTL_MS = 30 * 1000;
// There is one list per page and sort order, and a list can hold the cover images
// of up to 1,000 listings, so keep only a few
const MAX_LISTS = 8;
const cache = new Map(); // key -> { promise }

export function getCachedList(key, load) {
  const hit = cache.get(key);
  // Also shares one load between requests that arrive while it is running
  if (hit) return hit.promise;

  const entry = {};
  const remove = () => {
    // Only this entry: a newer load may have taken its place after a change
    if (cache.get(key) === entry) cache.delete(key);
  };
  entry.promise = Promise.resolve().then(load).then(
    (list) => {
      // Free the memory when the list expires, even if nobody asks again
      setTimeout(remove, LIST_TTL_MS).unref?.();
      return list;
    },
    (error) => {
      remove();
      throw error;
    }
  );
  cache.set(key, entry);
  if (cache.size > MAX_LISTS) cache.delete(cache.keys().next().value);
  return entry.promise;
}

/** Forget every list, including lists that are still being loaded. */
export function invalidatePropertyCache() {
  cache.clear();
}

/** Number of lists held in memory (used by the tests). */
export const cachedListCount = () => cache.size;
