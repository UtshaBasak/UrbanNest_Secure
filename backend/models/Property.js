import mongoose from 'mongoose';
import { encryptField, decryptField } from '../crypto/fieldCrypto.js';
import { getDataKey } from '../crypto/keyManager.js';
import { randomString } from '../crypto/random.js';
import { wipeEncryptedPlaintext } from '../utils/plaintext.js';

// Function to generate unique 8-character alphanumeric ID
const generateUniquePropertyId = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return randomString(8, chars);
};

const propertySchema = new mongoose.Schema({
  propertyId: {
    type: String,
    unique: true,
    default: generateUniquePropertyId
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // ── Plaintext fields (transient — wiped after encryption) ──────────────────
  // These exist in Mongoose only long enough for the pre('save') hook to run.
  title: {
    type: String,
    trim: true,
    select: false
  },
  description: {
    type: String,
    select: false
  },
  location: {
    type: String,
    select: false
  },
  latitude: {
    type: Number,
    select: false
  },
  longitude: {
    type: Number,
    select: false
  },

  // ── Encrypted PII fields (the only data persisted in MongoDB) ──────────────
  titleEncrypted:       { type: String, default: '' },
  descriptionEncrypted: { type: String, default: '' },
  locationEncrypted:    { type: String, default: '' },
  latitudeEncrypted:    { type: String, default: '' },
  longitudeEncrypted:   { type: String, default: '' },
  priceEncrypted:       { type: String, default: '' },
  bedroomsEncrypted:    { type: String, default: '' },
  bathroomsEncrypted:   { type: String, default: '' },
  areaEncrypted:        { type: String, default: '' },
  sizeEncrypted:        { type: String, default: '' },
  propertyTypeEncrypted:{ type: String, default: '' },
  typeEncrypted:        { type: String, default: '' },
  amenitiesEncrypted:   { type: String, default: '' }, // JSON stringified array

  // Flag indicating this document has been encrypted
  isEncrypted: { type: Boolean, default: false },

  coordinates: {
    latitude: { type: Number, select: false },
    longitude: { type: Number, select: false }
  },
  price: {
    type: Number,
    min: 0,
    select: false
  },
  bedrooms: {
    type: Number,
    select: false
  },
  bathrooms: {
    type: Number,
    select: false
  },
  area: {
    type: Number,
    min: 0,
    select: false
  },
  // Frontend uses `size` as well; keep both for compatibility
  size: {
    type: Number,
    min: 0,
    select: false
  },
  propertyType: {
    type: String,
    enum: ['apartment', 'house', 'condo', 'villa', 'studio'],
    select: false
  },
  // Frontend uses `type` field; keep a relaxed enum
  type: {
    type: String,
    enum: ['Apartment', 'House', 'Shop', 'Commercial Space', 'Land'],
    select: false
  },
  images: [{
    type: String
  }],
  amenities: [{
    type: String
  }],
  availabilityStatus: {
    type: String,
    enum: ['Available', 'Booked', 'Not Available', 'Under Construction', 'Pre-booking Available'],
    default: 'Available'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  // True when the app set "Booked" for a stay, false when the owner chose the
  // status. Missing on listings from before this was recorded.
  bookedBySystem: Boolean,
  // Held for a moment while a booking is being decided (utils/bookings.js)
  bookingLock: {
    type: { token: String, expiresAt: Date },
    default: undefined,
    select: false
  }
}, {
  timestamps: true
});

// ─── Pre-save: encryption of property data ──────────────────────────────
propertySchema.pre('save', async function () {
  // Detect if any encryptable field was modified
  const encryptableFields = ['title', 'description', 'location', 'latitude', 'longitude',
    'price', 'bedrooms', 'bathrooms', 'area', 'size', 'propertyType', 'type', 'amenities'];

  const anyChanged = encryptableFields.some(f => this.isModified(f));
  if (!anyChanged) return;

  try {
    getDataKey();
  } catch (e) {
    throw new Error('Encryption keys unavailable; cannot save property data at this time');
  }

  try {
    if (this.isModified('title') && this.title != null) {
      this.titleEncrypted = encryptField(String(this.title));
      this.title = undefined;
    }
    if (this.isModified('description') && this.description != null) {
      this.descriptionEncrypted = encryptField(String(this.description));
      this.description = undefined;
    }
    if (this.isModified('location') && this.location != null) {
      this.locationEncrypted = encryptField(String(this.location));
      this.location = undefined;
    }
    if ((this.isModified('latitude') && this.latitude != null) || (this.isModified('coordinates.latitude') && this.coordinates?.latitude != null)) {
      const lat = this.latitude != null ? this.latitude : this.coordinates.latitude;
      this.latitudeEncrypted = encryptField(String(lat));
      this.latitude = undefined;
      if (this.coordinates) this.coordinates.latitude = undefined;
    }
    if ((this.isModified('longitude') && this.longitude != null) || (this.isModified('coordinates.longitude') && this.coordinates?.longitude != null)) {
      const lng = this.longitude != null ? this.longitude : this.coordinates.longitude;
      this.longitudeEncrypted = encryptField(String(lng));
      this.longitude = undefined;
      if (this.coordinates) this.coordinates.longitude = undefined;
    }
    if (this.isModified('price') && this.price != null) {
      this.priceEncrypted = encryptField(String(this.price));
      this.price = undefined;
    }
    if (this.isModified('bedrooms') && this.bedrooms != null) {
      this.bedroomsEncrypted = encryptField(String(this.bedrooms));
      this.bedrooms = undefined;
    }
    if (this.isModified('bathrooms') && this.bathrooms != null) {
      this.bathroomsEncrypted = encryptField(String(this.bathrooms));
      this.bathrooms = undefined;
    }
    if (this.isModified('area') && this.area != null) {
      this.areaEncrypted = encryptField(String(this.area));
      this.area = undefined;
    }
    if (this.isModified('size') && this.size != null) {
      this.sizeEncrypted = encryptField(String(this.size));
      this.size = undefined;
    }
    if (this.isModified('propertyType') && this.propertyType != null) {
      this.propertyTypeEncrypted = encryptField(String(this.propertyType));
      this.propertyType = undefined;
    }
    if (this.isModified('type') && this.type != null) {
      this.typeEncrypted = encryptField(String(this.type));
      this.type = undefined;
    }
    if (this.isModified('amenities') && this.amenities && this.amenities.length > 0) {
      this.amenitiesEncrypted = encryptField(JSON.stringify(this.amenities));
      // Keep amenities array empty in DB — the encrypted blob has the real data
      this.amenities = [];
    } else if (this.isModified('amenities')) {
      this.amenitiesEncrypted = '';
    }

    // A field set to null was cleared, so its encrypted copy has to go as well
    for (const field of encryptableFields) {
      if (this.isModified(field) && this[field] === null) {
        this[`${field}Encrypted`] = '';
        this[field] = undefined;
      }
    }

    this.isEncrypted = true;
  } catch (err) {
    console.error('[Property] Encryption error during save:', err.message);
    throw err;
  }
});

// ─── Post-save: Wipe plaintext from MongoDB immediately ─────────────────────
// A field that was never encrypted (old records) is left for the migration.
propertySchema.post('save', async function () {
  try {
    await wipeEncryptedPlaintext(
      this.constructor.collection,
      this._id,
      ['title', 'description', 'location', 'latitude', 'longitude', 'price', 'bedrooms',
        'bathrooms', 'area', 'size', 'propertyType', 'type'],
      { coordinates: ['latitude', 'longitude'] }
    );
  } catch (err) {
    console.error('[Property] Failed to wipe plaintext after save:', err.message);
  }
});

// ─── Instance method: decrypt all encrypted fields ──────────────────────────
propertySchema.methods.getDecryptedData = function () {
  const obj = this.toObject();

  // If owner is populated, ensure it is decrypted by calling its own toJSON/getDecryptedData
  if (this.owner && typeof this.owner.toJSON === 'function') {
    obj.owner = this.owner.toJSON();
  }
  if (this.isEncrypted) {
    try {
      if (this.titleEncrypted)       obj.title       = decryptField(this.titleEncrypted);
      if (this.descriptionEncrypted) obj.description = decryptField(this.descriptionEncrypted);
      if (this.locationEncrypted)    obj.location    = decryptField(this.locationEncrypted);
      if (this.latitudeEncrypted) {
        const val = decryptField(this.latitudeEncrypted);
        obj.latitude = parseFloat(val);
        if (!obj.coordinates) obj.coordinates = {};
        obj.coordinates.latitude = obj.latitude;
      }
      if (this.longitudeEncrypted) {
        const val = decryptField(this.longitudeEncrypted);
        obj.longitude = parseFloat(val);
        if (!obj.coordinates) obj.coordinates = {};
        obj.coordinates.longitude = obj.longitude;
      }
      if (this.priceEncrypted) {
        obj.price = parseFloat(decryptField(this.priceEncrypted));
      }
      if (this.bedroomsEncrypted) {
        obj.bedrooms = parseInt(decryptField(this.bedroomsEncrypted), 10);
      }
      if (this.bathroomsEncrypted) {
        obj.bathrooms = parseInt(decryptField(this.bathroomsEncrypted), 10);
      }
      if (this.areaEncrypted) {
        obj.area = parseFloat(decryptField(this.areaEncrypted));
      }
      if (this.sizeEncrypted) {
        obj.size = parseFloat(decryptField(this.sizeEncrypted));
      }
      if (this.propertyTypeEncrypted) {
        obj.propertyType = decryptField(this.propertyTypeEncrypted);
      }
      if (this.typeEncrypted) {
        obj.type = decryptField(this.typeEncrypted);
      }
      if (this.amenitiesEncrypted) {
        try {
          obj.amenities = JSON.parse(decryptField(this.amenitiesEncrypted));
        } catch { obj.amenities = []; }
      }
    } catch (e) {
      console.error('[Property] Decryption error:', e.message);
    }
  }
  delete obj.bookedBySystem;
  // Strip encrypted blobs from response
  delete obj.titleEncrypted;
  delete obj.descriptionEncrypted;
  delete obj.locationEncrypted;
  delete obj.latitudeEncrypted;
  delete obj.longitudeEncrypted;
  delete obj.priceEncrypted;
  delete obj.bedroomsEncrypted;
  delete obj.bathroomsEncrypted;
  delete obj.areaEncrypted;
  delete obj.sizeEncrypted;
  delete obj.propertyTypeEncrypted;
  delete obj.typeEncrypted;
  delete obj.amenitiesEncrypted;
  return obj;
};

/**
 * toJSON — automatically decrypts property data so that every JSON response
 * (including nested populate results) returns readable values.
 */
propertySchema.methods.toJSON = function () {
  return this.getDecryptedData();
};

// Index for geospatial queries
propertySchema.index({ 'coordinates.latitude': 1, 'coordinates.longitude': 1 });
propertySchema.index({ availabilityStatus: 1 });

propertySchema.index({ isActive: 1, createdAt: -1, _id: -1 });
propertySchema.index({ owner: 1, isActive: 1, createdAt: -1, _id: -1 });

// For lists of bookings and reviews: the text and only the cover image, because
// uploaded images are stored in the record and can be large
export const PROPERTY_SUMMARY = {
  titleEncrypted: 1, locationEncrypted: 1, priceEncrypted: 1, owner: 1, isEncrypted: 1, images: { $slice: 1 }
};

export default mongoose.model('Property', propertySchema);