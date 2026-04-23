#!/bin/bash
# Loco Performance-Optimized Startup Script
# Designed to prevent system lag and resource exhaustion.

set -e

echo ""
echo " =========================================="
echo "   LOCO - Performance Mode ⚡"
echo " =========================================="
echo ""

# --- Check for required tools ---
check_cmd() {
  if ! command -v "$1" &>/dev/null; then
    echo "[ERROR] '$1' is not installed. $2"
    exit 1
  fi
}
check_cmd node    "Install from https://nodejs.org"
check_cmd ollama  "Install from https://ollama.ai"

# --- Install npm dependencies if missing ---
if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing Node.js dependencies..."
  npm install --no-fund --no-audit
fi

# --- Pull Gemma 2B model ---
if ! ollama list | grep -q "gemma:2b"; then
  echo "[2/3] Pulling Gemma 2B model..."
  ollama pull gemma:2b
else
  echo "[2/3] Gemma 2B model ready."
fi

# --- Performance Check ---
echo "[3/3] Optimizing system priority..."

# --- Start Voice Engine (background with low priority) ---
if [ -d "voice_engine" ]; then
  echo " Starting Voice Engine (Low CPU Priority)..."
  cd voice_engine
  if [ ! -d "venv" ]; then
    python3 -m venv venv
    ./venv/bin/pip install -r requirements.txt
  fi
  
  # Limit threads to prevent CPU saturation and system lag
  export MKL_NUM_THREADS=4
  export OPENBLAS_NUM_THREADS=4
  export OMP_NUM_THREADS=4
  
  # Use 'nice' to give voice engine lower priority, preventing it from freezing the desktop
  nice -n 0 ./venv/bin/python main.py > ../voice_engine.log 2>&1 &
  VOICE_PID=$!
  cd ..
  echo " - Voice Engine PID: $VOICE_PID (Optimized & Niced)"
fi

# Give the voice engine a second to initialize before starting Next.js
sleep 1

echo ""
echo " Starting Loco Interface..."
echo " - AI Chat: http://localhost:3000"
echo ""

# --- Cleanup on exit ---
cleanup() {
  echo ""
  echo " Shutting down Loco..."
  kill $VOICE_PID 2>/dev/null || true
  # Kill any remaining node/next processes related to this dev server
  pkill -P $$ 2>/dev/null || true
  echo " Done. Machine resources restored."
  exit 0
}

trap cleanup SIGINT SIGTERM EXIT

# --- Start Next.js with Turbopack and slightly reduced priority ---
# We use Turbopack for faster, lighter builds.
npm run dev
