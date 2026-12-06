const mongoose = require("mongoose");
const { buildSeed } = require("../../scripts/seedData");
const { testDb } = require("./databaseHooks");

// Return the inserted documents so route tests can use their actual ObjectIds.
async function insertFixtures(fixtures) {
  const db = testDb();
  const documents = await buildSeed(fixtures);
  await mongoose.connection.transaction(async (session) => {
    for (const [name, rows] of Object.entries(documents)) {
      if (rows.length) await db.collection(name).insertMany(rows, { session });
    }
  });
  return documents;
}

module.exports = { insertFixtures };
