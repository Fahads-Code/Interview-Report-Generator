const path = require("path");
const fs = require("fs");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
// Vercel/serverless par pdf.worker.js dynamic require se miss hota hai — statically load karke global par set karte hain
globalThis.pdfjsWorker = require("pdfjs-dist/legacy/build/pdf.worker.js");
const pdfParse = require("pdf-parse/lib/pdf-parse.js");

// Modern PDFs bhi Node/Vercel par text extract karne ke liye pdfjs legacy + pdf-parse fallback
async function extractPdfText(buffer) {
    try {
        const doc = await pdfjs.getDocument({
            data: new Uint8Array(buffer),
            useSystemFonts: true,
            disableFontFace: true,
            verbosity: 0
        }).promise;
        let text = "";
        for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            text += content.items.map((item) => item.str || "").join(" ") + "\n";
        }
        await doc.destroy();
        return text.trim();
    } catch (err) {
        console.warn("pdfjs extraction failed, trying pdf-parse:", err.message);
        const parsed = await pdfParse(buffer);
        return (parsed.text || "").trim();
    }
}
const { generateInterviewReport, generateResumePdf, normalizeReport } = require("../services/ai.service2");
const interviewReportModel = require("../models/interviewReport");

async function interviewReport(req, res) {
    try {
        const { jobDescription, selfDescription } = req.body;

        if (!req.file && !selfDescription) {
            return res.status(400).json({ message: "Resume ya self description required hai" });
        }

        let resumeText = "";
        if (req.file) {
            try {
                resumeText = await extractPdfText(req.file.buffer);
            } catch (parseErr) {
                console.error("PDF Parse Error:", parseErr.message);
                return res.status(400).json({ message: "Invalid PDF file. Please upload a valid PDF resume." });
            }
        }

        if (!jobDescription) {
            return res.status(400).json({ message: "Job description is required" });
        }

        let interviewReportByAI;
        try {
            interviewReportByAI = normalizeReport(await generateInterviewReport({
                resume: resumeText,
                selfDescription,
                jobDescription
            }));
        } catch (aiErr) {
            console.error("AI Generation Error:", aiErr.message);
            return res.status(502).json({ message: "AI service is temporarily unavailable. Please try again." });
        }

        const report = await interviewReportModel.create({
            user: req.user._id || req.user.id,
            resume: resumeText,
            jobDescription,
            selfDescription,
            matchScore: interviewReportByAI.matchScore,
            title: interviewReportByAI.title,
            technicalQuestions: interviewReportByAI.technicalQuestions,
            behavioralQuestions: interviewReportByAI.behavioralQuestions,
            skillGaps: interviewReportByAI.skillGaps,
            preprationPlans: interviewReportByAI.preprationPlans,
        });

        return res.status(201).json({
            message: "Interview Report generated successfully",
            interviewReport: report
        });

    } catch (error) {
        console.error("Interview Report Error:", error.message);
        const status = error.name === "ValidationError" ? 422 : 500;
        res.status(status).json({ message: "Failed to generate interview report", error: error.message });
    }
}

async function getAllInterviewReports(req, res) {
    const interviewReports = await interviewReportModel
        .find({ user: req.user.id })
        .sort({ createdAt: -1 })
        .select("-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps");

    res.status(200).json({
        message: "Interview reports fetched successfully",
        interviewReports
    });
}

async function getInterviewReport(req, res) {
    const { interviewId } = req.params;
    const interviewReport = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id });

    if (!interviewReport) {
        return res.status(404).json({
            message: "Interview report not found",
        });
    }

    res.status(200).json({
        message: "Interview report fetched successfully",
        interviewReport
    });
}

async function generateResumePdfController(req, res) {
    try {
        const { interviewReportId } = req.params;
        const interviewReport = await interviewReportModel.findById(interviewReportId);

        if (!interviewReport) {
            return res.status(404).json({ // 404 standard hai Not Found ke liye
                message: "Interview report not found",
            });
        }

        const { resume, jobDescription, selfDescription } = interviewReport;
        
        // PDF Generate karne wale function ko call kiya
        const { pdfBuffer } = await generateResumePdf({ resume, jobDescription, selfDescription });

        // Response headers set kiye taake browser file ko sahi se download kare
        res.set({
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="resume_${interviewReportId}.pdf"`, // ✅ Fixed: Added .pdf extension
            "Content-Length": pdfBuffer.length
        });

        // Seedha buffer frontend ko bhej diya
        return res.send(pdfBuffer);

    } catch (error) {
        console.error("Controller Error in PDF Generation:", error);
        return res.status(500).json({
            message: "Internal Server Error while generating resume PDF",
            error: error.message
        });
    }
}

module.exports = { interviewReport, getInterviewReport, getAllInterviewReports ,generateResumePdfController};