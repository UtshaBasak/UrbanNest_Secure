# Contributing to UrbanNest Secure

Thank you for wanting to help. Bug reports, ideas and pull requests are all welcome.

## The one special rule

The cryptography in this project is written by hand on purpose. Please do not replace it with Node's
`crypto` module, Web Crypto or a library. The only exception is `crypto.getRandomValues` in
[`random.js`](backend/crypto/random.js), because safe random numbers cannot come from code alone.

Do not "correct" the two unusual constants in [`sha512.js`](backend/crypto/sha512.js) either: stored
passwords and keys depend on them.

## Set up

```bash
git clone https://github.com/UtshaBasak/UrbanNest_Secure.git
cd UrbanNest_Secure
npm run install:all
```

Then follow [Getting started](README.md#getting-started) for the settings and the database.

## Make a change

1. Open an issue first for anything larger than a small fix, so nobody works in vain.
2. Branch from `main` with a short name, such as `fix-booking-dates`.
3. Write [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`,
   `test:`, `refactor:`, `chore:` or `ci:`, with a message that says why.
4. Run the checks below, then open a pull request and fill in the template.

```bash
npm run lint
npm test
npm run build
```

`npm test` needs a throwaway MongoDB on your own computer. See
[Running the tests](README.md#running-the-tests). GitHub runs the same checks on every pull request.

## How the code is written

- JavaScript with ES modules. No TypeScript.
- Comments explain why, not what.
- New behaviour comes with a test. A fixed bug comes with a test that failed before.
- Tests never read `.env`, never use real data and never contact another computer.
- Personal details are encrypted before they are stored, and never written to a log.
- Check a value from a request before it goes into a database query. The helpers are in
  [`validation.js`](backend/utils/validation.js).

## Report a problem

- **A bug:** [open an issue](https://github.com/UtshaBasak/UrbanNest_Secure/issues/new/choose).
- **An idea or a question:**
  [start a discussion](https://github.com/UtshaBasak/UrbanNest_Secure/discussions).
- **A security problem:** report it privately, as [SECURITY.md](SECURITY.md) describes.

By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md). Your contribution is
published under the [MIT License](LICENSE).
