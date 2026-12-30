const SHOWN = 6;

/**
 * Listings that share the highest average rating, at most six. The server
 * returns them best first, so there is no need to ask for more than are shown.
 */
export async function loadTopRated(getTopRatedProperties) {
  const response = await getTopRatedProperties({ limit: SHOWN });
  const list = response.data?.properties || [];
  const best = list[0]?.averageRating;
  return list.filter((p) => Math.abs(p.averageRating - best) < 1e-6);
}
