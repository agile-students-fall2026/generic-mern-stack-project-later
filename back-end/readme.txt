Testing the Later back end

From the back-end directory, run npm install, then npm test.

Set MONGODB_URI_TEST in your environment or back-end/.env to a MongoDB URI
whose database name is later-test. The root hooks clear test collections before
the first suite and after each top-level suite, preserving indexes. If a suite
closes the application connection, the hooks reopen it for the next suite.
A separate connection holds the database lock so only one run can use later-test.
Use test/support/fixtures.js to insert linked demo records in one transaction
on Atlas or a local replica set. The helper returns the inserted documents.
Run npm run coverage to see which lines and branches the tests exercise.

For a new route, add a file under test/ ending in .test.js.
Use test/config.test.js as an example: it sends an HTTP request to the
Express app and checks the JSON a front-end caller receives. You do not
need to start the development server to run the tests.

Seeding the shared demo database

Set MONGODB_URI in back-end/.env to the later database on Atlas. From back-end,
run npm run seed when the team wants to replace the demo data. It replaces all
documents in the 11 collections listed in docs/data-model.md in one transaction.
Each run generates new ObjectIds and updates the references between fixtures.
Existing indexes and unrelated collections are preserved. The seed requires a
replica set (including Atlas) and refuses to reset later-test.

When adding a model, use the collection name in docs/data-model.md and update
its conversion in scripts/seedData.js alongside the model. The category and vote
options stay in code. The unused notes fixture is omitted.
