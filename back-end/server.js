/**
 * Loads environment variables and starts the HTTP server.
 */

require("dotenv").config();

const app = require("./app");
const { connectDatabase } = require("./db/connection");

const PORT = process.env.PORT || 3000;

async function start() {
  await connectDatabase(process.env.MONGODB_URI);
  console.log("Connected to MongoDB.");
  app.listen(PORT, () => {
    console.log(`Back-end listening on http://localhost:${PORT}`);
    console.log(`Config:  http://localhost:${PORT}/api/config`);
  });
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
