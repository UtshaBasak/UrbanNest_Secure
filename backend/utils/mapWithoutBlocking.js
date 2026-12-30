const SLICE_MS = 15;

/**
 * Like items.map(fn), but pauses regularly so other requests are answered in
 * between. Use it where `fn` decrypts: that is pure computation, and a long
 * list would otherwise stop the whole server until it is done.
 */
export async function mapWithoutBlocking(items, fn) {
  const results = [];
  let sliceEnd = Date.now() + SLICE_MS;
  for (const item of items) {
    results.push(fn(item));
    if (Date.now() >= sliceEnd) {
      await new Promise((resolve) => { setImmediate(resolve); });
      sliceEnd = Date.now() + SLICE_MS;
    }
  }
  return results;
}
