const pause = () => new Promise((resolve) => { setTimeout(resolve, 500); });

/**
 * Renew the session. A refresh token works only once, so when two tabs refresh
 * together one of them is refused although the user is still signed in. In that
 * case give the other tab a moment to store the new cookies and use those.
 * Rejects when there really is no session any more.
 */
export async function renewSession({ getCurrentUser, refresh, wait = pause }) {
  try {
    return await refresh();
  } catch {
    await wait();
    return getCurrentUser();
  }
}

/** Load the signed-in user, renewing the session first if it has expired. */
export async function restoreSession({ getCurrentUser, refresh, wait }) {
  try {
    return await getCurrentUser();
  } catch {
    return renewSession({ getCurrentUser, refresh, wait });
  }
}
