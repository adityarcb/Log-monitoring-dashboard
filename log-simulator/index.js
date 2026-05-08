const net = require('net');

const COLLECTOR_HOST = process.env.COLLECTOR_HOST || 'log-collector';
const COLLECTOR_PORT = parseInt(process.env.COLLECTOR_PORT || '5000');
const MIN_INTERVAL = parseInt(process.env.MIN_INTERVAL || '500');   // ms
const MAX_INTERVAL = parseInt(process.env.MAX_INTERVAL || '3000');  // ms

const SERVICES = [
  'payment-service',
  'auth-service',
  'api-gateway',
  'user-service',
  'order-service',
  'notification-service',
  'inventory-service',
  'cache-service',
  'search-service',
  'billing-service',
];

const LOG_TEMPLATES = {
  DEBUG: [
    'Health check passed',
    'Cache hit for key user_session_{{id}}',
    'Request received: GET /api/v1/status',
    'Connection pool stats: active=3 idle=7 total=10',
    'Metrics collected: cpu=23% memory=45%',
    'Query executed in {{ms}}ms: SELECT * FROM users WHERE id={{id}}',
    'Loaded configuration from environment',
    'Worker thread {{id}} idle',
  ],
  INFO: [
    'User login successful: user_{{id}}@example.com',
    'Order #{{id}} created successfully, total=${{price}}',
    'Payment processed: txn_{{id}} amount=${{price}}',
    'Email notification sent to user_{{id}}@example.com',
    'New user registered: user_{{id}}',
    'Session started for client {{ip}}',
    'API response: 200 OK in {{ms}}ms',
    'Inventory updated: product_{{id}} qty={{qty}}',
    'Cache refreshed for region us-east-1',
    'Deployment v2.{{id}}.0 completed successfully',
  ],
  WARN: [
    'High memory usage detected: {{pct}}% of 4GB',
    'Slow query detected: {{ms}}ms for /api/orders',
    'Rate limit approaching: {{pct}}% of 1000 req/min',
    'Disk usage at {{pct}}%: /var/log partition',
    'Connection pool nearly exhausted: {{pct}}% in use',
    'Deprecated API endpoint called: /api/v1/legacy',
    'SSL certificate expires in 14 days',
    'Retry attempt 2/3 for external API call',
    'Response time degradation: p99={{ms}}ms (threshold: 500ms)',
    'Stale cache detected for key product_catalog',
  ],
  ERROR: [
    'Connection refused: upstream server at 10.0.1.{{id}}:8080',
    'Database query failed: connection timeout after {{ms}}ms',
    'Payment gateway error: txn_{{id}} declined - insufficient funds',
    'Authentication failed for user_{{id}}@example.com: invalid credentials',
    'File not found: /data/uploads/img_{{id}}.jpg',
    'API rate limit exceeded: 429 Too Many Requests from {{ip}}',
    'Null pointer exception in OrderProcessor.processPayment()',
    'Socket timeout: failed to connect to redis://cache:6379',
    'HTTP 503 Service Unavailable from inventory-service',
    'Failed to send email: SMTP connection refused',
  ],
  CRITICAL: [
    'OUT OF MEMORY: heap allocation failed, restarting service',
    'DATABASE DOWN: all connection attempts failed to primary cluster',
    'DISK FULL: /data partition at 99% — writes failing',
    'SECURITY BREACH: unauthorized access detected from {{ip}}',
    'DATA CORRUPTION: checksum mismatch in transaction log',
    'CASCADING FAILURE: 3+ dependent services unreachable',
    'SSL CERTIFICATE EXPIRED: all HTTPS traffic failing',
    'CLUSTER SPLIT: node-3 unreachable, quorum lost',
  ],
};

// Weighted distribution — more INFO/DEBUG, fewer CRITICAL
const LEVEL_WEIGHTS = [
  { level: 'DEBUG',    weight: 25 },
  { level: 'INFO',     weight: 40 },
  { level: 'WARN',     weight: 18 },
  { level: 'ERROR',    weight: 13 },
  { level: 'CRITICAL', weight: 4  },
];

function pickWeighted(weights) {
  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  let r = Math.random() * total;
  for (const item of weights) {
    r -= item.weight;
    if (r <= 0) return item.level;
  }
  return weights[weights.length - 1].level;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function fillTemplate(template) {
  return template
    .replace(/\{\{id\}\}/g, () => Math.floor(Math.random() * 9000 + 1000))
    .replace(/\{\{ms\}\}/g, () => Math.floor(Math.random() * 4500 + 50))
    .replace(/\{\{price\}\}/g, () => (Math.random() * 500 + 5).toFixed(2))
    .replace(/\{\{pct\}\}/g, () => Math.floor(Math.random() * 30 + 70))
    .replace(/\{\{qty\}\}/g, () => Math.floor(Math.random() * 100 + 1))
    .replace(/\{\{ip\}\}/g, () => `${10 + Math.floor(Math.random() * 240)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`);
}

function generateLog() {
  const now = new Date();
  const ts = now.getFullYear()
    + '-' + String(now.getMonth() + 1).padStart(2, '0')
    + '-' + String(now.getDate()).padStart(2, '0')
    + ' ' + String(now.getHours()).padStart(2, '0')
    + ':' + String(now.getMinutes()).padStart(2, '0')
    + ':' + String(now.getSeconds()).padStart(2, '0');

  const level = pickWeighted(LEVEL_WEIGHTS);
  const service = pick(SERVICES);
  const message = fillTemplate(pick(LOG_TEMPLATES[level]));

  return `${ts} ${level} ${service} ${message}`;
}

function randomInterval() {
  return Math.floor(Math.random() * (MAX_INTERVAL - MIN_INTERVAL)) + MIN_INTERVAL;
}

function sendLog(logLine) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    client.setTimeout(5000);

    client.connect(COLLECTOR_PORT, COLLECTOR_HOST, () => {
      client.write(logLine + '\n', () => {
        client.end();
      });
    });

    client.on('close', resolve);
    client.on('error', (err) => {
      client.destroy();
      reject(err);
    });
    client.on('timeout', () => {
      client.destroy();
      reject(new Error('Connection timeout'));
    });
  });
}

async function run() {
  console.log('╔══════════════════════════════════════════╗');
  console.log('║    📡 LogPulse Simulator Started         ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  Target : ${COLLECTOR_HOST}:${COLLECTOR_PORT}`);
  console.log(`║  Rate   : ${MIN_INTERVAL}-${MAX_INTERVAL}ms between logs`);
  console.log('╚══════════════════════════════════════════╝');

  let sent = 0;
  let errors = 0;

  while (true) {
    const log = generateLog();
    try {
      await sendLog(log);
      sent++;
      console.log(`[#${sent}] ${log}`);
    } catch (err) {
      errors++;
      console.error(`[ERROR] Send failed (${errors} total): ${err.message}`);
    }

    await new Promise(r => setTimeout(r, randomInterval()));
  }
}

run();
