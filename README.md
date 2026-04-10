# WhatsApp Webhook Server for OpenClaw

A standalone HTTP webhook server that receives POST requests and sends WhatsApp messages via OpenClaw CLI.

## Features

- ✅ Simple HTTP API for sending WhatsApp messages
- ✅ Token-based authentication
- ✅ Batch message support
- ✅ Health check endpoint
- ✅ CORS enabled
- ✅ Configurable timeout handling
- ✅ Zero dependencies (uses Node.js built-ins only)

## Prerequisites

1. **OpenClaw** must be installed and accessible via CLI
   - Install from: https://openclaw.ai
   - Or use global install: `npm install -g openclaw`

2. **OpenClaw Gateway** must be running
   ```bash
   openclaw gateway run
   ```

3. **WhatsApp Channel** must be logged in
   ```bash
   openclaw channels login --channel whatsapp
   ```

## Installation

1. Copy this entire `whatsapp-webhook` folder to your deployment location

2. No npm install needed! (Uses only Node.js built-in modules)

## Configuration

Create a `.env` file (optional) or set environment variables:

```bash
# Server Configuration
WEBHOOK_PORT=3001                          # Port to listen on
WEBHOOK_TOKEN=your-secret-token-here       # Auth token for requests

# OpenClaw Configuration
OPENCLAW_CLI=openclaw                      # OpenClaw CLI command
COMMAND_TIMEOUT=30000                      # Command timeout in ms
ASSUME_SUCCESS_ON_TIMEOUT=true             # Treat timeout as success
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `WEBHOOK_PORT` | `3001` | HTTP server port |
| `WEBHOOK_TOKEN` | `your-secret-token-here` | Authentication token |
| `OPENCLAW_CLI` | `openclaw` | OpenClaw CLI command (use `pnpm openclaw` if running from OpenClaw repo) |
| `COMMAND_TIMEOUT` | `30000` | Timeout in milliseconds |
| `ASSUME_SUCCESS_ON_TIMEOUT` | `false` | Assume message sent on timeout |

## Usage

### Start the Server

**Linux/Mac:**
```bash
node server.mjs
```

**Windows:**
```powershell
node server.mjs
```

**With custom configuration:**
```bash
WEBHOOK_PORT=8080 WEBHOOK_TOKEN=my-secret node server.mjs
```

**Windows PowerShell:**
```powershell
$env:WEBHOOK_PORT='8080'
$env:WEBHOOK_TOKEN='my-secret'
$env:ASSUME_SUCCESS_ON_TIMEOUT='true'
node server.mjs
```

### API Endpoints

#### 1. Send Message(s)

**Endpoint:** `POST /send`

**Headers:**
```
Content-Type: application/json
```

**Request Body (Single Message):**
```json
{
  "token": "your-secret-token-here",
  "messages": {
    "to": "+1234567890",
    "text": "Hello from webhook!"
  }
}
```

**Request Body (Multiple Messages):**
```json
{
  "token": "your-secret-token-here",
  "messages": [
    {
      "to": "+1234567890",
      "text": "Hello!"
    },
    {
      "to": "+0987654321",
      "text": "Hi there!",
      "accountId": "optional-account-id"
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "sent": 1,
  "failed": 0,
  "results": [
    {
      "success": true,
      "to": "+1234567890",
      "messageId": "msg_123",
      "note": "Command timed out after 30000ms, assuming success"
    }
  ]
}
```

#### 2. Health Check

**Endpoint:** `GET /health`

**Response:**
```json
{
  "status": "ok",
  "service": "whatsapp-webhook",
  "timestamp": "2026-04-10T22:30:00.000Z"
}
```

### cURL Examples

**Linux/Mac:**
```bash
curl -X POST http://localhost:3001/send \
  -H "Content-Type: application/json" \
  -d '{
    "token": "your-secret-token-here",
    "messages": {
      "to": "+1234567890",
      "text": "Hello from cURL!"
    }
  }'
```

**Windows PowerShell:**
```powershell
curl.exe -X POST http://localhost:3001/send `
  -H "Content-Type: application/json" `
  -d '{\"token\": \"your-secret-token-here\", \"messages\": {\"to\": \"+1234567890\", \"text\": \"Hello!\"}}'
```

**Windows CMD:**
```cmd
curl -X POST http://localhost:3001/send ^
  -H "Content-Type: application/json" ^
  -d "{\"token\": \"your-secret-token-here\", \"messages\": {\"to\": \"+1234567890\", \"text\": \"Hello!\"}}"
```

### Node.js Example

```javascript
const response = await fetch('http://localhost:3001/send', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    token: 'your-secret-token-here',
    messages: {
      to: '+1234567890',
      text: 'Hello from Node.js!'
    }
  })
});

const result = await response.json();
console.log(result);
```

### Python Example

```python
import requests

response = requests.post(
    'http://localhost:3001/send',
    json={
        'token': 'your-secret-token-here',
        'messages': {
            'to': '+1234567890',
            'text': 'Hello from Python!'
        }
    }
)

print(response.json())
```

## Deployment

### Deploy Anywhere

This server has **zero dependencies** and runs on any platform with Node.js 18+:

- VPS (DigitalOcean, Linode, AWS EC2)
- Docker containers
- Serverless (with persistent gateway)
- Local machines
- Raspberry Pi

### Using PM2 (Production)

```bash
# Install PM2
npm install -g pm2

# Start the server
pm2 start server.mjs --name whatsapp-webhook

# Save PM2 configuration
pm2 save

# Setup auto-restart on boot
pm2 startup
```

### Using Docker

Create `Dockerfile`:
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY server.mjs .
COPY package.json .
EXPOSE 3001
CMD ["node", "server.mjs"]
```

Build and run:
```bash
docker build -t whatsapp-webhook .
docker run -d -p 3001:3001 \
  -e WEBHOOK_TOKEN=your-secret \
  -e ASSUME_SUCCESS_ON_TIMEOUT=true \
  whatsapp-webhook
```

## Troubleshooting

### Server returns success but message not sent

Make sure:
1. OpenClaw gateway is running: `openclaw gateway status`
2. WhatsApp is logged in: `openclaw channels status --channel whatsapp`
3. Test CLI directly: `openclaw message send --target "+1234567890" --message "Test"`

### Command timeout errors

If messages are sent but webhook reports timeout:
1. Set `ASSUME_SUCCESS_ON_TIMEOUT=true`
2. Increase `COMMAND_TIMEOUT` (e.g., 60000 for 60 seconds)
3. Check OpenClaw gateway logs for issues

### Port already in use

Change the port:
```bash
WEBHOOK_PORT=8080 node server.mjs
```

## Security Notes

1. **Change the default token** in production
2. Use HTTPS in production (reverse proxy via nginx/Caddy)
3. Implement rate limiting for production use
4. Keep your `.env` file private (not in git)
5. Run behind a firewall/VPN if possible

## License

MIT
