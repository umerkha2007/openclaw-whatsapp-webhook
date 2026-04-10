#!/usr/bin/env node

/**
 * Simple WhatsApp Webhook Server for OpenClaw
 * 
 * This is a standalone HTTP server that receives webhook requests
 * and sends messages to WhatsApp using OpenClaw's CLI.
 * 
 * Usage:
 *   1. Make sure OpenClaw gateway is running
 *   2. Make sure you're logged into WhatsApp: openclaw channels login --channel whatsapp
 *   3. Start this server: node server.mjs
 *   4. Send POST requests to http://localhost:3001/send
 */

import { createServer } from 'node:http';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

// Configuration
const PORT = process.env.WEBHOOK_PORT || 3001;
const AUTH_TOKEN = process.env.WEBHOOK_TOKEN || 'your-secret-token-here';
const OPENCLAW_CLI = process.env.OPENCLAW_CLI || 'openclaw';
const COMMAND_TIMEOUT = parseInt(process.env.COMMAND_TIMEOUT || '30000');
const ASSUME_SUCCESS_ON_TIMEOUT = process.env.ASSUME_SUCCESS_ON_TIMEOUT === 'true';

/**
 * Parse JSON request body
 */
async function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error(`Invalid JSON: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Send a message to WhatsApp using OpenClaw CLI
 */
async function sendWhatsAppMessage(to, text, accountId) {
  const escapedText = text.replace(/"/g, '\\"');
  const accountArg = accountId ? `--account-id "${accountId}"` : '';
  
  const command = `${OPENCLAW_CLI} message send --target "${to}" --message "${escapedText}" ${accountArg} --json`;
  
  console.log(`[${new Date().toISOString()}] Sending to ${to}`);
  console.log(`[${new Date().toISOString()}] Command: ${command}`);
  
  try {
    const { stdout, stderr } = await execAsync(command, {
      timeout: COMMAND_TIMEOUT,
      maxBuffer: 1024 * 1024
    });
    
    // Log outputs for debugging
    if (stderr) {
      console.log('[DEBUG] stderr:', stderr);
    }
    console.log('[DEBUG] stdout:', stdout);
    
    // Try to parse JSON output
    try {
      const result = JSON.parse(stdout);
      return {
        success: true,
        messageId: result.messageId || result.id,
        to,
        result
      };
    } catch {
      // If not valid JSON, check for success indicators in output
      const successIndicators = ['sent', 'success', 'delivered', 'queued'];
      const isSuccess = successIndicators.some(indicator => 
        stdout.toLowerCase().includes(indicator)
      );
      
      return {
        success: isSuccess,
        to,
        output: stdout
      };
    }
  } catch (error) {
    // execAsync throws on non-zero exit code, but check if message was actually sent
    console.log(`[DEBUG] Caught error for ${to}:`, error.message);
    
    // Check if this is a timeout error
    const isTimeout = error.killed && error.signal === 'SIGTERM';
    
    if (isTimeout) {
      console.log(`[DEBUG] Command timed out after ${COMMAND_TIMEOUT}ms`);
      
      if (ASSUME_SUCCESS_ON_TIMEOUT) {
        console.log('[DEBUG] Assuming success on timeout (ASSUME_SUCCESS_ON_TIMEOUT=true)');
        return {
          success: true,
          to,
          note: `Command timed out after ${COMMAND_TIMEOUT}ms, assuming success`
        };
      }
    }
    
    // Check stdout/stderr from error object
    const stdout = error.stdout || '';
    const stderr = error.stderr || '';
    
    console.log('[DEBUG] Error stdout:', stdout);
    console.log('[DEBUG] Error stderr:', stderr);
    
    // Try to parse JSON from stdout even on error
    try {
      const result = JSON.parse(stdout);
      // If we got valid JSON, consider it a success
      return {
        success: true,
        messageId: result.messageId || result.id,
        to,
        result,
        note: 'Command exited with error but produced valid response'
      };
    } catch {
      // Check if output indicates success despite error code
      const combinedOutput = stdout + stderr;
      const successIndicators = ['sent', 'success', 'delivered', 'queued'];
      const isSuccess = successIndicators.some(indicator => 
        combinedOutput.toLowerCase().includes(indicator)
      );
      
      if (isSuccess) {
        return {
          success: true,
          to,
          output: stdout || stderr,
          note: 'Command exited with error but output indicates success'
        };
      }
      
      return {
        success: false,
        error: error.message,
        to,
        stdout,
        stderr
      };
    }
  }
}

/**
 * Main request handler
 */
async function handleRequest(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Health check
  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      service: 'whatsapp-webhook',
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // Main webhook endpoint
  if (req.url === '/send' && req.method === 'POST') {
    try {
      const payload = await parseJsonBody(req);

      // Check authentication
      if (payload.token !== AUTH_TOKEN) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      // Normalize messages to array
      const messages = Array.isArray(payload.messages) ? payload.messages : [payload.messages];

      if (messages.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'No messages provided' }));
        return;
      }

      console.log(`[${new Date().toISOString()}] Processing ${messages.length} message(s)`);

      // Send all messages
      const results = [];
      let sent = 0;
      let failed = 0;

      for (const msg of messages) {
        if (!msg.to || !msg.text) {
          failed++;
          results.push({
            to: msg.to || 'unknown',
            error: 'Missing "to" or "text" field'
          });
          continue;
        }

        const result = await sendWhatsAppMessage(msg.to, msg.text, msg.accountId);
        
        if (result.success) {
          sent++;
        } else {
          failed++;
        }
        
        results.push(result);
      }

      // Return response
      const response = {
        success: failed === 0,
        sent,
        failed,
        results
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(response, null, 2));

      console.log(`[${new Date().toISOString()}] Completed: sent=${sent}, failed=${failed}`);
    } catch (error) {
      console.error('Request error:', error.message);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }

  // 404 for other routes
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}

/**
 * Start server
 */
const server = createServer(handleRequest);

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('🚀 WhatsApp Webhook Server for OpenClaw');
  console.log('========================================');
  console.log(`Listening on: http://localhost:${PORT}`);
  console.log('');
  console.log('Endpoints:');
  console.log(`  POST http://localhost:${PORT}/send - Send WhatsApp messages`);
  console.log(`  GET  http://localhost:${PORT}/health - Health check`);
  console.log('');
  console.log('Configuration:');
  console.log(`  Auth token: ${AUTH_TOKEN}`);
  console.log(`  OpenClaw CLI: ${OPENCLAW_CLI}`);
  console.log(`  Command timeout: ${COMMAND_TIMEOUT}ms`);
  console.log(`  Assume success on timeout: ${ASSUME_SUCCESS_ON_TIMEOUT}`);
  console.log('');
  console.log('Example usage:');
  console.log(`  curl -X POST http://localhost:${PORT}/send \\`);
  console.log(`    -H "Content-Type: application/json" \\`);
  console.log(`    -d '{"token": "${AUTH_TOKEN}", "messages": [{"to": "+1234567890", "text": "Hello!"}]}'`);
  console.log('');
  console.log('✅ Server is ready!');
  console.log('');
});

server.on('error', (err) => {
  console.error('Server error:', err);
  process.exit(1);
});
