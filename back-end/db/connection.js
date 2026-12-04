const mongoose = require("mongoose");

async function connectDatabase(uri) {
  if (!uri?.trim()) {
    throw new Error("MONGODB_URI is missing. Set it in back-end/.env.");
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch {
    // A driver error may include the URI. Log only this actionable message.
    throw new Error("MongoDB connection failed. Check the URI, credentials, and Atlas network access.");
  }
}

module.exports = { connectDatabase };
