import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDatabase, dropTestDatabase, rawDocument } from './helpers/harness.js';
import User from '../models/User.js';
import Property from '../models/Property.js';

before(connectTestDatabase);
after(dropTestDatabase);

// Records written before encryption existed, exactly as they sit in MongoDB
const oldProperty = async (fields = {}) => {
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    propertyId: String(new mongoose.Types.ObjectId()).slice(-8),
    owner: new mongoose.Types.ObjectId(),
    title: 'Lake view flat',
    location: 'Dhaka',
    price: 20000,
    coordinates: { latitude: 23.7, longitude: 90.4 },
    images: [],
    amenities: [],
    availabilityStatus: 'Available',
    isActive: true,
    ...fields
  };
  await Property.collection.insertOne(doc);
  return doc._id;
};

test('editing one field of an old listing keeps the others', async () => {
  const id = await oldProperty();
  const property = await Property.findById(id);
  property.price = 25000;
  await property.save();

  const raw = await rawDocument(Property, id);
  assert.equal(raw.title, 'Lake view flat');
  assert.equal(raw.location, 'Dhaka');
  assert.deepEqual(raw.coordinates, { latitude: 23.7, longitude: 90.4 });
  assert.equal(raw.price, undefined, 'the encrypted field loses its plain copy');
  assert.equal((await Property.findById(id)).getDecryptedData().price, 25000);
});

test('coordinates stay until both values are encrypted', async () => {
  const id = await oldProperty();
  const property = await Property.findById(id);
  property.latitude = 24;
  await property.save();
  assert.equal((await rawDocument(Property, id)).coordinates.longitude, 90.4);

  property.longitude = 91;
  await property.save();
  assert.equal((await rawDocument(Property, id)).coordinates, undefined);
});

test('saving an old user keeps the fields that are not encrypted yet', async () => {
  const _id = new mongoose.Types.ObjectId();
  await User.collection.insertOne({
    _id, name: 'Old Tenant', email: 'old@example.com', phone: '+15550001', password: 'x', role: 'tenant', isActive: true
  });
  const user = await User.findById(_id);
  user.phone = '+15550002';
  await user.save();

  const raw = await rawDocument(User, _id);
  assert.equal(raw.name, 'Old Tenant');
  assert.equal(raw.email, 'old@example.com');
  assert.equal(raw.phone, undefined);
  assert.equal((await User.findById(_id)).getDecryptedData().phone, '+15550002');
});

test('a new record never leaves plain text in the database', async () => {
  const property = await Property.create({ owner: new mongoose.Types.ObjectId(), title: 'New flat', location: 'Sylhet', price: 5, coordinates: { latitude: 1, longitude: 2 } });
  const raw = await rawDocument(Property, property._id);
  for (const field of ['title', 'location', 'price', 'latitude', 'longitude', 'coordinates']) {
    assert.equal(raw[field], undefined, field);
  }
});
