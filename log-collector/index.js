const net = require('net');
const { createClient } = require('redis');

const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = process.env.REDIS_PORT || 6379;
const TCP_PORT = process.env.TCP_PORT || 5000;

let redisClient;

async function initRedis() {
  redisClient = createClient({
    socket: {
      host: REDIS_HOST,
      port: parseInt(REDIS_PORT),
      reconnectStrategy: (retries) => {
        if (retries > 20) return new Error('Max Redis reconnect attempts reached');
        return Math.min(retries * 200, 5000);
      }
    }
  });

  redisClient.on('error', (err) => console.error('[Redis Error]', err.message));
  redisClient.on('connect', () => console.log(`[Redis] Connected to ${REDIS_HOST}:${REDIS_PORT}`));

  await redisClient.connect();
}

async function startServer() {
  await initRedis();

  const server = net.createServer((socket) => {
    const remoteAddr = `${socket.remoteAddress}:${socket.remotePort}`;
    console.log(`[TCP] Client connected: ${remoteAddr}`);

    let buffer = '';

    socket.on('data', async (data) => {
      buffer += data.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop(); // Keep incomplete line in buffer

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.length === 0) continue;

        try {
          await redisClient.rPush('log-queue', trimmed);
          console.log(`[Received] ${trimmed}`);
        } catch (err) {
          console.error(`[Error] Failed to push to Redis: ${err.message}`);
        }
      }
    });

    socket.on('end', async () => {
      // Process any remaining data in buffer
      const trimmed = buffer.trim();
      if (trimmed.length > 0) {
        try {
          await redisClient.rPush('log-queue', trimmed);
          console.log(`[Received] ${trimmed}`);
        } catch (err) {
          console.error(`[Error] Failed to push to Redis: ${err.message}`);
        }
      }
      console.log(`[TCP] Client disconnected: ${remoteAddr}`);
    });

    socket.on('error', (err) => {
      console.error(`[TCP Error] ${remoteAddr}: ${err.message}`);
    });
  });

  server.listen(TCP_PORT, '0.0.0.0', () => {
    console.log(`[Log Collector] TCP server listening on port ${TCP_PORT}`);
    console.log(`[Log Collector] Forwarding logs to Redis at ${REDIS_HOST}:${REDIS_PORT}`);
  });

  server.on('error', (err) => {
    console.error(`[Server Error] ${err.message}`);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('[Startup Error]', err.message);
  process.exit(1);
});
