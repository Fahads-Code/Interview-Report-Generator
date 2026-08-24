const mongoose = require("mongoose");
const debuger = require("debug")("development:mongoose");
const mazemain = require("debug")("enjoy:mazamaza");

// Vercel (production) aur local (.env) dono jagah MONGO_URI env var se hi aayega
// Note: config package production mein NODE_ENV=production pe development.json load nahi karta,
// isliye uspe depend karna crash de sakta tha
const dbURI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interview-report";

mongoose.connect(dbURI)
    .then(function () {
        debuger("Connected with mongodb");
        console.log("Database connected successfully!"); // Live logs mein dekhne ke liye
    })
    .catch(function (err) {
        debuger(err.message);
        console.error("Database connection error:", err.message); // Live logs ke liye
    })

module.exports = mongoose.connection;