import express from 'express';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

async function getLedger() {
  const [billsResult, paymentsResult] = await Promise.all([
    pool.query("SELECT id, bill_no, date, customer_name, customer_phone, customer_email, net_total FROM bills WHERE payment_mode = 'Credit' AND customer_phone <> '' ORDER BY date DESC"),
    pool.query('SELECT * FROM customer_payments ORDER BY date DESC, created_at DESC'),
  ]);
  const customers = new Map();
  billsResult.rows.forEach((bill) => {
    const row = customers.get(bill.customer_phone) || { id: bill.customer_phone, customerName: bill.customer_name, customerPhone: bill.customer_phone, customerEmail: bill.customer_email || '', balance: 0, history: [] };
    row.balance += Number(bill.net_total);
    row.history.push({ type: 'debit', amount: Number(bill.net_total), date: bill.date.toISOString().slice(0, 10), description: `Bill #${bill.bill_no}` });
    customers.set(bill.customer_phone, row);
  });
  paymentsResult.rows.forEach((payment) => {
    const row = customers.get(payment.customer_phone) || { id: payment.customer_phone, customerName: payment.customer_name, customerPhone: payment.customer_phone, customerEmail: '', balance: 0, history: [] };
    row.balance = Math.max(0, row.balance - Number(payment.amount));
    row.history.push({ type: 'credit', amount: Number(payment.amount), date: payment.date.toISOString().slice(0, 10), description: payment.remarks || 'Payment received' });
    customers.set(payment.customer_phone, row);
  });
  return [...customers.values()];
}

router.get('/', async (_req, res) => {
  try { res.json(await getLedger()); } catch (error) { console.error('Ledger read failed:', error); res.status(500).json({ error: 'Failed to retrieve customer ledger.' }); }
});

router.post('/payments', async (req, res) => {
  const { customerPhone, customerName, amount, remarks } = req.body;
  if (!customerPhone || !customerName || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({ error: 'Customer phone, name, and a valid amount are required.' });
  try {
    await pool.query('INSERT INTO customer_payments (id, customer_phone, customer_name, amount, remarks) VALUES ($1, $2, $3, $4, $5)', [`cp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, customerPhone, customerName, Number(amount), remarks || 'Payment received']);
    res.status(201).json(await getLedger());
  } catch (error) { console.error('Customer payment failed:', error); res.status(500).json({ error: 'Failed to record customer payment.' }); }
});

export default router;
