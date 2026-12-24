const mongoose = require("mongoose");
// Production mein config folder khali hone par node-config warning na de (MONGO_URI env se aati hai)
process.env.SUPPRESS_NO_CONFIG_WARNING = process.env.SUPPRESS_NO_CONFIG_WARNING || "true";
const config = require("config");
const dotenv = require("dotenv");
const debuger = require("debug")("development:mongoose");

// Agar app.js pehle se .env load kar chuka hai to dobara na karein
if (!process.env.MONGO_URI) {
    dotenv.config({ quiet: true });
}

const DEFAULT_DB_NAME = "web-ai-database";

// URI mein database name nahi hone par Mongoose silent default "test" DB use kar leta hai.
// Isliye hamesha explicit dbName force karte hain.
function resolveDbName(uri) {
    const hostAndPath = (uri.split("://")[1] || "").split("?")[0];
    const slashIndex = hostAndPath.indexOf("/");
    const dbName = slashIndex >= 0 ? hostAndPath.slice(slashIndex + 1).replace(/\/+$/, "") : "";
    return dbName || DEFAULT_DB_NAME;
}

// Vercel par env var hoti hai; local par config/development.json fallback.
// config.get() production mein throw karta hai agar MONGO_URI na mile, isliye config.has() use karte hain.
const dbURI = process.env.MONGO_URI || (config.has("MONGO_URI") ? config.get("MONGO_URI") : null);

if (!dbURI) {
    const message = "MONGO_URI is not defined. Set it in .env (local) or Vercel Environment Variables.";
    console.error("Database connection error:", message);
    throw new Error(message);
}

const options = {
    dbName: resolveDbName(dbURI),
    serverSelectionTimeoutMS: 10000,
    retryWrites: true,
    w: "majority"
};

let connectionPromise = null;
let wasConnected = false;

// Serverless (Vercel) warm invocations mein bar-bar mongoose.connect() na karein
function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return Promise.resolve(mongoose.connection);
    }
    if (!connectionPromise) {
        connectionPromise = mongoose.connect(dbURI, options)
            .then(function () {
                wasConnected = true;
                debuger("Connected with mongodb");
                console.log(`Database connected successfully! (db: ${mongoose.connection.name})`);
                return mongoose.connection;
            })
            .catch(function (err) {
                connectionPromise = null;
                debuger(err.message);
                console.error("Database connection error:", err.message);
                console.error("Check: Atlas cluster host, database user password, aur Network Access (IP allowlist / 0.0.0.0/0).");
                throw err;
            });
    }
    return connectionPromise;
}

connectDB().catch(function () {
    // Error already log ho chuka hai; server module load na ruke, requests fast-fail karein.
});

mongoose.connection.on("disconnected", function () {
    if (wasConnected) {
        wasConnected = false;
        console.warn("MongoDB disconnected. Reconnecting...");
    }
});

mongoose.connection.on("error", function (err) {
    console.error("MongoDB runtime error:", err.message);
});

module.exports = mongoose.connection;
module.exports.connectDB = connectDB;
