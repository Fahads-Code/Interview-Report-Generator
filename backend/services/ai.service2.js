const { Groq } = require("groq-sdk");
const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");
const fs = require("fs");
const path = require("path");

const groq = new Groq({
    apiKey: process.env.GROK_GENAI_API_KEY
});

// Free tier TPM (8000) fit rahne ke liye bade inputs ko chhota karta hai
function truncateText(text, maxChars) {
    if (!text) return "";
    const s = String(text);
    return s.length > maxChars ? s.slice(0, maxChars) : s;
}

// Compact schema: poora JSON.stringify bhejne se tokens bachte hain
const reportPromptSchema = `{
  "matchScore": <number 0-100>,
  "title": "<job title>",
  "technicalQuestions": [{ "question": "...", "intention": "...", "answer": "..." }],
  "behavioralQuestions": [{ "question": "...", "intention": "...", "answer": "..." }],
  "skillGaps": [{ "skill": "...", "severity": "low|medium|high" }],
  "preprationPlans": [{ "day": 1, "focus": "...", "tasks": ["..."] }]
}`;

const resumePromptSchema = `{
  "name": "...", "title": "...", "phone": "...", "email": "...", "location": "...", "github": "...",
  "summary": ["exactly 3 short lines"],
  "competencies": ["exactly 12 skills"],
  "experience": [{ "role": "...", "company": "...", "dates": "...", "bullets": ["max 12 words each"] }],
  "projects": [{ "name": "...", "stack": "...", "link": "...", "bullets": ["max 12 words each"] }],
  "education": "Degree | Institution | Year",
  "skills": { "frontend": "...", "backend": "...", "database": "...", "tools": "...", "deployment": "..." }
}`;

// Helper Function: Codeblock cleanup aur Safe JSON Parsing
function parseAIJsonResponse(rawText) {
    let cleaned = rawText.trim();
    // 1. Remove <think> reasoning blocks
    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    // 2. Strip markdown blocks
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();

    // 3. Extract exact JSON payload
    const firstBrace = cleaned.indexOf("{");
    let lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    try {
        return JSON.parse(cleaned);
    } catch (err) {
        // 4. Fallback: truncated JSON ko repair karne ki koshish
        const repaired = repairTruncatedJson(cleaned);
        if (repaired) return repaired;
        throw err;
    }
}

// Agar AI ka response max_tokens ki wajah se cut jaye to yeh open strings/arrays/objects close karke valid banata hai
function repairTruncatedJson(text) {
    if (!text.startsWith("{")) return null;

    const stack = [];
    let inString = false;
    let escaped = false;

    for (const ch of text) {
        if (inString) {
            if (escaped) {
                escaped = false;
            } else if (ch === "\\") {
                escaped = true;
            } else if (ch === '"') {
                inString = false;
            }
            continue;
        }
        if (ch === '"') {
            inString = true;
        } else if (ch === "{" || ch === "[") {
            stack.push(ch);
        } else if (ch === "}" || ch === "]") {
            stack.pop();
        }
    }

    let repaired = text;
    if (inString) {
        // Trailing incomplete string ya escape sequence hatao phir band karo
        repaired = repaired.replace(/\\+$/, "");
        repaired += '"';
    }
    // Trailing comma/incomplete token hatao
    repaired = repaired.replace(/,\s*$/, "");
    while (stack.length > 0) {
        repaired += stack.pop() === "{" ? "}" : "]";
    }

    try {
        return JSON.parse(repaired);
    } catch (err) {
        return null;
    }
}

const actualSchema = {
    type: "object",
    additionalProperties: false,
    required: ["matchScore", "title", "technicalQuestions", "behavioralQuestions", "skillGaps", "preprationPlans"],
    properties: {
        matchScore: {
            type: "number",
            description: "A score between 0 and 100 indicating how well the candidate matches the job"
        },
        title: {
            type: "string",
            description: "The title of the job for which the interview report is generated"
        },
        technicalQuestions: {
            type: "array",
            description: "Technical questions that can be asked in the interview",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["question", "intention", "answer"],
                properties: {
                    question: { type: "string", description: "The technical question to be asked" },
                    intention: { type: "string", description: "The intention of interviewer behind asking this question" },
                    answer: { type: "string", description: "How to answer this question" }
                }
            }
        },
        behavioralQuestions: {
            type: "array",
            description: "Behavioral questions that can be asked in the interview",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["question", "intention", "answer"],
                properties: {
                    question: { type: "string", description: "The behavioral question to be asked" },
                    intention: { type: "string", description: "The intention of interviewer behind asking this question" },
                    answer: { type: "string", description: "How to answer this question" }
                }
            }
        },
        skillGaps: {
            type: "array",
            description: "List of skill gaps in the candidate's profile",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["skill", "severity"],
                properties: {
                    skill: { type: "string", description: "The skill which the candidate is lacking" },
                    severity: { type: "string", enum: ["low", "medium", "high"], description: "The severity of this skill gap" }
                }
            }
        },
        preprationPlans: {
            type: "array",
            description: "A day-wise preparation plan for the candidate",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["day", "focus", "tasks"],
                properties: {
                    day: { type: "number", description: "The day number starting from 1" },
                    focus: { type: "string", description: "The main focus of this day" },
                    tasks: {
                        type: "array",
                        description: "List of tasks to be done on this day",
                        items: { type: "string" }
                    }
                }
            }
        }
    }
};

const resumeSchema = {
    type: "object",
    additionalProperties: false,
    required: ["name", "title", "phone", "email", "location", "github", "summary", "competencies", "experience", "projects", "education", "skills"],
    properties: {
        name: { type: "string" },
        title: { type: "string" },
        phone: { type: "string" },
        email: { type: "string" },
        location: { type: "string" },
        github: { type: "string" },
        summary: { type: "array", items: { type: "string" }, description: "Exactly 3 lines" },
        competencies: { type: "array", items: { type: "string" }, description: "Exactly 12 skills" },
        experience: {
            type: "array",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["role", "company", "dates", "bullets"],
                properties: {
                    role: { type: "string" },
                    company: { type: "string" },
                    dates: { type: "string" },
                    bullets: { type: "array", items: { type: "string" } }
                }
            }
        },
        projects: {
            type: "array",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["name", "stack", "link", "bullets"],
                properties: {
                    name: { type: "string" },
                    stack: { type: "string" },
                    link: { type: "string" },
                    bullets: { type: "array", items: { type: "string" } }
                }
            }
        },
        education: { type: "string", description: "Single line: Degree | Institution | Year" },
        skills: {
            type: "object",
            additionalProperties: false,
            required: ["frontend", "backend", "database", "tools", "deployment"],
            properties: {
                frontend: { type: "string" },
                backend: { type: "string" },
                database: { type: "string" },
                tools: { type: "string" },
                deployment: { type: "string" }
            }
        }
    }
};

const FALLBACK_ANSWER = "A model answer was not generated for this question. Use the preparation plan to structure your response.";

function isCompleteReport(data) {
    const validQuestions = (list) =>
        Array.isArray(list) && list.length > 0 &&
        list.every((q) => q && q.question && q.intention && q.answer);
    return Boolean(
        data &&
        validQuestions(data.technicalQuestions) &&
        validQuestions(data.behavioralQuestions) &&
        Array.isArray(data.skillGaps) &&
        Array.isArray(data.preprationPlans)
    );
}

// AI truncated ya incomplete JSON bheje to bhi report save ho sake — missing fields safely fill karte hain
function normalizeReport(data = {}) {
    const normalizeQuestions = (list) => (Array.isArray(list) ? list : []).map((q) => ({
        question: String(q?.question || "Interview question"),
        intention: String(q?.intention || "Assess candidate's approach"),
        answer: String(q?.answer || FALLBACK_ANSWER)
    }));

    const score = Number(data.matchScore);
    return {
        matchScore: Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0,
        title: String(data.title || "Interview Report"),
        technicalQuestions: normalizeQuestions(data.technicalQuestions),
        behavioralQuestions: normalizeQuestions(data.behavioralQuestions),
        skillGaps: (Array.isArray(data.skillGaps) ? data.skillGaps : [])
            .filter((g) => g && String(g.skill || "").trim())
            .map((g) => ({
                skill: String(g.skill).trim(),
                severity: ["low", "medium", "high"].includes(g.severity) ? g.severity : "medium"
            })),
        preprationPlans: (Array.isArray(data.preprationPlans) ? data.preprationPlans : [])
            .map((p, i) => ({
                day: Number(p?.day) || i + 1,
                focus: String(p?.focus || "Preparation"),
                tasks: (Array.isArray(p?.tasks) ? p.tasks : []).map((t) => String(t))
            }))
    };
}

async function generateInterviewReport({ resume, jobDescription, selfDescription }) {
    const userContent = `Job Description: ${truncateText(jobDescription, 1500)}\nCandidate Resume: ${truncateText(resume, 6000)}\nCandidate Self-Description: ${truncateText(selfDescription, 1000)}`;
    const systemBase = `You are a world-class HR Interviewer. Return ONLY complete valid raw JSON matching EXACTLY this structure:
${reportPromptSchema}

STRICT RULES:
- DO NOT use ellipses (...), shortcuts, or placeholders like [...5...].
- DO NOT include <think> tags or reasoning text.
- Fill out ALL fields with complete, detailed English strings.
- Every question object MUST include non-empty "question", "intention" and "answer".
- technicalQuestions: EXACTLY 5 items.
- behavioralQuestions: EXACTLY 5 items.
- skillGaps: EXACTLY 6 items.
- preprationPlans: EXACTLY 7 items (day 1 to 7).`;

    let lastError = null;
    let lastParsed = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await groq.chat.completions.create({
                model: "openai/gpt-oss-120b",
                reasoning_effort: "low",
                messages: [
                    {
                        role: "system",
                        content: systemBase + (attempt === 1
                            ? "\nIMPORTANT: Keep answers concise (1-2 sentences each) so the full JSON fits within the token limit."
                            : "")
                    },
                    { role: "user", content: userContent }
                ],
                temperature: 0.1,
                max_tokens: 5200
            });

            const raw = response.choices[0].message.content;
            const parsed = parseAIJsonResponse(raw);
            lastParsed = parsed;
            if (isCompleteReport(parsed)) {
                return normalizeReport(parsed);
            }
            console.warn("AI report incomplete, retrying with concise answers...");
            lastError = new Error("Incomplete AI response");
        } catch (error) {
            console.error("Groq API Error:", error.message);
            lastError = error;
        }
    }

    // AI do baar bhi incomplete rahe to jo data mila usse fallback answers bharkar report bana do (500 mat do)
    console.error("AI report incomplete after retries:", lastError?.message);
    if (lastParsed && (lastParsed.technicalQuestions?.length || lastParsed.behavioralQuestions?.length)) {
        return normalizeReport(lastParsed);
    }
    throw new Error("Failed to generate interview report");
}

// PDF standard fonts (WinAnsi) unsupported Unicode characters ko safe characters mein convert karta hai
function sanitizePdfText(text) {
    if (text === null || text === undefined) return "";
    return String(text)
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
        .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
        .replace(/\u2026/g, "...")
        .replace(/[\u2022\u25AA\u25CF\u25E6\u2043]/g, "-")
        .replace(/[\u2190-\u2195]/g, "->")
        .replace(/[\u00A0\u2007\u202F\u2009\u200A]/g, " ")
        .replace(/\u2028|\u2029|\r/g, "\n")
        // Baaki jo WinAnsi encode na ho sake woh hata do
        .replace(/[^\x20-\x7E\xA9\xAE\xB0\xB1\xD7\xF7\n]/g, "");
}

function wrapText(text, font, fontSize, maxWidth) {
    const words = text.split(" ");
    const lines = [];
    let current = "";

    for (const word of words) {
        const test = current ? current + " " + word : word;
        const width = font.widthOfTextAtSize(test, fontSize);
        if (width > maxWidth && current) {
            lines.push(current);
            current = word;
        } else {
            current = test;
        }
    }
    if (current) lines.push(current);
    return lines;
}

function drawSection(page, title, y, boldFont, pageWidth, margin) {
    y -= 14;
    page.drawText(title.toUpperCase(), {
        x: margin, y,
        font: boldFont, size: 8,
        color: rgb(0.06, 0.09, 0.16),
        characterSpacing: 1.5
    });
    y -= 5;
    page.drawLine({
        start: { x: margin, y },
        end: { x: pageWidth - margin, y },
        thickness: 0.5,
        color: rgb(0.82, 0.84, 0.87)
    });
    y -= 8;
    return y;
}

// AI se mile resume data ki saari strings ko PDF-safe banata hai
function sanitizeResumeData(data) {
    const s = sanitizePdfText;
    return {
        ...data,
        name: s(data.name),
        title: s(data.title),
        phone: s(data.phone),
        email: s(data.email),
        location: s(data.location),
        github: s(data.github),
        summary: (data.summary || []).map(s),
        competencies: (data.competencies || []).map(s),
        experience: (data.experience || []).map(e => ({
            ...e,
            role: s(e.role),
            company: s(e.company),
            dates: s(e.dates),
            bullets: (e.bullets || []).map(s)
        })),
        projects: (data.projects || []).map(p => ({
            ...p,
            name: s(p.name),
            stack: s(p.stack),
            link: s(p.link),
            bullets: (p.bullets || []).map(s)
        })),
        education: s(data.education),
        skills: {
            frontend: s(data.skills?.frontend),
            backend: s(data.skills?.backend),
            database: s(data.skills?.database),
            tools: s(data.skills?.tools),
            deployment: s(data.skills?.deployment)
        }
    };
}

async function generateResumePdf({ resume, jobDescription, selfDescription, outputPath }) {
    const finalOutputPath = outputPath || path.join(process.cwd(), "resume.pdf");

    try {
        const response = await groq.chat.completions.create({
            model: "openai/gpt-oss-120b",
            reasoning_effort: "low",
            messages: [
                {
                    role: "system",
                    content: `You are an elite executive resume writer. Generate ONLY complete raw JSON matching EXACTLY this structure:
${resumePromptSchema}

STRICT RULES:
- DO NOT use ellipses (...), placeholders, or shorthand.
- DO NOT include <think> tags.
- summary: EXACTLY 3 strings
- competencies: EXACTLY 12 strings
- projects: EXACTLY 4 projects, 2 bullets each
- All bullets MAX 12 words`
                },
                {
                    role: "user",
                    content: `Job Description:\n${truncateText(jobDescription, 1500)}\n\nResume:\n${truncateText(resume, 6000)}\n\nSelf Description:\n${truncateText(selfDescription, 1000)}`
                }
            ],
            temperature: 0.1,
            max_tokens: 5200
        });

        const raw = response.choices[0].message.content;
        let data;
        try {
            data = parseAIJsonResponse(raw);
        } catch (err) {
            console.error("AI JSON parse error:", raw);
            throw new Error("Invalid AI JSON response");
        }
        data = sanitizeResumeData(data);

        // ... baki pdf-lib code same rahega

        const pdfDoc = await PDFDocument.create();
        const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

        const pageWidth = 595;
        const pageHeight = 842;
        const margin = 40;
        const contentWidth = pageWidth - margin * 2;

        const pdfPage = pdfDoc.addPage([pageWidth, pageHeight]);
        let y = pageHeight - margin;

        const dark = rgb(0.06, 0.09, 0.16);
        const gray = rgb(0.28, 0.34, 0.42);
        const light = rgb(0.39, 0.45, 0.55);

        // HEADER
        pdfPage.drawText(data.name || "Your Name", { x: margin, y, font: boldFont, size: 22, color: dark });
        y -= 18;

        pdfPage.drawText(data.title || "", { x: margin, y, font: regularFont, size: 11, color: gray });
        y -= 14;

        const contact = [data.phone, data.email, data.location, data.github].filter(Boolean).join("  |  ");
        pdfPage.drawText(contact, { x: margin, y, font: regularFont, size: 9, color: light });
        y -= 6;

        // SUMMARY
        y = drawSection(pdfPage, "Summary", y, boldFont, pageWidth, margin);
        for (const line of (data.summary || [])) {
            const wrapped = wrapText(line, regularFont, 9.5, contentWidth);
            for (const wl of wrapped) {
                pdfPage.drawText(wl, { x: margin, y, font: regularFont, size: 9.5, color: dark });
                y -= 13;
            }
        }

        // COMPETENCIES
        y = drawSection(pdfPage, "Core Competencies", y, boldFont, pageWidth, margin);
        const colW = contentWidth / 3;
        const comps = data.competencies || [];
        for (let i = 0; i < comps.length; i += 3) {
            const row = comps.slice(i, i + 3);
            row.forEach((skill, idx) => {
                pdfPage.drawText("\u2022 " + skill, { x: margin + idx * colW, y, font: regularFont, size: 9, color: dark });
            });
            y -= 13;
        }

        // EXPERIENCE
        if (data.experience && data.experience.length > 0) {
            y = drawSection(pdfPage, "Experience", y, boldFont, pageWidth, margin);
            for (const exp of data.experience) {
                pdfPage.drawText(exp.role || "", { x: margin, y, font: boldFont, size: 10, color: dark });
                pdfPage.drawText(exp.dates || "", { x: pageWidth - margin - 80, y, font: regularFont, size: 9, color: light });
                y -= 13;
                pdfPage.drawText(exp.company || "", { x: margin, y, font: regularFont, size: 9, color: gray });
                y -= 12;
                for (const bullet of (exp.bullets || [])) {
                    const wrapped = wrapText("• " + bullet, regularFont, 9, contentWidth - 10);
                    for (const wl of wrapped) {
                        pdfPage.drawText(wl, { x: margin + 8, y, font: regularFont, size: 9, color: dark });
                        y -= 12;
                    }
                }
                y -= 4;
            }
        }

        // PROJECTS
        y = drawSection(pdfPage, "Projects", y, boldFont, pageWidth, margin);
        for (const proj of (data.projects || [])) {
            const projHeader = [proj.name, proj.stack, proj.link].filter(Boolean).join("  |  ");
            pdfPage.drawText(projHeader, { x: margin, y, font: boldFont, size: 9.5, color: dark });
            y -= 12;
            for (const bullet of (proj.bullets || [])) {
                const wrapped = wrapText("• " + bullet, regularFont, 9, contentWidth - 10);
                for (const wl of wrapped) {
                    pdfPage.drawText(wl, { x: margin + 8, y, font: regularFont, size: 9, color: dark });
                    y -= 12;
                }
            }
            y -= 4;
        }

        // EDUCATION
        y = drawSection(pdfPage, "Education", y, boldFont, pageWidth, margin);
        pdfPage.drawText(data.education || "", { x: margin, y, font: regularFont, size: 9.5, color: dark });
        y -= 16;

        // SKILLS
        y = drawSection(pdfPage, "Skills", y, boldFont, pageWidth, margin);
        const skillLines = [
            data.skills?.frontend ? `Frontend:   ${data.skills.frontend}` : null,
            data.skills?.backend ? `Backend:    ${data.skills.backend}` : null,
            data.skills?.database ? `Database:   ${data.skills.database}` : null,
            data.skills?.tools ? `Tools:      ${data.skills.tools}` : null,
            data.skills?.deployment ? `Deployment: ${data.skills.deployment}` : null,
        ].filter(Boolean);

        for (const line of skillLines) {
            const wrapped = wrapText(line, regularFont, 9, contentWidth);
            for (const wl of wrapped) {
                pdfPage.drawText(wl, { x: margin, y, font: regularFont, size: 9, color: dark });
                y -= 12;
            }
        }

        const pdfBuffer = Buffer.from(await pdfDoc.save());

        try {
            fs.writeFileSync(finalOutputPath, pdfBuffer);
            console.log("✅ Resume PDF saved to disk");
        } catch (fsErr) {
            console.log("⚠️ Disk write skipped (serverless environment)");
        }

        return { filePath: finalOutputPath, pdfBuffer };

    } catch (error) {
        console.error("Resume PDF Error:", error);
        throw new Error(`Failed to generate resume PDF: ${error.message}`);
    }
}

module.exports = { generateInterviewReport, generateResumePdf, normalizeReport };