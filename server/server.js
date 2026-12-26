const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const connectDB = require('./config/db');
const { closeDB } = require('./config/db');
const User = require('./models/User');

const app = express();

// Ensure local uploads directory exists when not running on Vercel read-only FS
const uploadsDir = path.join(__dirname, 'uploads');
if (!process.env.VERCEL && !fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Lazy DB + Admin Seed initializer (works for both Node server and Vercel serverless)
let readyPromise = null;
async function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await connectDB();
      await seedAdmin();
    })();
  }
  try {
    await readyPromise;
  } catch (err) {
    readyPromise = null;
    throw err;
  }
}

app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await ensureReady();
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: 'Database initialization failed: ' + err.message });
  }
});

// Serve local fallback uploaded files when running locally
if (!process.env.VERCEL) {
  app.use('/uploads', express.static(uploadsDir));
}

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../client')));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/user'));
app.use('/api/applications', require('./routes/application'));
app.use('/api/admin', require('./routes/admin'));

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await ensureReady();
    res.json({ status: 'OK', database: 'Supabase/PostgreSQL', timestamp: new Date() });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// Global error handler (handles Multer & JSON errors cleanly)
app.use((err, req, res, next) => {
  if (err) {
    const status = err.status || (err.name === 'MulterError' ? 400 : 500);
    return res.status(status).json({ success: false, message: err.message || 'Server error' });
  }
  next();
});

// Seed admin user on startup
async function seedAdmin() {
  try {
    const adminExists = await User.findAdmin();
    if (!adminExists) {
      const adminEmail = process.env.ADMIN_EMAIL || 'admin@buspass.gov.in';
      const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
      await User.create({
        name: 'System Admin',
        mobile: '9999999999',
        email: adminEmail,
        password: adminPassword,
        role: 'admin'
      });
      console.log(`✅ Admin user created: ${adminEmail} / ${adminPassword}`);
    }
  } catch (err) {
    console.error('Seed error:', err.message);
  }
}

// Serve frontend for all non-API routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await ensureReady();

  const server = app.listen(PORT, () => {
    console.log(`\n🚌 Bus Pass Renewal System running on http://localhost:${PORT}`);
    console.log(`📋 Admin Panel: http://localhost:${PORT}/admin-login.html`);
    console.log(`🔍 Pass Verification: http://localhost:${PORT}/verify.html\n`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.ensureReady = ensureReady;
