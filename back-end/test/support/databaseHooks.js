const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { resolve } = require("node:path");

require("dotenv").config({ path: resolve(__dirname, "../../.env"), quiet: true });

const lockCollection = "__mocha_lock";
const owner = randomUUID();
const leaseMs = 5 * 60 * 1000;
let testUri;
let leaseClient;
let ownsLock = false;
let heartbeat;
let renewalError;

function checkTestUri(uri) {
  if (!uri) throw new Error("Set MONGODB_URI_TEST to the later-test database.");
  let name;
  try {
    name = new mongoose.mongo.MongoClient(uri).db().databaseName;
  } catch {
    throw new Error("MONGODB_URI_TEST is not a valid MongoDB URI.");
  }
  if (name !== "later-test") throw new Error("MONGODB_URI_TEST must select later-test.");
}

function testDb() {
  const db = mongoose.connection.db;
  if (db?.databaseName !== "later-test") throw new Error("Expected a connection to later-test.");
  return db;
}

async function acquireLock() {
  const now = new Date();
  try {
    // The unique _id prevents a simultaneous run from overwriting a live lease.
    await leaseClient.db().collection(lockCollection).updateOne(
      { _id: "run", expiresAt: { $lte: now } },
      { $set: { owner, expiresAt: new Date(now.getTime() + leaseMs) } },
      { upsert: true }
    );
  } catch (error) {
    if (error.code === 11000) throw new Error("Another Mocha run is using later-test. Retry after it finishes.");
    throw error;
  }
  ownsLock = true;
}

async function renewLock() {
  const result = await leaseClient.db().collection(lockCollection).updateOne(
    { _id: "run", owner },
    { $set: { expiresAt: new Date(Date.now() + leaseMs) } }
  );
  if (!result.matchedCount) throw new Error("Lost the later-test lease.");
}

async function clearCollections() {
  if (renewalError) throw renewalError;
  // A route suite can close the shared Mongoose connection in its own teardown.
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 10000 });
  await renewLock();
  const db = testDb();
  const collections = await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray();
  for (const { name } of collections) {
    if (name !== lockCollection && !name.startsWith("system.")) {
      await db.collection(name).deleteMany({});
    }
  }
}

exports.mochaHooks = {
  async beforeAll() {
    this.timeout(30000);
    renewalError = undefined;
    testUri = process.env.MONGODB_URI_TEST;
    checkTestUri(testUri);
    // Keep ownership of the run independent of the application's connection.
    leaseClient = new mongoose.mongo.MongoClient(testUri, { serverSelectionTimeoutMS: 10000 });
    await leaseClient.connect();
    await acquireLock();
    heartbeat = setInterval(() => {
      renewLock().catch((err) => { renewalError = err; });
    }, leaseMs / 3);
    heartbeat.unref();
    await clearCollections();
    // Install cleanup after each outer suite's own teardown, preserving before() fixtures in nested suites.
    for (const suite of this.test.parent.suites) {
      suite.afterAll("clear later-test collections", async function () {
        this.timeout(30000);
        await clearCollections();
      });
    }
  },

  async afterAll() {
    this.timeout(30000);
    clearInterval(heartbeat);
    try {
      if (ownsLock) await leaseClient.db().collection(lockCollection).deleteOne({ _id: "run", owner });
    } finally {
      await Promise.all([mongoose.disconnect(), leaseClient?.close()]);
      ownsLock = false;
    }
  },
};

exports.checkTestUri = checkTestUri;
exports.testDb = testDb;
