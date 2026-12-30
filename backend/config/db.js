import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
};

/**
 * Build missing indexes and return a message for each one that failed. A unique
 * index cannot be built while the data already holds duplicates. The app still
 * works without it, but two identical requests at once can then both succeed.
 */
export const createIndexes = async () => {
  const problems = [];
  for (const model of Object.values(mongoose.models)) {
    try {
      await model.createIndexes();
    } catch (error) {
      const reason = error.code === 11000 ? `existing duplicate records: ${JSON.stringify(error.keyValue || error.message)}` : error.message;
      problems.push(`${model.modelName}: ${reason}`);
    }
  }
  return problems;
};

export default connectDB;
