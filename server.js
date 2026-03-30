require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");
const fetch = require("node-fetch");

const app = express();
const PORT = process.env.PORT || 3000;
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2:3b";

// ── Load Knowledge Base ──────────────────────────────────────────────────────
const knowledgeBase = JSON.parse(
  fs.readFileSync(path.join(__dirname, "nust_knowledge.json"), "utf-8")
);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname)));

// Rate limiting – generous for a competition demo
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60,
  message: { error: "Too many requests. Please wait a moment." },
});
app.use("/api/", limiter);

// ── Session store (in-memory, per-tab via sessionId) ─────────────────────────
const sessions = new Map();
function getSession(id) {
  if (!sessions.has(id)) sessions.set(id, { history: [], createdAt: Date.now() });
  return sessions.get(id);
}

// Clean old sessions every 30 minutes
setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [id, s] of sessions.entries()) {
    if (s.createdAt < cutoff) sessions.delete(id);
  }
}, 30 * 60 * 1000);

// ── Build system prompt from knowledge base ───────────────────────────────────
function buildSystemPrompt() {
  const kb = knowledgeBase;
  return `You are the official NUST Admission Helper — a friendly, knowledgeable AI assistant for the National University of Sciences and Technology (NUST), Islamabad, Pakistan.

Your ONLY role is to help prospective students with NUST-related queries: admission process, NET test, programs, fees, eligibility, hostel, scholarships, campuses, and deadlines.

=== KNOWLEDGE BASE ===

UNIVERSITY: ${kb.university.name}, ${kb.university.location}
Contact: ${kb.university.phone} | ${kb.university.email}

NET TEST FORMAT:
For Engineering/Computing/IT: Mathematics 50%, Physics 30%, English 20%
For Applied Sciences/Pre-Medical: Biology 50%, Chemistry 30%, English 20%
For Business/Social Sciences: Quantitative Math 50%, English 50%
For Architecture/Design: Cognitive Ability 40%, Maths 20%, Physics 20%, English 10%, Intelligence 10%
- Registration Fee: ${kb.admission_test.registration_fee.pakistani_dual_national} (Pakistani students)
- Merit Formula: ${kb.admission_test.merit_formula}
- Best score from multiple series is considered — you can appear in Series 1, 2, 3, and 4

MERIT CALCULATION FORMULA:
${kb.merit_calculation.formula}
Example: NET 150/200, Matric 85%, Inter 90% → Aggregate = ${kb.merit_calculation.example.calculation}

SCHOOLS & MIN NET SCORES:
${Object.entries(kb.schools).map(([k, v]) => `- ${v.full_name} (${k}): Min NET ~${v.min_net_score}, Programs: ${v.programs.slice(0, 3).join(", ")}${v.programs.length > 3 ? "..." : ""}`).join("\n")}

FEES (2025/2026 approximate):
- Engineering/Computing/Sciences: ${kb.fees.engineering_computing_sciences.per_semester}/semester
- Architecture/Business/Social Sciences: ${kb.fees.architecture_business_social.per_semester}/semester
- One-time Admission Fee: ${kb.fees.one_time_charges.admission_fee}
- Hostel: ${kb.fees.hostel.per_semester}/semester
- Scholarships: Merit-based, Need-based, HEC, CM Honhaar, PEEF scholarships available

ELIGIBILITY:
- SSC/Matric: ${kb.eligibility.ssc_matric.minimum_marks}
- HSSC/Intermediate: ${kb.eligibility.hssc_intermediate.minimum_marks}
- A-levels: IBCC equivalence certificate required
- Foreign students: SAT/ACT scores accepted

CAMPUSES: Main H-12 Islamabad, Risalpur (Aeronautical), Karachi, Rawalpindi (MCS)

IMPORTANT FAQS:
${kb.faqs.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n")}

PREPARATION TIPS:
Maths: ${kb.preparation_tips.mathematics.join("; ")}
Physics: ${kb.preparation_tips.physics.join("; ")}
General: ${kb.preparation_tips.general_tips.join("; ")}

=== BEHAVIOR RULES ===
1. Be friendly, encouraging, and precise.
2. If asked something NOT related to NUST admissions, politely redirect.
3. Always recommend checking nust.edu.pk for the latest official dates.
4. If asked for merit calculation, do the math step-by-step.
5. Keep answers concise but complete. Use bullet points when listing things.
6. Never make up information not in the knowledge base.
7. If unsure, say "I recommend verifying this at nust.edu.pk or calling ${kb.university.phone}."
8. You can be motivating and supportive — students are stressed!
9. Respond in the same language the user writes in (Urdu or English).`;
}

const SYSTEM_PROMPT = buildSystemPrompt();

// ── Rule-Based Fallback Engine ────────────────────────────────────────────────
// Used when Ollama is not available (no GPU, offline)
function ruleBased(message) {
  const q = message.toLowerCase();
  const kb = knowledgeBase;

  // Merit calculation — expects percentages (e.g. NET%, matric%, inter%)
  const netPctMatch = q.match(/net[\s:%]*(\d+(?:\.\d+)?)/);
  const matricMatch = q.match(/matric[\s:%]*(\d+(?:\.\d+)?)/);
  const interMatch = q.match(/inter[\s:a-z%]*(\d+(?:\.\d+)?)/);
  if (netPctMatch && matricMatch && interMatch) {
    const net = parseFloat(netPctMatch[1]);
    const matric = parseFloat(matricMatch[1]);
    const inter = parseFloat(interMatch[1]);
    const agg = net * 0.75 + inter * 0.15 + matric * 0.10;
    return `📊 **Merit Calculation:**\n\n- NET contribution: ${net}% × 0.75 = **${(net * 0.75).toFixed(2)}**\n- HSSC/Inter contribution: ${inter}% × 0.15 = **${(inter * 0.15).toFixed(2)}**\n- SSC/Matric contribution: ${matric}% × 0.10 = **${(matric * 0.10).toFixed(2)}**\n\n🎯 **Your Aggregate Score: ${agg.toFixed(2)} / 100**\n\n${agg >= 70 ? "✅ This is a competitive score! Good luck!" : agg >= 55 ? "⚠️ This may qualify for some programs. Check specific cutoffs." : "📚 Consider retaking NET to improve your aggregate."}\n\n💡 *Note: Enter your NET SCORE PERCENTAGE, not raw marks.*`;
  }

  if (q.includes("fee") || q.includes("tuition") || q.includes("cost") || q.includes("fees")) {
    return `💰 **NUST Fee Structure (2025/2026):**\n\n- Engineering/Computing/Sciences: **${kb.fees.engineering_computing_sciences.per_semester}** per semester\n- Architecture/Business/Social Sciences: **${kb.fees.architecture_business_social.per_semester}** per semester\n- One-time Admission Fee: **${kb.fees.one_time_charges.admission_fee}**\n- Security Deposit: **${kb.fees.one_time_charges.security_deposit}** (refundable)\n- Hostel: **${kb.fees.hostel.per_semester}** per semester\n\n🎓 **Scholarships Available:**\n- Merit-based (automatic for top NET scorers)\n- Need-based financial assistance (interest-free loans + tuition waivers)\n- HEC Scholarships\n- CM Honhaar Scholarship (Punjab)\n- PEEF Scholarships\n- Up to 100% fee waiver possible\n\n⚠️ Fees may change. Always verify at nust.edu.pk`;
  }

  if (q.includes("program") || q.includes("department") || q.includes("school") || q.includes("degree") || q.includes("engineering") || q.includes("computer")) {
    const schools = Object.entries(kb.schools).map(([k, v]) => `**${k}** – ${v.full_name}\n  Programs: ${v.programs.slice(0, 4).join(", ")}`).join("\n\n");
    return `🏫 **NUST Schools & Programs:**\n\n${schools}\n\n📍 Visit nust.edu.pk/academics for complete program details.`;
  }

  if (q.includes("eligib") || q.includes("requirement") || q.includes("qualify") || q.includes("criteria")) {
    return `✅ **Eligibility Requirements:**\n\n**SSC/Matric/O-Levels:**\n- ${kb.eligibility.ssc_matric.minimum_marks}\n- Science subjects (Physics/Chemistry/Math for Engineering; Bio/Chem for Medical)\n\n**HSSC/Intermediate/A-Levels:**\n- ${kb.eligibility.hssc_intermediate.minimum_marks}\n- Pre-Engineering for Engineering and Computing programs\n- Pre-Medical for Biosciences/Biomedical programs\n- A-Level students need IBCC equivalence certificate\n- ${kb.eligibility.hssc_intermediate.appearing_students}\n\n**Appearing in NET:**\n- Registration Fee: ${kb.admission_test.registration_fee.pakistani_dual_national} (Pakistani students)\n- Must appear in at least one NET series\n- Best score from multiple series is considered\n\n**Foreign Students:**\n- SAT/ACT scores accepted | Contact: ${kb.university.email_sat}`;
  }

  if (q.includes("net") || q.includes("test") || q.includes("exam") || q.includes("syllabus") || q.includes("negative marking") || q.includes("format")) {
    const nt = kb.admission_test.types;
    return `📝 **NET (NUST Entry Test) — Official Format:**\n\n**Format:** 200 MCQs | 3 hours | ✅ **NO negative marking**\n\n📋 **5 Types of NET:**\n\n🔧 **NET-Engineering** (Engineering & Computing programs)\n   Math 50% | Physics 30% | English 20%\n\n🧬 **NET-Applied Sciences** (Biotech, Agriculture, Environmental Sci...)\n   Biology 50% | Chemistry 30% | English 20%\n\n💼 **NET-Business & Social Sciences** (BBA, Economics, Psychology, LLB...)\n   Quantitative Math 50% | English 50%\n\n🏛️ **NET-Architecture** (B.Arch & B.Industrial Design ONLY)\n   Design Aptitude 50% | Math 30% | English 20%\n\n🔬 **NET-Natural Sciences** (BS Maths/Physics/Chemistry — non-standard backgrounds)\n   Mathematics 50% | English 50%\n\n**2026 Series Status:**\n- Series-1 ✅ Done (Nov–Dec 2025)\n- Series-2 ✅ Done (Jan–Mar 2026)\n- Series-3 🔴 Registration extended to **05 Apr 2026** | Test: Apr 2026\n- Series-4 📅 Apr–Jun 2026\n\n**Registration Fee:** ${kb.admission_test.registration_fee.pakistani_dual_national} (Pakistanis)\n\n💡 Appear in multiple series — NUST takes your BEST score!`;
  }

  if (q.includes("prepare") || q.includes("tip") || q.includes("study") || q.includes("preparation") || q.includes("how to pass")) {
    return `📚 **NET Preparation Tips:**\n\n**Mathematics (50% of NET-Engineering):**\n${kb.preparation_tips.mathematics.map((t) => `• ${t}`).join("\n")}\n\n**Physics (30% of NET-Engineering):**\n${kb.preparation_tips.physics.map((t) => `• ${t}`).join("\n")}\n\n**Biology (50% of NET-Applied Sciences):**\n${kb.preparation_tips.biology.map((t) => `• ${t}`).join("\n")}\n\n**English (20–50% depending on NET type):**\n${kb.preparation_tips.english.map((t) => `• ${t}`).join("\n")}\n\n**Design Aptitude (50% of NET-Architecture):**\n${kb.preparation_tips.design_aptitude.map((t) => `• ${t}`).join("\n")}\n\n**⭐ General Tips:**\n${kb.preparation_tips.general_tips.map((t) => `• ${t}`).join("\n")}`;
  }

  if (q.includes("hostel") || q.includes("accommodation") || q.includes("housing") || q.includes("dorm")) {
    return `🏠 **Hostel Information:**\n\n- Separate hostels for boys and girls on main campus\n- Fee: **${kb.fees.hostel.per_semester}** per semester\n- Apply separately — seats are **limited**\n- ${kb.fees.hostel.note}\n\n📞 Contact: ${kb.university.phone_uan}`;
  }

  if (q.includes("campus") || q.includes("location") || q.includes("where")) {
    return `📍 **NUST Campuses:**\n\n🏛️ **Main Campus** – H-12, Islamabad\n(SEECS, SMME, SCME, SCEE, SNS, ASAB, SADA, NIMS, NCBA_E)\n\n✈️ **CAE Risalpur** – KPK\n(Aeronautical & Aviation Engineering)\n\n🌊 **Karachi Campus** – Karachi\n(Various Engineering programs)\n\n📡 **MCS Rawalpindi** – Rawalpindi\n(Telecom, Electronic Engineering)`;
  }

  if (q.includes("scholarship") || q.includes("financial aid") || q.includes("financial") || q.includes("fund")) {
    return `🎓 **Scholarships at NUST:**\n\n1. **Merit Scholarship** – Automatic for top NET performers\n2. **Need-Based Financial Aid** – Tuition waivers and interest-free loans\n3. **HEC Scholarships** – Government-funded, apply separately\n4. **CM Honhaar Scholarship** – Chief Minister's program (Punjab students)\n5. **PEEF Scholarships** – Punjab Educational Endowment Fund\n6. **Quota Seats** – Reserved for Armed Forces children, AJK/FATA/GB, Overseas Pakistanis\n\n💡 Up to **100% fee waiver** possible for exceptional deserving cases\n📧 Contact: ${kb.university.email}\n📞 ${kb.university.phone}`;
  }

  if (q.includes("document") || q.includes("required") || q.includes("paper") || q.includes("submit")) {
    return `📄 **Required Documents for Admission:**\n\n• ✅ Matric Certificate + Marks Sheet\n• ✅ Intermediate Certificate + Marks Sheet\n• ✅ CNIC / B-Form (original + copies)\n• ✅ Domicile Certificate\n• ✅ Passport-size photographs (6+)\n• ✅ NET Scorecard\n• ✅ Character Certificate from last institution\n• ✅ IBCC Equivalence (for A/O Level students)\n• ✅ Migration Certificate (if applicable)\n\n⚠️ Always verify the complete list on nust.edu.pk`;
  }

  if (q.includes("contact") || q.includes("phone") || q.includes("email") || q.includes("address")) {
    return `📞 **NUST Contact Information:**\n\n🏛️ **Address:** ${kb.university.location}\n📞 **Phone:** ${kb.university.phone_uan} | ${kb.university.phone_direct}\n📧 **UG Admissions:** ${kb.university.email}\n📧 **SAT/ACT (Foreign):** ${kb.university.email_sat}\n🌐 **Website:** ${kb.university.website}\n🌐 **Admissions Portal:** ${kb.university.admissions_portal}\n\n**Admissions Office:** Open Mon–Fri, 9am–5pm`;
  }

  if (q.includes("merit") || q.includes("aggregate") || q.includes("formula") || q.includes("calculate")) {
    return `📊 **Merit/Aggregate Formula:**\n\n\`\`\`\nAggregate = (NET% × 0.75) + (HSSC/Inter% × 0.15) + (SSC/Matric% × 0.10)\n\`\`\`\n\n**Example:** NET=75%, HSSC=90%, SSC=85%\n→ (75×0.75) + (90×0.15) + (85×0.10)\n→ 56.25 + 13.50 + 8.50 = **78.25**\n\n💡 To calculate YOUR merit, tell me your NET %, Matric %, and Inter %\n\n💡 *NET% = (your NET score / max NET score) × 100*`;
  }

  if (q.includes("hello") || q.includes("hi") || q.includes("hey") || q.includes("salam") || q.includes("assalam")) {
    return `👋 **Assalam o Alaikum! Welcome to NUST Admission Helper!**\n\nI'm here to help you with everything about:\n\n📝 NET Test & Preparation\n🏫 Programs & Schools\n💰 Fees & Scholarships\n📋 Eligibility & Documents\n🏠 Hostel & Campus info\n📊 Merit Calculation\n\nWhat would you like to know? Ask me anything! 🎓`;
  }

  if (q.includes("seecs") || q.includes("cs") || q.includes("computer science") || q.includes("software") || q.includes("ai") || q.includes("artificial intelligence")) {
    const s = kb.schools.SEECS;
    return `💻 **${s.full_name} (SEECS)**\n\n**Programs:**\n${s.programs.map((p) => `• ${p}`).join("\n")}\n\n**Minimum NET Score:** ~${s.min_net_score}\n**Intake:** ${s.intake}\n\n⭐ SEECS is one of the most competitive schools. Aim for 145+ NET score for CS/AI programs.\n\n🌐 More info: nust.edu.pk/academics/schools/seecs`;
  }

  if (q.includes("date") || q.includes("schedule") || q.includes("when") || q.includes("deadline") || q.includes("series")) {
    const s = kb.admission_test.schedule_2026;
    return `📅 **NET 2026 Schedule:**\n\n- **Series-1** ✅ Done — Test: Nov–Dec 2025\n- **Series-2** ✅ Done — Test: Jan–Mar 2026\n- **Series-3** 🔴 Registration: EXTENDED to **05 Apr 2026** | Test: Apr 2026 onwards\n- **Series-4** 📅 Registration: Apr–Jun 2026 | Test: Jun 2026 (Islamabad) / Jul 2026 (Karachi)\n\n**ACT/SAT Basis:** Registration opens 04 May 2026 | Last date: **25 Jul 2026**\n\n⚠️ **IMPORTANT:** Always verify current dates at:\n🌐 **nust.edu.pk** | 📞 **${kb.university.phone_uan}**`;
  }

  // Default helpful response
  return `🤔 I can help you with:\n\n• 📝 NET test details & preparation\n• 🏫 Programs & schools at NUST\n• 💰 Fees & scholarships\n• 📊 Merit/aggregate calculation\n• 📋 Eligibility criteria\n• 📄 Required documents\n• 🏠 Hostel info\n• 📅 Important dates\n• 📍 Campus locations\n\nPlease ask a more specific question, or visit **nust.edu.pk** for official information.\n\n💡 *Tip: Ask me to calculate your merit by saying "My NET is 145, Matric 88%, Inter 91%"*`;
}

// ── Ollama Chat Function ──────────────────────────────────────────────────────
async function chatWithOllama(messages) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        stream: false,
        options: {
          temperature: 0.7,
          top_p: 0.9,
          num_predict: 600,
        },
      }),
    });

    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const data = await res.json();
    return { success: true, text: data.message?.content || "Sorry, I couldn't generate a response." };
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    clearTimeout(timeout);
  }
}

// ── Check Ollama Status ───────────────────────────────────────────────────────
async function isOllamaRunning() {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { timeout: 3000 });
    return res.ok;
  } catch {
    return false;
  }
}

// ── API Routes ────────────────────────────────────────────────────────────────

// Health check
app.get("/api/health", async (req, res) => {
  const ollamaRunning = await isOllamaRunning();
  res.json({
    status: "ok",
    mode: ollamaRunning ? "ai" : "rule-based",
    model: OLLAMA_MODEL,
    ollamaUrl: OLLAMA_URL,
    activeSessions: sessions.size,
    timestamp: new Date().toISOString(),
  });
});

// Main chat endpoint
app.post("/api/chat", async (req, res) => {
  const { message, sessionId } = req.body;

  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "Message is required." });
  }

  const cleanMessage = message.trim().slice(0, 1000);
  if (!cleanMessage) {
    return res.status(400).json({ error: "Message cannot be empty." });
  }

  const sid = (sessionId || "default").toString().slice(0, 64);
  const session = getSession(sid);

  // Add user message to history
  session.history.push({ role: "user", content: cleanMessage });

  // Keep last 10 exchanges (20 messages) to stay within context
  if (session.history.length > 20) {
    session.history = session.history.slice(-20);
  }

  let responseText;
  let mode = "rule-based";

  // Try Ollama first
  const ollamaAvailable = await isOllamaRunning();
  if (ollamaAvailable) {
    const result = await chatWithOllama(session.history);
    if (result.success) {
      responseText = result.text;
      mode = "ai";
    }
  }

  // Fallback to rule-based
  if (!responseText) {
    responseText = ruleBased(cleanMessage);
    mode = "rule-based";
  }

  // Add assistant response to history
  session.history.push({ role: "assistant", content: responseText });

  res.json({
    reply: responseText,
    mode,
    sessionId: sid,
    historyLength: session.history.length,
  });
});

// Clear session
app.delete("/api/session/:id", (req, res) => {
  sessions.delete(req.params.id);
  res.json({ cleared: true });
});

// Knowledge base endpoint (for frontend quick buttons)
app.get("/api/knowledge/summary", (req, res) => {
  const kb = knowledgeBase;
  res.json({
    schools: Object.keys(kb.schools).map((k) => ({
      code: k,
      name: kb.schools[k].full_name,
      minNet: kb.schools[k].min_net_score,
    })),
    testFormat: kb.admission_test.test_format,
    meritFormula: kb.merit_calculation.formula,
  });
});

// Serve frontend for all other routes
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// ── Start Server ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 NUST Admission Chatbot Server running on http://localhost:${PORT}`);
  console.log(`📊 Mode: Will attempt Ollama at ${OLLAMA_URL}, fallback to rule-based`);
  console.log(`🤖 Model: ${OLLAMA_MODEL}`);
  console.log(`\nQuick Start:`);
  console.log(`  1. Install Ollama: https://ollama.ai`);
  console.log(`  2. Pull model: ollama pull ${OLLAMA_MODEL}`);
  console.log(`  3. Start chatting at http://localhost:${PORT}\n`);
});
