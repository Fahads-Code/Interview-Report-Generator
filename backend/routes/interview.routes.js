const express = require("express");
const interviewRouter = express.Router();
const authMiddleware = require("../middlewares/authMiddleware")
const interviewController = require("../controllers/interview.controller");
const upload = require("../middlewares/fileMiddleware");

function handleResumeUpload(req, res, next) {
    upload.single("resumeFile")(req, res, (error) => {
        if (!error) {
            return next();
        }

        const statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(statusCode).json({
            message: error.message || "Invalid resume upload"
        });
    });
}

interviewRouter.post("/", authMiddleware.getUserMiddleware, handleResumeUpload, interviewController.interviewReport);
interviewRouter.get("/report/:interviewId", authMiddleware.getUserMiddleware, interviewController.getInterviewReport);
interviewRouter.get("/", authMiddleware.getUserMiddleware, interviewController.getAllInterviewReports);
interviewRouter.get("/resume/pdf/:interviewReportId", authMiddleware.getUserMiddleware, interviewController.generateResumePdfController);



module.exports = interviewRouter