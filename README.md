# 🎓 NUST Admission Helper Chatbot
### NUST Local Chatbot Competition 2026 — Islamabad

> Run a smart AI chatbot entirely on your own laptop. No cloud. No GPU. Just you.

---

## ⚡ Quick Start (5 Minutes)

### Step 1 — Install Node.js
Download from: https://nodejs.org  
Choose **LTS version** (v18 or newer)

### Step 2 — Install Ollama (for AI mode)
Download from: https://ollama.ai  
After installing, open terminal and run:
```bash
ollama pull llama3.2:3b
```
> This is a ~2GB download. Works on CPU, fits in 8GB RAM.

### Step 3 — Run the Chatbot
```bash
# Navigate to the project folder
cd nust-chatbot

# Install dependencies
cd backend
npm install

# Start the server
node server.js
```

### Step 4 — Open in Browser
Go to: **http://localhost:3000**

---

## 🤖 How It Works

### Two-Mode Architecture:
```
User Input
    ↓
Backend Server (Express.js)
    ↓
Is Ollama Running?
    ├── YES → LLaMA 3.2 AI (with NUST knowledge prompt)
    └── NO  → Rule-Based Engine (instant, always works)
    ↓
Response to User
```

### AI Mode (with Ollama)
- Uses **LLaMA 3.2 3B** — runs on CPU, no GPU needed
- Full conversation context maintained per session
- Smart, natural language responses
- System prompt contains all NUST admission knowledge

### Rule-Based Mode (fallback — always works)
- Instant responses, no model needed
- Handles: fees, programs, NET format, eligibility, documents
- **Merit/aggregate calculator** with live computation
- Perfect for competition demo even if Ollama isn't running

---

## 📁 Project Structure
```
nust-chatbot/
├── backend/
│   ├── server.js          ← Main Express server
│   ├── package.json       ← Dependencies
│   └── .env               ← Configuration
├── frontend/
│   └── public/
│       └── index.html     ← Complete chat UI
└── data/
    └── nust_knowledge.json ← NUST knowledge base
```

---

## ⚙️ Configuration (.env)

```env
PORT=3000
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2:3b
```

### Lighter models for low RAM:
| Model | RAM Usage | Quality |
|-------|-----------|---------|
| `llama3.2:3b` | ~2.5GB | ⭐⭐⭐⭐ (recommended) |
| `phi3.5` | ~2.2GB | ⭐⭐⭐⭐ |
| `qwen2.5:3b` | ~2.3GB | ⭐⭐⭐⭐ |
| `gemma2:2b` | ~1.8GB | ⭐⭐⭐ |

---

## 🎯 Competition Requirements Compliance

| Requirement | Status |
|-------------|--------|
| RAM ≤ 8GB | ✅ LLaMA 3.2 3B uses ~2.5GB |
| CPU ≤ i5 13th Gen | ✅ Pure CPU inference via Ollama |
| No dGPU | ✅ No GPU required |
| Submit via Repo | ✅ Git-ready structure |
| Local execution | ✅ 100% local, no cloud calls |

---

## 💬 Features

- **Full Chat Interface** — Multi-turn conversation with session memory
- **Merit Calculator** — Live aggregate calculation with program suggestions
- **Quick Info Tab** — NET format, dates, fees, documents at a glance
- **Quick Chips** — One-click common questions
- **Smart Fallback** — Works even without Ollama
- **Mobile Friendly** — Responsive design
- **Rate Limiting** — 60 requests/minute per IP
- **Session Management** — Maintains chat context

---

## 🔧 Troubleshooting

**Port 3000 already in use?**
```bash
# Change port in .env
PORT=3001
```

**Ollama not responding?**
```bash
# Make sure Ollama is running
ollama serve

# In another terminal, verify model is pulled
ollama list
```

**Node not found?**
Download Node.js from https://nodejs.org

---

## 📊 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Server status & mode |
| `/api/chat` | POST | Send message, get reply |
| `/api/session/:id` | DELETE | Clear chat history |
| `/api/knowledge/summary` | GET | Knowledge base summary |

---

*Built for NUST Local Chatbot Competition 2026 — Islamabad*  
*nust.edu.pk | +92-51-90851000*
