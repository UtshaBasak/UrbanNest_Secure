/**
 * Loads environment variables from the repository-root `.env` file.
 *
 * Import this module first (`import './config/env.js'`) so variables are
 * available before any other module is evaluated. Resolving the path from
 * this file — not from process.cwd() — means the server and every script
 * pick up the same `.env` regardless of where they are launched from.
 *
 * Tests (NODE_ENV=test) never read `.env`, so they cannot reach the real
 * database or mail account. They pass every setting explicitly.
 */
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
}
