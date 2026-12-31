/** Public address of the site without a slash at the end, for links and redirects. */
export function siteUrl() {
  if (process.env.CLIENT_URL) return process.env.CLIENT_URL.replace(/\/+$/, '');
  if (process.env.RENDER_EXTERNAL_HOSTNAME) return `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`;
  return 'http://localhost:5173';
}
