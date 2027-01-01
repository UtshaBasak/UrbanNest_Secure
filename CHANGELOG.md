# Changelog

All notable changes are listed here, in the style of [Keep a Changelog](https://keepachangelog.com).
There is no numbered release yet.

## [Unreleased]

### Added

- Sign-in with Google and a Cloudflare Turnstile bot check, for sites that set them up
- Email through Gmail's web API, which also works where mail ports are blocked
- News by email about bookings and leave requests, and alerts for saved homes, with a switch to turn
  them off
- Administrators can switch accounts off and on, send announcements and see an activity log
- `MASTER_KEY`, which protects the encryption keys with a secret outside the database
- A setting that proves to Google Search Console who owns the site
- GitHub shows for each merge whether it went live
- A deployment guide, backend and frontend tests, and a check of every pull request
- Licence, code of conduct, contributing guide, security policy, and issue and pull request templates

### Changed

- Chat messages use a hand-written AES-256-GCM instead of the one built into Node. Older messages stay
  readable.
- RSA keys have 2048 bits instead of 512. They protect an AES-256 key, which encrypts the values in the
  database. Existing data is upgraded at the first start, and older versions cannot read it afterwards.
- Passwords are hashed with a hand-written scrypt, which makes guessing slow. Existing passwords keep
  working.
- A booking is charged by the month, and by 1/30 of the rent for each extra day
- An account with a password older than 90 days can only read until the password is changed
- Long chats, large lists and searches no longer block the server

### Fixed

- Editing or migrating old, unencrypted records no longer erases data
- Two overlapping bookings can no longer both be approved, and a listing is free again when a stay ends
- Repeated clicks no longer create duplicate bookings, reviews or chats
- Deleting an account or a listing also deletes what belongs to it
- Requests with missing or wrong details get a clear answer instead of a server error

### Security

- Failed logins and one-time codes are counted safely when many requests arrive at once
- Every refused login gets the same answer, so it does not show which emails have an account
- Notifications are encrypted, and hidden listings stay private
- HTTP requests are redirected to HTTPS before anything else runs
