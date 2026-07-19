import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pool from './db.js';

import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import licenseRoutes from './routes/licenses.js';
import billRoutes from './routes/bills.js';
import statsRoutes from './routes/stats.js';
import partyRoutes from './routes/parties.js';
import mailRoutes from './routes/mail.js';
import ledgerRoutes from './routes/ledger.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/licenses', licenseRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/parties', partyRoutes);
app.use('/api/mail', mailRoutes);
app.use('/api/ledger', ledgerRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

// Start only after PostgreSQL is reachable. This makes a successful startup
// meaningful instead of allowing the app to look healthy with a broken DB.
async function startServer() {
  try {
    const result = await pool.query('SELECT current_database() AS database, current_user AS user');
    const { database, user } = result.rows[0];
    console.log(`PostgreSQL connected: database "${database}" as user "${user}"`);
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Backend API Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('PostgreSQL connection failed. Check DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD in .env.');
    console.error(error.message);
    process.exit(1);
  }
}

startServer();
