const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

let memoryServer = null;

/**
 * Connect to MongoDB using MONGO_URI.
 * In development, if no external mongod is running and USE_MEMORY_DB_FALLBACK !== 'false',
 * falls back to an embedded persistent MongoDB instance via mongodb-memory-server.
 */
async function connectDB() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ridenow';
  const allowFallback =
    process.env.NODE_ENV !== 'production' &&
    process.env.USE_MEMORY_DB_FALLBACK !== 'false';

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: allowFallback ? 2500 : 10000,
    });
    console.log(`[DB] Connected to MongoDB at ${mongoUri}`);
    return { mode: 'external', uri: mongoUri };
  } catch (err) {
    if (!allowFallback) {
      console.error('[DB] MongoDB connection failed:', err.message);
      throw err;
    }

    console.warn(
      `[DB] Local MongoDB not reachable (${err.message}). Starting embedded development MongoDB fallback...`
    );

    const { MongoMemoryServer } = require('mongodb-memory-server');
    const dbPath = path.join(__dirname, '..', '.mongodb-data');
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(dbPath, { recursive: true });
    }

    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'ridenow',
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });

    const memUri = memoryServer.getUri('ridenow');
    await mongoose.connect(memUri);
    console.log(`[DB] Connected to embedded development MongoDB at ${memUri} (data dir: ${dbPath})`);
    return { mode: 'memory-fallback', uri: memUri };
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
