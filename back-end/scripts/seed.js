const path = require("node:path");
const mongoose = require("mongoose");
const { buildSeed } = require("./seedData");
const User = require("../models/User");
const City = require("../models/city");
const List = require("../models/list");
const Friendship = require("../models/friendship");
const FriendRequest = require("../models/friendRequest");
const ListInvite = require("../models/listInvite");
const Vote = require("../models/vote");

async function seedDatabase(connection) {
  if (connection.db.databaseName !== "later") {
    throw new Error("Only the later database can be seeded.");
  }
  const documents = await buildSeed();
  const models = new Map([City, List, ListInvite, Friendship, FriendRequest, Vote].map((model) => {
    const boundModel = connection.models[model.modelName] || connection.model(model.modelName, model.schema);
    return [model.collection.collectionName, boundModel];
  }));
  for (const model of models.values()) await model.createIndexes();
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      for (const [name, rows] of Object.entries(documents)) {
        const collection = connection.db.collection(name);
        await collection.deleteMany({}, { session });
        if (rows.length) {
          const target = models.get(name) || collection;
          await target.insertMany(rows, { session });
        }
      }
    });
  } finally {
    await session.endSession();
  }
}

async function main() {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Set MONGODB_URI in back-end/.env.");
  let connection;
  try {
    connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10000 });
    await connection.asPromise();
    await seedDatabase(connection);
    await connection.model("User", User.schema).createIndexes();
    console.log("Seeded the later database with demo data.");
  } finally {
    if (connection) await connection.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    // Driver errors can include credentials, hostnames or document contents.
    const safeErrors = ["Only the later database can be seeded.", "Set MONGODB_URI in back-end/.env."];
    console.error(safeErrors.includes(error.message) ? error.message : "Seed failed. Check the database connection, permissions and fixture data.");
    process.exitCode = 1;
  });
}

module.exports = { seedDatabase };
