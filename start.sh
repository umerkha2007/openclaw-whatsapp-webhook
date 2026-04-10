#!/bin/bash
# WhatsApp Webhook Server - Linux/Mac Startup Script

echo "Starting WhatsApp Webhook Server..."
echo ""

# Set environment variables (customize these)
export WEBHOOK_PORT=3001
export WEBHOOK_TOKEN=your-secret-token-here
export ASSUME_SUCCESS_ON_TIMEOUT=true

# Start the server
node server.mjs
