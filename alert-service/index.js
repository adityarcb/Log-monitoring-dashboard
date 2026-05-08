const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/logsdb';
const POLL_INTERVAL = 2000; // 2 seconds
const ALERT_WINDOW = 5000; // 5 seconds lookback

const alertedIds = new Set();
let db;

async function connectMongo() {
  const client = new MongoClient(MONGO_URI, {
    serverSelectionTimeoutMS: 30000,
    connectTimeoutMS: 30000,
  });

  let retries = 0;
  const maxRetries = 30;

  while (retries < maxRetries) {
    try {
      await client.connect();
      db = client.db();
      console.log('[Alert Service] Connected to MongoDB');
      return client;
    } catch (err) {
      retries++;
      console.log(`[Alert Service] MongoDB connection attempt ${retries}/${maxRetries}...`);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
  throw new Error('Failed to connect to MongoDB after maximum retries');
}

async function checkForAlerts() {
  try {
    const collection = db.collection('logs');
    const cutoff = new Date(Date.now() - ALERT_WINDOW);

    const alertLogs = await collection.find({
      level: { $in: ['ERROR', 'CRITICAL'] },
      receivedAt: { $gte: cutoff }
    }).sort({ receivedAt: -1 }).toArray();

    for (const log of alertLogs) {
      const logId = log._id.toString();
      if (!alertedIds.has(logId)) {
        alertedIds.add(logId);

        // Store alert in alerts collection
        await db.collection('alerts').insertOne({
          logId: log._id,
          level: log.level,
          serviceName: log.serviceName,
          message: log.message,
          timestamp: log.timestamp,
          alertedAt: new Date(),
        });

        const severity = log.level === 'CRITICAL' ? '🔴 CRITICAL' : '🟠 ERROR';
        console.log(`\n${'═'.repeat(60)}`);
        console.log(`  ${severity} ALERT`);
        console.log(`  Timestamp : ${log.timestamp}`);
        console.log(`  Service   : ${log.serviceName}`);
        console.log(`  Message   : ${log.message}`);
        console.log(`${'═'.repeat(60)}\n`);
      }
    }

    // Cleanup old IDs to prevent memory leak (keep last 10000)
    if (alertedIds.size > 10000) {
      const idsArray = Array.from(alertedIds);
      const toRemove = idsArray.slice(0, idsArray.length - 5000);
      toRemove.forEach(id => alertedIds.delete(id));
    }
  } catch (err) {
    console.error('[Alert Service] Error checking for alerts:', err.message);
  }
}

async function start() {
  await connectMongo();
  console.log(`[Alert Service] Polling for ERROR/CRITICAL logs every ${POLL_INTERVAL / 1000}s`);
  console.log(`[Alert Service] Alert window: last ${ALERT_WINDOW / 1000}s`);

  setInterval(checkForAlerts, POLL_INTERVAL);
}

start().catch(err => {
  console.error('[Alert Service] Fatal error:', err.message);
  process.exit(1);
});
