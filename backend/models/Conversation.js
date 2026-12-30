import mongoose from 'mongoose';

const ConversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      }
    ],
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      default: null
    },
    // The same for both participants and the listing, whoever starts the chat.
    // Missing on conversations from before it was added.
    uniqueKey: { type: String },
    lastMessage: {
      type: String,
      trim: true,
      default: ''
    },
    // ECC key pair for encrypting/decrypting messages in this conversation.
    // Generated once on first message send; persisted for the conversation lifetime.
    eccPublicKey: {
      type: Object,    // { x: string, y: string }
      default: null
    },
    eccPrivateKey: {
      type: String,    // BigInt string — the scalar private key
      default: null
    }
  },
  {
    timestamps: true,
    // Never serialize the conversation key pair or the lookup key
    toJSON: {
      transform: (doc, ret) => {
        delete ret.eccPrivateKey;
        delete ret.eccPublicKey;
        delete ret.uniqueKey;
        return ret;
      }
    }
  }
);

ConversationSchema.index({ participants: 1, property: 1 });
// A unique index on `participants` itself would allow each user only one chat
ConversationSchema.index(
  { uniqueKey: 1 },
  { unique: true, partialFilterExpression: { uniqueKey: { $type: 'string' } } }
);

export const conversationKey = (participantIds, propertyId) =>
  [...participantIds.map(String).sort(), propertyId ? String(propertyId) : 'none'].join(':');

export default mongoose.model('Conversation', ConversationSchema);
