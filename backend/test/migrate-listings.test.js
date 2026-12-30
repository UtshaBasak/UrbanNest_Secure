import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDatabase, dropTestDatabase, rawDocument, runScript } from './helpers/harness.js';
import Property from '../models/Property.js';

const SCRIPT = 'scripts/migrations/migrateProperties.js';

before(connectTestDatabase);
after(dropTestDatabase);

const oldProperty = async (fields = {}) => {
  const _id = new mongoose.Types.ObjectId();
  await Property.collection.insertOne({
    _id, propertyId: String(_id).slice(-8), owner: new mongoose.Types.ObjectId(), title: 'Lake view flat',
    location: 'Dhaka', price: 20000, images: [], amenities: ['Lift'], isActive: true, ...fields
  });
  return _id;
};
const read = async (id) => (await Property.findById(id)).getDecryptedData();

test('nested coordinates survive the migration', async () => {
  const id = await oldProperty({ coordinates: { latitude: 23.7, longitude: 90.4 } });
  const { code, output } = await runScript(SCRIPT);
  assert.equal(code, 0, output);

  const property = await read(id);
  assert.deepEqual([property.latitude, property.longitude], [23.7, 90.4]);
  assert.deepEqual([property.title, property.price, property.amenities], ['Lake view flat', 20000, ['Lift']]);
  const raw = await rawDocument(Property, id);
  assert.deepEqual([raw.title, raw.coordinates], [undefined, undefined]);
});

test('a listing edited before the migration is still finished', async () => {
  const id = await oldProperty({ coordinates: { latitude: 23.7, longitude: 90.4 } });
  const property = await Property.findById(id);
  property.price = 25000;
  await property.save();

  assert.equal((await runScript(SCRIPT)).code, 0);
  const migrated = await read(id);
  assert.deepEqual([migrated.title, migrated.price, migrated.latitude], ['Lake view flat', 25000, 23.7]);
  assert.equal((await rawDocument(Property, id)).title, undefined);
});

test('a failure is reported with a non-zero exit code', async () => {
  const id = await oldProperty({ price: 'not a number' });
  const { code } = await runScript(SCRIPT);
  assert.equal(code, 1);
  assert.equal((await rawDocument(Property, id)).price, 'not a number');
});
