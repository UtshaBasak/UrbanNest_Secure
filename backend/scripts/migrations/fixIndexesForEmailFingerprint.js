import '../../config/env.js';
import mongoose from 'mongoose';
import connectDB from '../../config/db.js';

async function run() {
  try {
    await connectDB();
    const coll = mongoose.connection.collection('users');
    const indexes = await coll.indexes();
    console.log('Current indexes:', JSON.stringify(indexes, null, 2));

    // Check every stored value. A blank or null value counts as well: only a
    // missing field is left out of a sparse index.
    console.log('Checking for duplicate emailFingerprint values...');
    const dupes = await coll.aggregate([
      { $match: { emailFingerprint: { $exists: true } } },
      { $group: { _id: '$emailFingerprint', count: { $sum: 1 }, docs: { $push: '$_id' } } },
      { $match: { count: { $gt: 1 } } }
    ]).toArray();

    if (dupes.length > 0) {
      console.error('Duplicate emailFingerprint values found — aborting index change.');
      for (const d of dupes) {
        console.error('Fingerprint:', d._id || '(blank)', 'count:', d.count, 'docs:', d.docs);
      }
      process.exitCode = 2;
      return;
    }

    // Replace the emailFingerprint index unless it is already unique and sparse.
    // If the new one cannot be built, put the old one back.
    const existing = indexes.find(i => JSON.stringify(i.key) === JSON.stringify({ emailFingerprint: 1 }));
    if (existing?.unique && existing.sparse) {
      console.log('The emailFingerprint index is already unique and sparse');
    } else {
      if (existing) {
        console.log('Dropping existing emailFingerprint index:', existing.name);
        await coll.dropIndex(existing.name);
      }
      try {
        await coll.createIndex({ emailFingerprint: 1 }, { unique: true, sparse: true });
      } catch (error) {
        if (existing) await coll.createIndex({ emailFingerprint: 1 }, { name: existing.name, sparse: Boolean(existing.sparse) });
        throw error;
      }
      console.log('Created index emailFingerprint_1 (unique, sparse)');
    }

    // If email_1 exists and is unique, drop it because we rely on emailFingerprint for uniqueness
    const emailIndex = indexes.find(i => JSON.stringify(i.key) === JSON.stringify({ email: 1 }));
    if (emailIndex) {
      console.log('Dropping legacy email index:', emailIndex.name);
      await coll.dropIndex(emailIndex.name);
      console.log('Dropped index', emailIndex.name);
    } else {
      console.log('No legacy email index found to drop.');
    }

    console.log('Index migration complete.');
  } catch (e) {
    console.error('Error during index migration:', e);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void run();
