/** Prints a random value for MASTER_KEY. It is not stored anywhere. */
import { randomBytes } from '../crypto/random.js';
import { bytesToHex } from '../crypto/seal.js';

console.log(bytesToHex(randomBytes(32)));
