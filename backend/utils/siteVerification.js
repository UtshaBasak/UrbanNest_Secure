/**
 * Adds the tag with which Google Search Console checks who owns the site. The
 * code comes from GOOGLE_SITE_VERIFICATION; anything that does not look like
 * one is left out, so a wrong paste cannot break the page.
 */
export function withSiteVerification(html, code = process.env.GOOGLE_SITE_VERIFICATION) {
  const trimmed = (code || '').trim();
  if (!/^[\w-]+=*$/.test(trimmed)) return html;
  return html.replace('</head>', `  <meta name="google-site-verification" content="${trimmed}" />\n  </head>`);
}
