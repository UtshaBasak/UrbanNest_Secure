/**
 * Test environment. Import this before anything else in every test file.
 *
 * The tests write to and drop databases, so they only run against a MongoDB
 * server named explicitly in MONGO_TEST_URI, only on this machine, and only in
 * a database this file names itself.
 */
import { randomString } from '../../crypto/random.js';

process.env.NODE_ENV = 'test';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Returns a URI for a fresh test database, or throws if the server is not safe to use. */
export function testDatabaseUri(base = process.env.MONGO_TEST_URI) {
  if (!base) {
    throw new Error('Set MONGO_TEST_URI to a throwaway local MongoDB, e.g. mongodb://127.0.0.1:27017/?replicaSet=rs0');
  }
  const uri = new URL(base);
  if (uri.protocol !== 'mongodb:' || !LOCAL_HOSTS.has(uri.hostname)) {
    throw new Error('MONGO_TEST_URI must point to a MongoDB server on this machine');
  }
  uri.pathname = `/urbannest_test_${process.pid}_${randomString(6, 'abcdefghijklmnopqrstuvwxyz')}`;
  return uri.toString();
}
