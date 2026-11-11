/**
 * Real-time SSE (Server-Sent Events) Service for AnimatePro Notifications
 * Provides persistent, authenticated, user-scoped notification streaming with
 * connection heartbeats and automatic client reconnection support.
 */
const logger = require('../../config/logger');

// Store active connections: Map<userId, Set<Response>>
const activeClients = new Map();

/**
 * Register a client SSE connection
 */
function registerClient(userId, res) {
  if (!activeClients.has(userId)) {
    activeClients.set(userId, new Set());
  }
  const clientSet = activeClients.get(userId);
  clientSet.add(res);

  logger.info(`SSE client registered for user ${userId}. Total user connections: ${clientSet.size}`);

  // Send initial connected handshake event
  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'connected', timestamp: new Date().toISOString() })}\n\n`);

  // Handle client disconnect
  res.on('close', () => {
    clientSet.delete(res);
    if (clientSet.size === 0) {
      activeClients.delete(userId);
    }
    logger.info(`SSE client disconnected for user ${userId}`);
  });
}

/**
 * Send an event to all active connections for a specific user
 */
function sendToUser(userId, eventName, data) {
  const clients = activeClients.get(userId);
  if (!clients || clients.size === 0) return 0;

  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  let sentCount = 0;

  for (const client of clients) {
    try {
      client.write(payload);
      sentCount++;
    } catch (err) {
      logger.warn(`Failed to write SSE to client of user ${userId}: ${err.message}`);
    }
  }
  return sentCount;
}

/**
 * Broadcast an event to all connected users
 */
function broadcast(eventName, data) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  let totalSent = 0;

  for (const [userId, clients] of activeClients.entries()) {
    for (const client of clients) {
      try {
        client.write(payload);
        totalSent++;
      } catch (err) {
        logger.warn(`Failed to broadcast SSE to user ${userId}: ${err.message}`);
      }
    }
  }
  return totalSent;
}

// Keep connections alive through proxies / load balancers with heartbeats
const heartbeatInterval = setInterval(() => {
  const comment = `: heartbeat ${Date.now()}\n\n`;
  for (const clients of activeClients.values()) {
    for (const client of clients) {
      try {
        client.write(comment);
      } catch {}
    }
  }
}, 25000);

if (heartbeatInterval.unref) {
  heartbeatInterval.unref();
}

module.exports = {
  registerClient,
  sendToUser,
  broadcast,
  getActiveConnectionsCount: () => {
    let count = 0;
    for (const set of activeClients.values()) count += set.size;
    return count;
  },
};
