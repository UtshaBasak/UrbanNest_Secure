<div align="center">

<img src="frontend/public/urban_nest-logo.png" alt="UrbanNest logo" height="90" />

# UrbanNest Secure

**A property rental platform built around a hand-written cryptographic core.**

Owners list properties, tenants book and review them, and every piece of personal data is encrypted before it reaches the database. RSA, ECC, AES-GCM, SHA-512 and CBC-MAC are written from scratch with JavaScript `BigInt` arithmetic.

<!-- Live site -->
[![Live site](https://img.shields.io/website?url=https%3A%2F%2Furbannest-secure.onrender.com&label=live%20site&up_message=online&down_message=offline)](https://urbannest-secure.onrender.com)
[![Hosted on Render](https://img.shields.io/badge/hosted%20on-Render-000000?logo=render&logoColor=white)](docs/DEPLOYMENT.md)

<!-- Build and security -->
[![Tests](https://github.com/UtshaBasak/UrbanNest_Secure/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/UtshaBasak/UrbanNest_Secure/actions/workflows/test.yml)
[![Lint](https://github.com/UtshaBasak/UrbanNest_Secure/actions/workflows/lint.yml/badge.svg?branch=main)](https://github.com/UtshaBasak/UrbanNest_Secure/actions/workflows/lint.yml)
[![CodeQL](https://github.com/UtshaBasak/UrbanNest_Secure/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/UtshaBasak/UrbanNest_Secure/actions/workflows/github-code-scanning/codeql)
[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=UtshaBasak_UrbanNest_Secure&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=UtshaBasak_UrbanNest_Secure)
[![Security rating](https://sonarcloud.io/api/project_badges/measure?project=UtshaBasak_UrbanNest_Secure&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=UtshaBasak_UrbanNest_Secure)
[![Reliability rating](https://sonarcloud.io/api/project_badges/measure?project=UtshaBasak_UrbanNest_Secure&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=UtshaBasak_UrbanNest_Secure)
[![Maintainability rating](https://sonarcloud.io/api/project_badges/measure?project=UtshaBasak_UrbanNest_Secure&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=UtshaBasak_UrbanNest_Secure)
[![Duplicated lines](https://sonarcloud.io/api/project_badges/measure?project=UtshaBasak_UrbanNest_Secure&metric=duplicated_lines_density)](https://sonarcloud.io/summary/new_code?id=UtshaBasak_UrbanNest_Secure)
[![Lines of code](https://sonarcloud.io/api/project_badges/measure?project=UtshaBasak_UrbanNest_Secure&metric=ncloc)](https://sonarcloud.io/summary/new_code?id=UtshaBasak_UrbanNest_Secure)
[![Dependabot](https://img.shields.io/badge/Dependabot-enabled-025E8C?logo=dependabot&logoColor=white)](.github/dependabot.yml)

<!-- Hand-written cryptography -->
[![Cryptography written from scratch](https://img.shields.io/badge/cryptography-written%20from%20scratch-8A2BE2)](#security-architecture)
[![RSA](https://img.shields.io/badge/RSA-2048--bit-6A5ACD)](backend/crypto/rsa.js)
[![ECC](https://img.shields.io/badge/ECC-secp256k1-6A5ACD)](backend/crypto/ecc.js)
[![AES-256-GCM](https://img.shields.io/badge/AES-256--GCM-6A5ACD)](backend/crypto/aesGcm.js)
[![SHA-512 variant](https://img.shields.io/badge/SHA--512-variant-6A5ACD)](backend/crypto/sha512.js)
[![scrypt](https://img.shields.io/badge/scrypt-passwords-6A5ACD)](backend/crypto/scrypt.js)
[![CBC-MAC](https://img.shields.io/badge/CBC--MAC-integrity-6A5ACD)](backend/crypto/cbc_mac.js)

<!-- Frontend -->
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=61DAFB)](frontend/package.json)
[![React Router](https://img.shields.io/badge/React%20Router-7-CA4245?logo=reactrouter&logoColor=white)](frontend/package.json)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](frontend/package.json)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](frontend/package.json)
[![PostCSS](https://img.shields.io/badge/PostCSS-8-DD3A0A?logo=postcss&logoColor=white)](frontend/package.json)
[![Lucide icons](https://img.shields.io/badge/Lucide-icons-F56565?logo=lucide&logoColor=white)](frontend/package.json)

<!-- Backend and services -->
[![Node.js](https://img.shields.io/badge/Node.js-22.13%2B%20or%2024%2B-339933?logo=nodedotjs&logoColor=white)](backend/package.json)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](backend/package.json)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](backend/package.json)
[![Helmet](https://img.shields.io/badge/Helmet-9-2C3E50)](backend/package.json)
[![Nodemailer](https://img.shields.io/badge/Nodemailer-11-0F9DCE)](backend/package.json)
[![Gmail API](https://img.shields.io/badge/Gmail%20API-optional-EA4335?logo=gmail&logoColor=white)](docs/DEPLOYMENT.md#email)
[![Google sign-in](https://img.shields.io/badge/Google%20sign--in-optional-4285F4?logo=google&logoColor=white)](docs/DEPLOYMENT.md#google-sign-in)
[![Cloudflare Turnstile](https://img.shields.io/badge/Turnstile-optional-F38020?logo=cloudflare&logoColor=white)](docs/DEPLOYMENT.md#bot-check)

<!-- Tooling and conventions -->
[![npm](https://img.shields.io/badge/package%20manager-npm-CB3837?logo=npm&logoColor=white)](package.json)
[![ES modules](https://img.shields.io/badge/JavaScript-ES%20modules-F7DF1E?logo=javascript&logoColor=F7DF1E)](backend/package.json)
[![ESLint](https://img.shields.io/badge/ESLint-10-4B32C3?logo=eslint&logoColor=white)](frontend/package.json)
[![Test runner](https://img.shields.io/badge/test%20runner-node%3Atest-339933?logo=nodedotjs&logoColor=white)](backend/test)
[![Super-Linter](https://img.shields.io/badge/Super--Linter-slim-2088FF?logo=githubactions&logoColor=white)](.github/workflows/lint.yml)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196?logo=conventionalcommits&logoColor=white)](https://www.conventionalcommits.org)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4BAAAA)](CODE_OF_CONDUCT.md)
[![Pull requests welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

<!-- Repository -->
[![Last commit](https://img.shields.io/github/last-commit/UtshaBasak/UrbanNest_Secure/main)](https://github.com/UtshaBasak/UrbanNest_Secure/commits/main)
[![Commit activity](https://img.shields.io/github/commit-activity/m/UtshaBasak/UrbanNest_Secure)](https://github.com/UtshaBasak/UrbanNest_Secure/graphs/commit-activity)
[![Total commits](https://img.shields.io/github/commit-activity/t/UtshaBasak/UrbanNest_Secure?label=commits)](https://github.com/UtshaBasak/UrbanNest_Secure/commits/main)
[![Contributors](https://img.shields.io/github/contributors/UtshaBasak/UrbanNest_Secure)](https://github.com/UtshaBasak/UrbanNest_Secure/graphs/contributors)
[![Open issues](https://img.shields.io/github/issues/UtshaBasak/UrbanNest_Secure)](https://github.com/UtshaBasak/UrbanNest_Secure/issues)
[![Open pull requests](https://img.shields.io/github/issues-pr/UtshaBasak/UrbanNest_Secure)](https://github.com/UtshaBasak/UrbanNest_Secure/pulls)
[![Merged pull requests](https://img.shields.io/github/issues-search/UtshaBasak/UrbanNest_Secure?query=is%3Apr%20is%3Amerged&label=merged%20PRs&color=8250df)](https://github.com/UtshaBasak/UrbanNest_Secure/pulls?q=is%3Apr+is%3Amerged)
[![Top language](https://img.shields.io/github/languages/top/UtshaBasak/UrbanNest_Secure)](https://github.com/UtshaBasak/UrbanNest_Secure/search?l=javascript)
[![Repository size](https://img.shields.io/github/repo-size/UtshaBasak/UrbanNest_Secure)](https://github.com/UtshaBasak/UrbanNest_Secure)
[![Stars](https://img.shields.io/github/stars/UtshaBasak/UrbanNest_Secure?style=flat)](https://github.com/UtshaBasak/UrbanNest_Secure/stargazers)
[![Forks](https://img.shields.io/github/forks/UtshaBasak/UrbanNest_Secure?style=flat)](https://github.com/UtshaBasak/UrbanNest_Secure/forks)

</div>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Security architecture](#security-architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Available scripts](#available-scripts)
- [API overview](#api-overview)
- [Roles and permissions](#roles-and-permissions)
- [Deployment](#deployment)
- [Security notes and limitations](#security-notes-and-limitations)
- [Contributing](#contributing)
- [License](#license)
- [Author](#author)

---

## Overview

UrbanNest Secure is a full-stack MERN application for renting residential property. It began as a lab project for a Security Architecture and Cryptography course. The rule was **no plaintext storage**: names, e-mail addresses, phone numbers and property details are encrypted at rest, and the primitives that protect them are implemented in the repository instead of imported from a crypto library.

## Features

### For tenants

- Search and filter listings, compare properties side by side, and save favourites
- Request bookings and track their status
- Review properties and rate owners
- Submit leave (move-out) requests
- Chat with owners. Messages are encrypted at rest with ECIES, and each conversation key is itself encrypted.

### For owners

- Create, edit and remove property listings
- Approve or reject booking requests
- Respond to leave requests and rate tenants
- Owner dashboard with listings, bookings and reviews in one place

### For administrators

- Platform statistics dashboard
- Manage owners, tenants, properties and reviews
- Switch accounts off and on again, or remove them
- Send an announcement to all owners, all tenants or both
- See a log of what administrators did, kept for a year

### Across the platform

- E-mail OTP verification for sign-up, password reset and e-mail changes
- Optional sign-in with Google, for sites that set it up
- Optional bot check by Cloudflare Turnstile on the sign-in, sign-up and password forms
- Optional e-mail two-factor authentication on login
- News by email about bookings and leave requests, without names or listing titles, with a switch in the profile settings
- A message when a saved home costs less or is free again
- In-app notifications, light and dark themes, and a responsive UI

## Security architecture

All primitives live in [`backend/crypto/`](backend/crypto) and are implemented by hand.

| Module | Purpose |
| :--- | :--- |
| [`rsa.js`](backend/crypto/rsa.js) | RSA-2048 key generation (Miller–Rabin primality testing), protection of the AES data key (RSA-KEM, sped up with the Chinese remainder theorem), and deterministic fingerprints for encrypted look-ups |
| [`ecc.js`](backend/crypto/ecc.js) | secp256k1 elliptic-curve arithmetic, key pairs and ECDH shared secrets |
| [`eccMessageCrypto.js`](backend/crypto/eccMessageCrypto.js) | ECIES for chat: ephemeral ECDH + SHA-512 KDF + AES-256-GCM |
| [`aesGcm.js`](backend/crypto/aesGcm.js) | AES-256 block cipher and GCM mode (encryption with tamper detection) for database values, chat messages and stored private keys |
| [`fieldCrypto.js`](backend/crypto/fieldCrypto.js), [`seal.js`](backend/crypto/seal.js) | Encryption of the single values in the database with the AES data key |
| [`sha512.js`](backend/crypto/sha512.js) | SHA-512 hash (a variant, see [limitations](#security-notes-and-limitations)) and random salt generation |
| [`scrypt.js`](backend/crypto/scrypt.js), [`passwords.js`](backend/crypto/passwords.js) | Slow, memory-hard password hashes (scrypt with SHA-256, checked against RFC 7914) |
| [`cbc_mac.js`](backend/crypto/cbc_mac.js) | CBC-MAC built on SHA-512 for integrity checks |
| [`sessionToken.js`](backend/crypto/sessionToken.js) | Session tokens: payload + length-prefixed CBC-MAC tag under a server-only key |
| [`random.js`](backend/crypto/random.js) | Keys, salts, OTPs and IDs drawn from the platform CSPRNG (`crypto.getRandomValues`) |
| [`decryptCache.js`](backend/crypto/decryptCache.js) | Size-limited memory of recent decryptions, so lists do not repeat slow work |
| [`keyManager.js`](backend/crypto/keyManager.js) | Key generation, storage and replacement, with private keys protected by an ECC-derived key |
| [`upgradeValues.js`](backend/crypto/upgradeValues.js) | Moves values from before RSA-2048 to the current key when the server starts |

### How the pieces fit together

1. **Encryption at rest.** Mongoose `pre('save')` hooks encrypt PII, property details and notification texts with AES-256-GCM before a document is written. The AES key is stored only in a form that the RSA-2048 private key can open. A `post('save')` hook then removes the plain-text copy of every field that has an encrypted one.
2. **Look-ups without plaintext.** An e-mail address is never stored in the clear. Users are found through a deterministic RSA **fingerprint** of the lower-cased address.
3. **Password storage.** Passwords are salted with a random 16-byte salt and hashed with SHA-512 and then scrypt, which needs 16 MB of memory for each guess. Hashes from before scrypt are strengthened when the server starts.
4. **Session management.** Access tokens (15 min) and refresh tokens (24 h) are issued as `HttpOnly`, `SameSite` cookies (`Secure` in production). An access token carries `iat`, `exp` and a random `jti`, and is authenticated with a CBC-MAC whose key is derived from the server's RSA private key, so only the server can mint one. A refresh token is a random string that the server looks up in its database, where its expiry is stored; it works once and is replaced on every refresh. Sessions are bound to the client IP (enforced in production), end on logout, and stop working when the password changes.
5. **Account protection.** Accounts lock for 30 minutes after 5 failed logins, and every refused login gets the same answer, so the login page does not reveal which emails have an account. OTPs expire after 10 minutes, are stored only as a SHA-512 hash together with their purpose and account (without a random salt), are destroyed after 5 wrong guesses, and email-change codes are bound to the requesting account. Passwords expire after 90 days: the account can then only read data until the password is changed. Auth and password-check endpoints are rate-limited.
   Someone who joins with Google has no password until they choose one through "Forgot password". Google sign-in uses a signed, short-lived `state` cookie, and the server fetches the profile from Google itself. Only an RSA fingerprint of the Google id is stored.
6. **Request hardening.** Helmet security headers with a strict Content Security Policy, double-submit CSRF tokens on every state-changing request, a CORS allow-list, request validation with `express-validator`, user input wrapped in `$eq` so it can never become a MongoDB query operator, and HTTPS redirection in production.
7. **Key separation.** Separate key pairs are used for user data, OTPs and sessions.
8. **Privacy by default.** Public listings and profiles never include email addresses, phone numbers or who is renting a property. Signed-in users see an owner's contact details; a tenant's details are shown only to owners they have sent a booking request to. The owner sees them in the request itself, so also while it is still pending.

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, React Router 7, Vite 8, Tailwind CSS 4, Lucide icons |
| Backend | Node.js (ES modules), Express 5, Helmet, express-rate-limit, express-validator, Nodemailer |
| Database | MongoDB with Mongoose 9 |
| Cryptography | From-scratch RSA, secp256k1 ECC, AES-256-GCM, SHA-512 and CBC-MAC |
| Tooling | ESLint 10, Nodemon, Concurrently, GitHub CodeQL, Dependabot |

## Project structure

```text
UrbanNest_Secure/
├── .github/
│   ├── dependabot.yml          # Weekly dependency updates (npm + Actions)
│   └── workflows/
│       ├── gitguardian.yml     # Secret scan
│       ├── lint.yml            # Super-Linter for JSON and workflow files
│       ├── live-site.yml       # Reports on GitHub when a merge is live
│       ├── pr-agent.yml        # Review comments on the owner's pull requests
│       └── test.yml            # Backend and frontend tests, ESLint, build
├── backend/
│   ├── config/                 # Env loader, MongoDB connection, e-mail service
│   ├── controllers/            # Route handlers (auth, properties, bookings, chat, ...)
│   ├── crypto/                 # Hand-written cryptographic core
│   ├── middleware/             # Authentication and role-based access control
│   ├── models/                 # Mongoose schemas with encryption hooks
│   ├── routes/                 # Express routers mounted under /api
│   ├── scripts/
│   │   ├── createAdmin.js      # Bootstrap the administrator account
│   │   ├── migrations/         # One-off data migrations
│   │   └── maintenance/        # Diagnostic and debugging utilities
│   ├── test/                   # Backend tests (node --test)
│   ├── utils/                  # Shared helpers (one-time codes, bookings, deletion, validation, ...)
│   ├── app.js                  # Express app: middleware and routes
│   └── server.js               # Entry point: database, keys, HTTP port
├── frontend/
│   ├── public/                 # Static assets (logo, favicon)
│   ├── test/                   # Frontend tests (node --test)
│   └── src/
│       ├── components/         # Navbar, route guards, search
│       ├── context/            # Auth and theme providers
│       ├── pages/              # Application views
│       └── utils/              # API client helpers
├── docs/DEPLOYMENT.md          # Going online, and setting up the optional services
├── .env.example                # Environment variable template
└── package.json                # Workspace scripts (dev, build, start)
```

## Getting started

### Prerequisites

- **Node.js 22.13 or later** (22.x), or 24 or later, and npm
- **MongoDB**, either a local instance or a [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.
  A replica set (Atlas always is one) is recommended: only there is the deletion of an account or
  listing all-or-nothing. A standalone server works too.
- A **Gmail account** with an [App Password](https://support.google.com/accounts/answer/185833) for
  OTP e-mails. Other mail providers are not supported.

### 1. Clone the repository

```bash
git clone https://github.com/UtshaBasak/UrbanNest_Secure.git
cd UrbanNest_Secure
```

### 2. Install dependencies

```bash
npm run install:all
```

This installs the root tooling, the backend and the frontend.

### 3. Configure the environment

```bash
cp .env.example .env
```

Then edit `.env` in the **repository root**:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `MONGO_URI` | ✅ | MongoDB connection string |
| `MASTER_KEY` | | Protects the encryption keys with a secret that is not in the database. Recommended for a real site, and **must never be lost**. See [Deployment](docs/DEPLOYMENT.md#master-key) |
| `EMAIL_USER` | ✅ | Gmail address that sends OTP e-mails |
| `EMAIL_PASS` | ✅ | Gmail App Password. Not needed with the three `GMAIL_` values |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | | Send email through Gmail's web API instead. Needed on Render's free plan, which blocks the mail ports. See [Deployment](docs/DEPLOYMENT.md#email) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | | Sign-in with Google. Without them the button is not shown. See [Deployment](docs/DEPLOYMENT.md#google-sign-in) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | | Cloudflare's bot check. Without them the forms have no check. See [Deployment](docs/DEPLOYMENT.md#bot-check) |
| `GOOGLE_SITE_VERIFICATION` | | The code of a Google Search Console tag, which proves that the site is yours. See [Deployment](docs/DEPLOYMENT.md#google-search-console) |
| `PORT` | | API port (default `5000`). `npm run dev` expects `5000`; for another port, also change the proxy in `frontend/vite.config.js` |
| `NODE_ENV` | | `development` or `production`. **Set `production` on a real server**: otherwise cookies are not `Secure`, HTTPS is not enforced and every website origin is allowed |
| `CLIENT_URL` | | Frontend origin added to the CORS allow-list |
| `ADMIN_EMAIL` | | Admin account e-mail, used by `create-admin` and promoted to admin on login |
| `ADMIN_PASSWORD` | | Initial admin password for `create-admin` (12+ characters with upper and lower case, a digit and a symbol) |
| `ADMIN_NAME` | | Display name for the admin account |
| `ADMIN_PHONE` | | Phone number for the admin account (default `+1234567890`) |

> Encryption keys are generated automatically on first start and stored in MongoDB. You don't need to create any key files. Set `MASTER_KEY` to protect them with a secret outside the database.

### 4. Create an administrator (optional)

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` first. There is no default login.

```bash
npm run create-admin
```

### 5. Run the app

```bash
npm run dev
```

| Service | URL |
| :--- | :--- |
| Web app | <http://localhost:5173> |
| API | <http://localhost:5000/api> |
| Health check | <http://localhost:5000/api/health> |

The Vite dev server proxies `/api` requests to the backend, so cookies work without extra CORS setup.

## Available scripts

Run from the **repository root**:

| Command | Description |
| :--- | :--- |
| `npm run install:all` | Install root, backend and frontend dependencies |
| `npm run dev` | Start the API and the web app together |
| `npm run dev:backend` / `npm run dev:frontend` | Start one side only |
| `npm run build` | Build the frontend for production (`frontend/dist`) |
| `npm start` | Start the API without auto-reload. For production, also set `NODE_ENV=production` |
| `npm run lint` | Lint the frontend |
| `npm test` | Run the frontend and backend tests (see [Running the tests](#running-the-tests)) |
| `npm run new-master-key` | Print a new random `MASTER_KEY` |
| `npm run create-admin` | Create or promote the administrator account |

Data migrations, run from `backend/`. Back up the database first. They exit with a non-zero code if
any record failed, and a failed record keeps its original data:

| Command | Description |
| :--- | :--- |
| `npm run migrate:pii` | Encrypt legacy plaintext user PII |
| `npm run migrate:properties` | Encrypt legacy plaintext property data |
| `npm run migrate:property-ids` | Assign public 8-character IDs to properties |
| `npm run migrate:email-index` | Rebuild the unique e-mail fingerprint index |

### Running the tests

The backend tests start the real API against a throwaway MongoDB and never read `.env`. They need a
local MongoDB replica set, named explicitly:

```bash
MONGO_TEST_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" npm test
```

In PowerShell, set `$env:MONGO_TEST_URI` first. The tests refuse to run against a server on another
machine, create their own databases named `urbannest_test_*`, and drop them afterwards. No email is
sent. GitHub Actions runs the same tests, plus the frontend lint, tests and build, on every pull request.

## API overview

All endpoints are prefixed with `/api`. Protected routes need the session cookie set at login.

| Resource | Base path | Highlights |
| :--- | :--- | :--- |
| Auth | `/auth` | `send-otp`, `verify-otp`, `register`, `login`, `verify-2fa`, `refresh`, `forgot-password`, `reset-password`, `logout`, `me` |
| Users | `/users` | Profiles, search, favourites, e-mail/password change, 2FA toggle, contact visibility |
| Properties | `/properties` | CRUD, top-rated, suggested, by owner, look-up by public ID |
| Bookings | `/bookings` | Create, list own, approve/reject, cancel |
| Reviews | `/reviews` | Property reviews with eligibility checks |
| Ratings | `/ratings` | Owner ↔ tenant ratings and summaries |
| Leave requests | `/leave-requests` | Tenant move-out requests and owner decisions |
| Chat | `/chat` | Conversations and ECIES-encrypted messages |
| Notifications | `/notifications` | List, mark read/unread, delete |
| Admin | `/admin` | Stats and moderation of users, properties and reviews |

## Roles and permissions

| Role | Permissions |
| :--- | :--- |
| **Admin** | Full platform oversight: statistics, user management, and moderation of listings and reviews |
| **Owner** | Create and manage listings, handle bookings and leave requests, rate tenants |
| **Tenant** | Browse and compare listings, book properties, write reviews, rate owners, request leave |

Roles are enforced on the server by the `authorize(...)` middleware in [`backend/middleware/auth.js`](backend/middleware/auth.js). Route guards in the frontend only control what the UI shows.

## Deployment

[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) has the steps for Render and for email.

In production the Express server also serves the built frontend:

```bash
npm run install:all
npm run build
NODE_ENV=production npm start
```

Set `NODE_ENV` only for the last command: during installation it would leave out the build tools.
In PowerShell, run `$env:NODE_ENV = 'production'` first and then `npm start`. `npm start` alone does
not turn on production mode.

When `NODE_ENV=production`:

- cookies are `Secure` and `SameSite=Strict`
- HTTP requests are redirected to HTTPS before anything else runs (behind a proxy that sets
  `x-forwarded-proto`). The redirect only ever goes to the site's own host (`CLIENT_URL` or,
  on Render, the service's own hostname), never to a host named by the request.
  With your own domain, set `CLIENT_URL` to its `https://` address
- pages on origins outside the CORS allow-list cannot read the API's answers. The browser enforces
  this; the CSRF token is what stops such pages from changing anything

## Security notes and limitations

This project is for learning, and the trade-offs are documented on purpose:

- **Hand-rolled cryptography is not production-grade.** The implementations show how the algorithms work, but they have not been audited and are not constant-time. A real deployment should use vetted libraries such as Node's `crypto` module or libsodium.
- **The SHA-512 here is a variant.** Two of its 80 round constants differ from the standard, so its results do not match other SHA-512 tools. It is used the same way everywhere, so the app works, but this variant has never been reviewed by experts. The constants must stay as they are: stored passwords and keys depend on them.
- **Fingerprints can be guessed at.** They are deterministic, so somebody with a copy of the database can test whether a certain email address is in it.
- **Databases from before RSA-2048 are upgraded at the first start.** Older versions of the code cannot read them afterwards. To go back, restore a backup from before. Such a backup is still protected only by 512-bit keys, so keep it private.
- **Without `MASTER_KEY`, the encryption keys are only as safe as the database.** They are stored next to the data, so anyone with a full copy can read it. With `MASTER_KEY`, such a copy is not enough, except for copies made before it was set.
- **Not everything is encrypted.** Images, review and rating comments, and the messages sent with booking and leave requests are stored as plain text.
- **Some decrypted text stays in server memory.** Decryption in pure `BigInt` is slow, so recent results, including chat messages, are kept in a size-limited cache. It is never written to disk.
- **Random numbers come from the operating system** (`crypto.getRandomValues`). This is the one piece that is not hand-written: keys are only safe if they cannot be predicted, and code alone cannot produce true randomness. Every cipher, hash and authentication code in the app is the project's own code.
- **scrypt uses moderate settings** (N = 2^14, r = 8, p = 1), so that logins stay quick on a small server. Stronger servers should use a larger N.

If you find a security issue, please report it privately, as [SECURITY.md](SECURITY.md) describes.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup,
the checks and the one special rule: the cryptography stays hand-written. Everyone who takes part follows
the [code of conduct](CODE_OF_CONDUCT.md). [CHANGELOG.md](CHANGELOG.md) lists what has changed.

## License

[MIT](LICENSE). You may use, change and share the code if you keep the copyright notice.

## Author

**Utsha Basak**: [@UtshaBasak](https://github.com/UtshaBasak)

Developed as part of the Security Architecture and Cryptography lab.
