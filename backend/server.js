// Must be the first import so env vars are set before other modules load
import './config/env.js';
import { createApp } from './app.js';
import connectDB, { createIndexes } from './config/db.js';
import { initializeAllKeys, upgradeValues } from './crypto/keyManager.js';

// Connect to database and initialize encryption keys
const startServer = async () => {
  await connectDB();
  const { changed } = await initializeAllKeys();
  // While Render switches over, the previous version still writes with the old
  // key for a moment. Those records are picked up here, or at the next start.
  if (changed) setTimeout(() => { upgradeValues().catch(console.error); }, 5 * 60 * 1000).unref();
  for (const problem of await createIndexes()) {
    console.error(`[Database] Index not created for ${problem}`);
  }
};

const app = createApp();

const PORT = process.env.PORT || 5000;

startServer().then(() => {
  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Kill the process and try again.`);
      process.exit(1);
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });

  // Only register graceful shutdown in production
  // In dev, nodemon handles restart — SIGTERM handler kills in-flight requests
  if (process.env.NODE_ENV === 'production') {
    const shutdown = () => {
      console.log('\n[Server] Shutting down gracefully...');
      server.close(() => { process.exit(0); });
      setTimeout(() => process.exit(0), 5000);
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  }

}).catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
