@echo off
REM WhatsApp Webhook Server - Windows Startup Script

echo Starting WhatsApp Webhook Server...
echo.

REM Set environment variables (customize these)
set WEBHOOK_PORT=3001
set WEBHOOK_TOKEN=your-secret-token-here
set ASSUME_SUCCESS_ON_TIMEOUT=true

REM Start the server
node server.mjs

pause
