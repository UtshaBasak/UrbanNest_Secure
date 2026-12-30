const PAGE_SIZE = 100; // the most the server returns at once

/**
 * Load every page of a list. `fetchPage(page, limit)` resolves to
 * `{ items, total }`. Records can move to another page while loading, so
 * repeats are dropped.
 */
export async function loadAllPages(fetchPage) {
  const found = new Map();
  let page = 1;
  let pages = 1;
  while (page <= pages) {
    const { items, total } = await fetchPage(page, PAGE_SIZE);
    for (const item of items) found.set(item._id, item);
    pages = Math.ceil(total / PAGE_SIZE);
    page += 1;
  }
  return [...found.values()];
}
