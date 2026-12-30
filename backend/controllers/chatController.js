import mongoose from 'mongoose';
import Conversation, { conversationKey } from '../models/Conversation.js';
import Message from '../models/Message.js';
import Property from '../models/Property.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { generateECCKeyPair } from '../crypto/ecc.js';
import { encryptMessage } from '../crypto/eccMessageCrypto.js';
import { cachedDecrypt as rsaDecrypt, cachedDecryptMessage as decryptMessage } from '../crypto/decryptCache.js';
import { getPrivateKey, getPublicKey } from '../crypto/keyManager.js';
import { encrypt as rsaEncrypt } from '../crypto/rsa.js';
import { isValidId, isDuplicateError } from '../utils/validation.js';
import { mapWithoutBlocking } from '../utils/mapWithoutBlocking.js';

// Conversation private keys are stored RSA-encrypted ("rsa:<ciphertext>"), so a
// copy of this collection alone cannot decrypt messages. A copy of the whole
// database can, because the RSA keys are stored there too (see the README).
// Older conversations stored the scalar in plaintext; those are still readable
// and get wrapped on next send.
const WRAPPED_PREFIX = 'rsa:';

function wrapPrivateKey(scalar) {
  return WRAPPED_PREFIX + rsaEncrypt(String(scalar), getPublicKey('user-data'));
}

function getConversationPrivateKey(conversation) {
  const stored = conversation.eccPrivateKey;
  if (!stored) return null;
  if (stored.startsWith(WRAPPED_PREFIX)) {
    return rsaDecrypt(stored.slice(WRAPPED_PREFIX.length), getPrivateKey('user-data'));
  }
  return stored;
}

// The chat page shows no photos, and it reloads every few seconds
const PARTICIPANT_FIELDS = 'nameEncrypted role isEncrypted';

const normalizeIds = (ids) => ids.map((id) => String(id));

// ─── Ensure a conversation has an ECC key pair ────────────────────────────────
// Called before encrypting the first message in a conversation.
// If no key pair exists yet, generates one and persists it.
// Both updates only apply while the stored key is still the one we read, so two
// first messages sent together cannot replace each other's key.
async function ensureConversationECCKeys(conversation) {
  const stored = conversation.eccPrivateKey;
  if (conversation.eccPublicKey && stored) {
    // Wrap a legacy plaintext key the first time we touch the conversation
    if (!stored.startsWith(WRAPPED_PREFIX)) {
      await Conversation.updateOne({ _id: conversation._id, eccPrivateKey: stored }, { eccPrivateKey: wrapPrivateKey(stored) });
    }
    return conversation; // already has keys
  }
  const pair = generateECCKeyPair();
  await Conversation.updateOne(
    { _id: conversation._id, eccPrivateKey: null },
    { eccPublicKey: pair.publicKey, eccPrivateKey: wrapPrivateKey(pair.privateKey) } // public key: { x: string, y: string }
  );
  // Use whichever key was stored first
  return Conversation.findById(conversation._id);
}

// ─── createConversation ───────────────────────────────────────────────────────
export const createConversation = async (req, res) => {
  try {
    const { participantIds, propertyId } = req.body;
    if (!Array.isArray(participantIds) || participantIds.length !== 2) {
      return res.status(400).json({ message: 'participantIds must be an array of two user IDs' });
    }

    if (!participantIds.every(isValidId) || (propertyId && !isValidId(propertyId))) {
      return res.status(400).json({ message: 'Invalid participant or property id' });
    }
    const normalizedParticipantIds = [...new Set(normalizeIds(participantIds))];
    if (normalizedParticipantIds.length !== 2) {
      return res.status(400).json({ message: 'participantIds must include two distinct users' });
    }

    const currentUserId = String(req.user._id);
    if (!normalizedParticipantIds.includes(currentUserId)) {
      return res.status(403).json({ message: 'You must be a participant in the conversation' });
    }

    let property = null;
    if (propertyId) {
      property = await Property.findOne({ _id: { $eq: propertyId } }).select('_id owner');
      if (!property) {
        return res.status(404).json({ message: 'Property not found' });
      }
      if (!normalizedParticipantIds.includes(String(property.owner))) {
        return res.status(400).json({ message: 'Property owner must be included in participantIds' });
      }
    }

    const foundUsers = await User.find({ _id: { $in: normalizedParticipantIds }, isActive: true }).select('_id');
    if (foundUsers.length !== 2) {
      return res.status(404).json({ message: 'One or more participants could not be found' });
    }

    // Both users must be participants (equality on an array field = "contains")
    const existingConversation = await Conversation.findOne({
      $and: normalizedParticipantIds.map((pid) => ({ participants: { $eq: pid } })),
      property: { $eq: propertyId || null }
    });

    if (existingConversation) {
      return res.json({ data: { conversation: existingConversation } });
    }

    const uniqueKey = conversationKey(normalizedParticipantIds, propertyId);
    let conversation;
    try {
      conversation = await Conversation.create({
        participants: normalizedParticipantIds,
        property: propertyId || null,
        uniqueKey
      });
    } catch (error) {
      // Another request has just created it: use that one
      if (!isDuplicateError(error)) throw error;
      return res.json({ data: { conversation: await Conversation.findOne({ uniqueKey }) } });
    }

    res.status(201).json({ data: { conversation } });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ message: 'Server error while creating conversation' });
  }
};

// ─── getMyConversations ───────────────────────────────────────────────────────
export const getMyConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({ participants: req.user._id })
      .sort({ updatedAt: -1 })
      .populate('participants', PARTICIPANT_FIELDS)
      .populate('property', 'titleEncrypted isEncrypted');

    const conversationsWithUnread = await Promise.all(conversations.map(async (conversation) => {
      const unreadCount = await Message.countDocuments({
        conversation: conversation._id,
        sender: { $ne: req.user._id },
        read: false
      });
      const participants = conversation.participants || [];
      const otherParticipant = participants.find(
        (participant) => String(participant._id) !== String(req.user._id)
      );
      // Capture eccPrivateKey BEFORE calling toJSON() (which strips it)
      let eccPrivKey = null;
      try {
        eccPrivKey = getConversationPrivateKey(conversation);
      } catch (e) {
        console.error('[Chat] Could not unwrap conversation key:', e.message);
      }
      // Strip ECC keys from the response — never expose private key to frontend
      const convObj = conversation.toJSON();
      delete convObj.eccPrivateKey;
      delete convObj.eccPublicKey;

      // Decrypt property title (it's now encrypted in DB)
      if (convObj.property) {
        // toJSON() already decrypts but property might not have full Mongoose doc
        // The populate + toJSON on the conversation already handles it
        // If title is still null/missing, it means decryption happened at toJSON level
      }

      // Decrypt lastMessage — old records may have been stored as an ECIES envelope
      // or as a base64 RSA envelope. New records (from this version) are plaintext.
      if (convObj.lastMessage) {
        let decrypted = null;
        // Attempt 1: ECIES envelope — JSON string starting with '{'
        if (convObj.lastMessage.startsWith('{')) {
          try {
            const envelope = JSON.parse(convObj.lastMessage);
            if (envelope.ciphertext && envelope.ephemeralPublicKey && eccPrivKey) {
              decrypted = decryptMessage(envelope, eccPrivKey);
            }
          } catch (e) {
            console.error('[Chat] lastMessage ECIES decrypt failed:', e.message);
          }
        }
        // Attempt 2: RSA/AES hybrid envelope — base64 string (starts with 'ey')
        if (decrypted === null && /^ey[A-Za-z0-9+/]{20,}={0,2}$/.test(convObj.lastMessage)) {
          try {
            const payload = JSON.parse(Buffer.from(convObj.lastMessage, 'base64').toString('utf8'));
            // Only proceed if it looks like our RSA-hybrid format
            if (payload && payload.iv && payload.key && payload.data) {
              // This old format is no longer supported, so only say that it is encrypted
              decrypted = '[Encrypted message]';
            }
          } catch (e) {
            // not an RSA envelope
          }
        }
        // If decrypted is still null, keep the original value only if it's short/readable
        // Otherwise, replace with a safe placeholder
        if (decrypted !== null) {
          convObj.lastMessage = String(decrypted);
        } else if (convObj.lastMessage.length > 60 || /^[A-Za-z0-9+/]{30,}={0,2}$/.test(convObj.lastMessage)) {
          convObj.lastMessage = '[Encrypted message]';
        }
      }

      return { ...convObj, otherParticipant, unreadCount };
    }));

    res.json({ data: { conversations: conversationsWithUnread } });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ message: 'Server error while fetching conversations' });
  }
};

// ─── getConversationMessages ──────────────────────────────────────────────────
// Fetches all messages and DECRYPTS them server-side before returning.
// The frontend always receives plaintext — decryption is done here using ecc.js.
export const getConversationMessages = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }

    const conversation = await Conversation.findOne({ _id: id, participants: req.user._id })
      .populate('participants', PARTICIPANT_FIELDS)
      .populate('property', 'titleEncrypted isEncrypted');

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    const rawMessages = await Message.find({ conversation: conversation._id })
      .sort({ createdAt: 1 })
      .populate('sender', PARTICIPANT_FIELDS);

    // Decrypt each encrypted message using the conversation's ECC private key
    let conversationKey = null;
    try {
      conversationKey = getConversationPrivateKey(conversation);
    } catch (e) {
      console.error('[Chat] Could not unwrap conversation key:', e.message);
    }
    const messages = await mapWithoutBlocking(rawMessages, (msg) => {
      const msgObj = msg.toJSON();

      if (msgObj.isEncrypted && msgObj.encryptedEnvelope) {
        if (!conversationKey) {
          // Should never happen — private key always stored with envelope
          msgObj.text = '[decryption key unavailable]';
          return msgObj;
        }
        try {
          // DECRYPT using from-scratch ECC (ecc.js + sha512.js + aesGcm.js)
          msgObj.text = decryptMessage(msgObj.encryptedEnvelope, conversationKey);
        } catch (err) {
          console.error('[Chat] Decryption failed for message', msgObj._id, err.message);
          msgObj.text = '[decryption failed]';
        }
        // Remove the raw envelope from the response — frontend only needs plaintext
        delete msgObj.encryptedEnvelope;
      }

      return msgObj;
    });

    // Strip ECC keys from conversation before sending to frontend
    const convObj = conversation.toJSON();
    delete convObj.eccPrivateKey;
    delete convObj.eccPublicKey;

    // Compute otherParticipant so the frontend can show the name in the header
    const participants = convObj.participants || [];
    const otherParticipant = participants.find(
      (p) => String(p._id) !== String(req.user._id)
    ) || null;
    convObj.otherParticipant = otherParticipant;

    // Property title is auto-decrypted by toJSON()
    // No need for manual ciphertext detection

    res.json({ data: { conversation: convObj, messages } });
  } catch (error) {
    console.error('Get conversation messages error:', error);
    res.status(500).json({ message: 'Server error while fetching messages' });
  }
};

// ─── sendMessage ──────────────────────────────────────────────────────────────
// Receives plaintext from frontend, ENCRYPTS it using ECC before storing in MongoDB.
export const sendMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ message: 'Message text is required' });
    }
    if (text.trim().length > 2000) {
      return res.status(400).json({ message: 'Message cannot exceed 2000 characters' });
    }

    let conversation = await Conversation.findOne({ _id: id, participants: req.user._id });
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // Ensure this conversation has an ECC key pair (lazy generation on first message)
    conversation = await ensureConversationECCKeys(conversation);

    // ENCRYPT the plaintext using ECIES (ecc.js + sha512.js)
    // encryptMessage generates a fresh ephemeral ECC pair for this message
    const envelope = encryptMessage(text.trim(), conversation.eccPublicKey);
    // envelope = { ephemeralPublicKey: {x,y}, iv, ciphertext, authTag }
    // — all hex strings, safe for MongoDB

    const message = await Message.create({
      conversation: conversation._id,
      sender: req.user._id,
      text: '[encrypted]',          // placeholder — actual content is in encryptedEnvelope
      encryptedEnvelope: envelope,  // ECC-ECIES encrypted envelope stored in DB
      isEncrypted: true,
      read: false
    });

    // The lastMessage preview is the same text, so store the same envelope
    // instead of repeating the slow encryption
    conversation.lastMessage = JSON.stringify(envelope);
    await conversation.save();

    const recipientId = conversation.participants.find(
      (participantId) => String(participantId) !== String(req.user._id)
    );

    const senderDecrypted = req.user.getDecryptedData();
    const alreadyNotified = recipientId && await Notification.exists({
      user: recipientId,
      read: false,
      'meta.conversationId': conversation._id
    });
    if (recipientId && !alreadyNotified) {
      await Notification.create({
        user: recipientId,
        title: 'New message',
        message: `${senderDecrypted.name} sent you a message.`,
        link: `/chat?conversationId=${conversation._id}`,
        meta: { conversationId: conversation._id }
      });
    }

    await message.populate('sender', PARTICIPANT_FIELDS);

    // Return the message with the PLAINTEXT (not the envelope) so the sender
    // sees their own message immediately without an extra decrypt round-trip.
    const responseMsg = message.toJSON();
    responseMsg.text = text.trim();      // sender sees their own plaintext in UI
    delete responseMsg.encryptedEnvelope; // never expose raw envelope to frontend

    res.status(201).json({ data: { message: responseMsg } });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ message: 'Server error while sending message' });
  }
};

// ─── markConversationRead ─────────────────────────────────────────────────────
export const markConversationRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }

    const conversation = await Conversation.findOne({ _id: id, participants: req.user._id });
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    await Message.updateMany(
      {
        conversation: conversation._id,
        sender: { $ne: req.user._id },
        read: false
      },
      { read: true }
    );

    res.json({ data: { success: true } });
  } catch (error) {
    console.error('Mark conversation read error:', error);
    res.status(500).json({ message: 'Server error while updating messages' });
  }
};

// ─── deleteConversation ───────────────────────────────────────────────────────
export const deleteConversation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }

    const conversation = await Conversation.findOne({ _id: id, participants: req.user._id });
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found or you are not a participant' });
    }

    // Delete all messages in this conversation
    await Message.deleteMany({ conversation: id });

    // Delete the conversation itself
    await Conversation.findByIdAndDelete(id);

    res.json({ data: { success: true, message: 'Conversation deleted successfully' } });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({ message: 'Server error while deleting conversation' });
  }
};
