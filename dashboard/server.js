const express = require('express');
const { MongoClient } = require('mongodb');
const path = require('path');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/logsdb';
const PORT = process.env.PORT || 3000;

const app = express();
let db;

// Connect to MongoDB with retry logic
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
      console.log('[Dashboard] Connected to MongoDB');
      return client;
    } catch (err) {
      retries++;
      console.log(`[Dashboard] MongoDB connection attempt ${retries}/${maxRetries}...`);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
  throw new Error('Failed to connect to MongoDB after maximum retries');
}

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// REST API: Get logs with filters
app.get('/api/logs', async (req, res) => {
  try {
    const { level, service, search, limit = 100 } = req.query;
    const query = {};

    if (level && level !== 'all') {
      query.level = level;
    }
    if (service && service !== 'all') {
      query.serviceName = service;
    }
    if (search) {
      query.message = { $regex: search, $options: 'i' };
    }

    const logs = await db.collection('logs')
      .find(query)
      .sort({ receivedAt: -1 })
      .limit(parseInt(limit))
      .toArray();

    res.json(logs);
  } catch (err) {
    console.error('[API Error] /api/logs:', err.message);
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

// REST API: Get alerts
app.get('/api/alerts', async (req, res) => {
  try {
    const { limit = 20 } = req.query;

    const alerts = await db.collection('alerts')
      .find({})
      .sort({ alertedAt: -1 })
      .limit(parseInt(limit))
      .toArray();

    res.json(alerts);
  } catch (err) {
    console.error('[API Error] /api/alerts:', err.message);
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

// REST API: Get error rate data (errors per minute for last 60 minutes)
app.get('/api/error-rate', async (req, res) => {
  try {
    const sixtyMinutesAgo = new Date(Date.now() - 60 * 60 * 1000);

    const pipeline = [
      {
        $match: {
          level: { $in: ['ERROR', 'CRITICAL'] },
          receivedAt: { $gte: sixtyMinutesAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$receivedAt' },
            month: { $month: '$receivedAt' },
            day: { $dayOfMonth: '$receivedAt' },
            hour: { $hour: '$receivedAt' },
            minute: { $minute: '$receivedAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1, '_id.hour': 1, '_id.minute': 1 } }
    ];

    const results = await db.collection('logs').aggregate(pipeline).toArray();

    // Build full 60-minute timeline
    const timeline = [];
    const now = new Date();
    for (let i = 59; i >= 0; i--) {
      const time = new Date(now.getTime() - i * 60 * 1000);
      const key = `${time.getUTCFullYear()}-${time.getUTCMonth() + 1}-${time.getUTCDate()}-${time.getUTCHours()}-${time.getUTCMinutes()}`;
      const match = results.find(r =>
        `${r._id.year}-${r._id.month}-${r._id.day}-${r._id.hour}-${r._id.minute}` === key
      );
      timeline.push({
        time: time.toISOString(),
        label: `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`,
        count: match ? match.count : 0
      });
    }

    res.json(timeline);
  } catch (err) {
    console.error('[API Error] /api/error-rate:', err.message);
    res.status(500).json({ error: 'Failed to fetch error rate' });
  }
});

// REST API: Get unique service names for filter dropdown
app.get('/api/services', async (req, res) => {
  try {
    const services = await db.collection('logs').distinct('serviceName');
    res.json(services);
  } catch (err) {
    console.error('[API Error] /api/services:', err.message);
    res.status(500).json({ error: 'Failed to fetch services' });
  }
});

// REST API: Get log statistics
app.get('/api/stats', async (req, res) => {
  try {
    const pipeline = [
      {
        $group: {
          _id: '$level',
          count: { $sum: 1 }
        }
      }
    ];

    const results = await db.collection('logs').aggregate(pipeline).toArray();
    const totalAlerts = await db.collection('alerts').countDocuments();
    const totalLogs = await db.collection('logs').countDocuments();

    const stats = {
      total: totalLogs,
      alerts: totalAlerts,
      byLevel: {}
    };

    results.forEach(r => {
      stats.byLevel[r._id] = r.count;
    });

    res.json(stats);
  } catch (err) {
    console.error('[API Error] /api/stats:', err.message);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Start server
async function start() {
  await connectMongo();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Dashboard] Server running on http://0.0.0.0:${PORT}`);
    console.log(`[Dashboard] Open http://localhost:${PORT} in your browser`);
  });
}

start().catch(err => {
  console.error('[Dashboard] Fatal error:', err.message);
  process.exit(1);
});
