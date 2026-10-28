
import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI?.trim();
    const databaseName = process.env.MONGO_DATABASE?.trim();

    if (!mongoUri) {
      throw new Error('MONGO_URI is not defined');
    }

    if (!databaseName) {
      throw new Error('MONGO_DATABASE is not defined');
    }

    const conn = await mongoose.connect(mongoUri, {
      dbName: databaseName,
      serverSelectionTimeoutMS: 5000,
    });

    console.log(`MongoDB Connected: ${conn.connection.host}`);
    console.log(`Database Name: ${conn.connection.name}`);

    return conn;
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    throw error;
  }
};

export default connectDB;
