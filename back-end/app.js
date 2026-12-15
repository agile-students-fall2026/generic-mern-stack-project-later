/**
 * Creates the Express application.
 * server.js starts listening; tests may require this file.
 */

const path = require("path");
const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const requireAuth = require("./middleware/requireAuth");


const { stripPasswordsMiddleware } = require("./utils/stripPasswords");
const configRoutes = require("./routes/configRoutes");
const friendRoutes = require("./routes/friendRoutes");
const usersRoutes = require("./routes/usersRoutes");
const inviteRoutes = require("./routes/inviteRoutes");
const savedPlacesRoutes = require("./routes/savedPlacesRoutes");
const createFlowRoutes = require("./routes/createFlowRoutes");
const cityListRoutes = require("./routes/cityListRoutes");
const placeRoutes = require("./routes/placeRoutes");
const listMemberRoutes = require("./routes/listMemberRoutes");
const linkExtractionRoutes = require("./routes/linkExtractionRoutes");

const app = express();

// Comma-separated browser origins. Read on each request so tests and deploys can change it.
function allowedOrigins() {
  return (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function originIsAllowed(origin) {
  return allowedOrigins().includes(origin);
}

// nginx serves the Vite production build and proxies /api to this app.
// List other browser origins (local Vite) in CORS_ORIGINS. Requests with no Origin stay open.
function corsOrigin(origin, callback) {
  if (!origin || originIsAllowed(origin)) {
    callback(null, true);
    return;
  }
  callback(null, false);
}

function refuseDisallowedOrigin(req, res, next) {
  const origin = req.get("Origin");
  if (origin && !originIsAllowed(origin)) {
    res.status(403).json({ error: "Origin not allowed." });
    return;
  }
  next();
}

// --- Middleware ---
app.use(cors({ origin: corsOrigin }));
app.use(refuseDisallowedOrigin);
app.patch("/api/users/me", express.json({ limit: "7mb" }));
app.use(express.json());
app.use(stripPasswordsMiddleware);
app.use("/api", requireAuth); 
app.use("/api", authRoutes);
// Demo files in back-end/public. nginx serves the production UI.
const publicFolder = path.join(__dirname, "public");
app.use(express.static(publicFolder));

// --- Dynamic JSON routes ---
app.get("/", (req, res) => {
  res.json({
    message: "Back-end is running.",
    tryConfig: "/api/config",
    staticExample: "/hello.txt",
  });
});

app.use("/api", configRoutes);
app.use("/api", friendRoutes);
app.use("/api", usersRoutes);
app.use("/api", inviteRoutes);
app.use("/api", savedPlacesRoutes);
app.use("/api", createFlowRoutes);
app.use("/api", cityListRoutes);
app.use("/api", placeRoutes);
app.use("/api", listMemberRoutes);
app.use("/api", linkExtractionRoutes);

// --- 404 for anything else ---
app.use((req, res) => {
  res.status(404).json({ error: "Not found", path: req.path });
});

module.exports = app;
