import '../../config/env.js';
import mongoose from 'mongoose';
import Property from '../../models/Property.js';
import { initializeAllKeys } from '../../crypto/keyManager.js';
import connectDB from '../../config/db.js';

// Plain-text fields and the encrypted field that replaces each of them
const FIELDS = {
  ...Object.fromEntries(
    ['title', 'description', 'location', 'latitude', 'longitude', 'price', 'bedrooms',
      'bathrooms', 'area', 'size', 'propertyType', 'type'].map((field) => [field, `${field}Encrypted`])
  ),
  'coordinates.latitude': 'latitudeEncrypted',
  'coordinates.longitude': 'longitudeEncrypted'
};

const hasPlaintext = {
  $or: [
    ...Object.keys(FIELDS).map((field) => ({ [field]: { $exists: true, $ne: null } })),
    { 'amenities.0': { $exists: true } }
  ]
};

const migrateProperties = async () => {
  try {
    await connectDB();
    await initializeAllKeys();

    console.log('Starting property encryption migration...');

    // Look for the plain text itself, not for the isEncrypted flag: a listing
    // that was edited after encryption was added is only partly encrypted.
    // The raw collection is used because a wrongly typed old value must be
    // found too. Hidden fields then have to be selected by name.
    const ids = await Property.collection.distinct('_id', hasPlaintext);
    const properties = await Property.find({ _id: { $in: ids } })
      .select(Object.keys(FIELDS).map((field) => `+${field}`).join(' '));

    console.log(`Found ${properties.length} properties to migrate.`);

    let successCount = 0;
    let errorCount = 0;

    for (const property of properties) {
      try {
        console.log(`Migrating property ${property._id}...`);
        
        // Marking a field as changed is what makes the pre('save') hook encrypt
        // it. A field that is already encrypted keeps its newer value.
        for (const [field, encryptedField] of Object.entries(FIELDS)) {
          if (property.get(field) != null && !property[encryptedField]) property.markModified(field);
        }
        if (property.amenities.length > 0) property.markModified('amenities');

        // Add a flag to bypass any validations if necessary
        await property.save({ validateBeforeSave: false });
        // Anything still in plain text could not be encrypted (e.g. a bad value)
        if (await Property.collection.findOne({ $and: [{ _id: property._id }, hasPlaintext] })) {
          throw new Error('Some fields could not be encrypted and were left unchanged');
        }
        successCount++;
        console.log(`Successfully migrated property ${property._id}`);
      } catch (err) {
        console.error(`Failed to migrate property ${property._id}:`, err);
        errorCount++;
      }
    }

    console.log('--- Migration Summary ---');
    console.log(`Total properties processed: ${properties.length}`);
    console.log(`Successfully encrypted: ${successCount}`);
    console.log(`Failed: ${errorCount}`);
    
    process.exit(errorCount > 0 ? 1 : 0);
  } catch (error) {
    console.error('Migration script failed:', error);
    process.exit(1);
  }
};

void migrateProperties();
