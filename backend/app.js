const express = require("express");
require("dotenv").config();
const app = express();
const db = require("./config/mongooseConnection");
const { connectDB } = require("./config/mongooseConnection");
const authRouter = require("./routes/auth");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const interviewRoute = require("./routes/interview.routes");

// Middlewares
app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

// Optimized CORS Configuration
// Custom frontend domain ho to Vercel par CORS_ORIGIN set karein (comma-separated bhi ho sakta hai)
const allowedOrigins = [
    "http://localhost:3000",
    "http://localhost:5173",
    ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()) : [])
];

function isAllowedOrigin(origin) {
    if (!origin || allowedOrigins.includes(origin) || origin.startsWith("http://localhost:") || origin.includes(".vercel.app")) {
        return true;
    }
    try {
        return /(^|\.)draxvane\.com$/.test(new URL(origin).hostname);
    } catch {
        return false;
    }
}

app.use(cors({
    origin: function (origin, callback) {
        // Local, Postman, Vercel URLs, jobpilot.draxvane.com / draxvane.com, aur CORS_ORIGIN
        if (isAllowedOrigin(origin)) {
            callback(null, true);
        } else {
            console.log("Blocked by CORS:", origin); // Vercel logs mein check karne ke liye
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true
}));

app.set("view engine", "ejs");

// Har /api request se pehle DB connected hona zaroori hai; agar pehla connect fail ho
// to agla request dobara connect ki koshish karega (serverless warm container recovery).
app.use("/api", async function (req, res, next) {
    try {
        await connectDB();
        next();
    } catch (err) {
        return res.status(503).json({
            message: "Database connection unavailable",
            error: err.message
        });
    }
});

// Routes
app.use("/api/auth", authRouter);
app.use("/api/interview", interviewRoute);

app.get("/", function(req, res){
    res.status(200).send("Interview Backend is Running successfully on Vercel!");
});

// Port configuration for Local Development
const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, function(){
        console.log(`Running locally on port ${PORT}`);
    });
}

// VERCEL REQUIREMENT
module.exports = app;