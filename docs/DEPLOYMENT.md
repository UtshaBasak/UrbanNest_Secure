# Deployment

How to put UrbanNest Secure online, and how to switch on the optional services. Everything here has a
free plan. Keep the values in the host's settings or in `.env`, never in the repository.

## Render

1. In [Render](https://dashboard.render.com), choose **New**, then **Web Service**, and pick this
   repository and the branch `main`. Leave the root directory empty.
2. Build command:

   ```bash
   npm ci --prefix backend && npm ci --prefix frontend --include=dev && npm run build
   ```

3. Start command: `npm start`. Health check path: `/api/health`.
4. Under **Environment**, add `MONGO_URI`, `EMAIL_USER`, the three `GMAIL_` values from the next
   section, and `NODE_VERSION` with the value `22.24.0`.
5. In MongoDB Atlas, under **Network Access**, allow the outbound addresses that Render shows for the
   service.
6. After the first deploy, add `CLIENT_URL` with the site's `https://` address.

After each merge, the **Live site** workflow waits until the site runs the new version and records it
under **Deployments** on GitHub. It fails if the version never goes live. If your site has another
address, change it in [`live-site.yml`](../.github/workflows/live-site.yml).

**Updating a site from before RSA-2048:** back up the database first. The first start replaces the keys
and encrypts all values again, which can take a few minutes on the free plan. Do not run an older copy
of the code against the same database afterwards.

Do not add `NODE_ENV` yourself. Render sets it to `production` when the site runs. If it is also set
during the build, npm leaves out the build tools and the build fails.

## Master key

The encryption keys are stored in the database. `MASTER_KEY` protects them with a secret that is not, so
a copy of the database alone cannot be read.

1. Run `npm run new-master-key`. It prints a random value and stores nothing.
2. **Save the value in a password manager.** If it is lost, nobody can read the encrypted data again, not
   even from a backup.
3. In Render, open the service, then **Environment**, and add it as `MASTER_KEY`. Add the same value to
   `.env` on every computer that uses the same database.

At the next start, the stored keys are protected with it. Set it before the first start with RSA-2048 if
you can: then the new keys were never stored without it. Backups from before stay readable without it.

The site does not start if the value is missing or wrong later, and nothing is changed in that case.

## Email

The site sends from a Gmail account of yours. Render's free plan blocks the usual mail ports, so this
way uses Gmail's web API. On your own computer, `EMAIL_USER` and `EMAIL_PASS` (an app password) are
enough.

1. In the [Google Cloud console](https://console.cloud.google.com), create a project and enable the
   **Gmail API**.
2. Under **Google Auth Platform**, set up the consent screen for **External** users. Then choose
   **Publish app**: while it is in testing, Google ends the permission after seven days.
3. Under **Clients**, create a client of the type **Web application** with the redirect address
   `https://developers.google.com/oauthplayground`. Note the client ID and secret.
4. Open the [OAuth Playground](https://developers.google.com/oauthplayground). Under the cog, choose
   **Use your own OAuth credentials** and enter both.
5. Enter the scope `https://www.googleapis.com/auth/gmail.send`, which can send and cannot read.
   Choose **Authorize APIs**, sign in with the Gmail account that sends, and then **Exchange
   authorization code for tokens**. Note the refresh token.
6. Set `EMAIL_USER` to the Gmail address, and `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and
   `GMAIL_REFRESH_TOKEN` to the three values.

## Google sign-in

1. In the [Google Cloud console](https://console.cloud.google.com), use the project from the email
   section or create one. People see the name of its consent screen when they sign in.
2. Under **Google Auth Platform**, set up the consent screen for **External** users if it is not there
   yet. The name and the address need no extra scopes. Then choose **Publish app** under **Audience**.
3. Under **Clients**, create a client of the type **Web application** with these redirect addresses:
   - `http://localhost:5173/api/auth/google/callback` for your own computer
   - `https://<name>.onrender.com/api/auth/google/callback` for the live site, with the same address as
     `CLIENT_URL`
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the two values.

If Google shows `redirect_uri_mismatch`, compare the address with the list. It must match to the last
character.

## Bot check

[Turnstile](https://www.cloudflare.com/application-services/products/turnstile/) is free and needs no
website at Cloudflare. It needs the address of the site, so add it after the first deployment.

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/?to=/:account/turnstile), open
   **Turnstile** and choose **Add widget**.
2. Add the hostname, such as `<name>.onrender.com`, choose the mode **Managed**, and leave
   pre-clearance off.
3. In Render, open the service, then **Environment**, and add the site key as `TURNSTILE_SITE_KEY` and
   the secret key as `TURNSTILE_SECRET_KEY`.
4. Open the sign-in page in a private window. The check should pass and the button come on.

If the check blocks people, remove both values. The forms then work without it. Leave them out on your
own computer, or add `localhost` to the widget.

## Google Search Console

Search Console shows whether Google sees a problem with the site, and is the only place where the owner
can ask for a review.

1. In [Search Console](https://search.google.com/search-console), add a property of the type
   **URL prefix** with the address of the site.
2. Choose **HTML tag** and copy only the text between the quotes after `content=`.
3. In Render, open the service, then **Environment**, and add it as `GOOGLE_SITE_VERIFICATION`.
4. When the site has restarted, choose **Verify**.

If Chrome shows a red "Dangerous site" page, open **Security & Manual Actions**, then **Security
issues**. If an issue is listed, fix it if it is real, and choose **Request review**. If none is
listed, report the mistake to [Safe Browsing](https://safebrowsing.google.com/safebrowsing/report_error/).
