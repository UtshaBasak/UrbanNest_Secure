/** Public address of the site without a slash at the end, for links and redirects. */
export function siteUrl() {
  const configured = URL.parse(process.env.CLIENT_URL || '');
  if (configured) return configured.origin;
  if (process.env.RENDER_EXTERNAL_HOSTNAME) return `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`;
  return 'http://localhost:5173';
}
