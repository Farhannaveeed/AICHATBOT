#!/bin/bash

echo ""
echo "========================================="
echo "  NUST Admission Helper Chatbot"
echo "  Local AI - No Cloud - No GPU"
echo "========================================="
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js is not installed!"
    echo "Download from: https://nodejs.org"
    exit 1
fi
echo "[OK] Node.js: $(node --version)"

# Install deps
cd backend
if [ ! -d "node_modules" ]; then
    echo "[INFO] Installing dependencies..."
    npm install
    echo "[OK] Dependencies installed!"
fi

# Check Ollama
if curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
    echo "[OK] Ollama running - AI Mode ENABLED!"
else
    echo "[WARN] Ollama not detected - Using Rule-Based Mode"
    echo "[TIP] Install Ollama: https://ollama.ai"
    echo "[TIP] Then: ollama pull llama3.2:3b"
fi

echo ""
echo "Starting at http://localhost:3000"
echo ""

# Open browser
if [[ "$OSTYPE" == "darwin"* ]]; then
    open http://localhost:3000 &
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    xdg-open http://localhost:3000 &
fi

node server.js
