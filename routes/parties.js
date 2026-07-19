import express from 'express';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

// Apply authMiddleware to all party routes
router.use(authMiddleware);

// 1. Get all parties with aggregated totals
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.*, 
             COALESCE(SUM(pay.total_amount), 0)::numeric::double precision as total_spent,
             COALESCE(SUM(pay.paid_amount), 0)::numeric::double precision as total_paid,
             COALESCE(SUM(pay.balance_amount), 0)::numeric::double precision as total_balance
      FROM parties p
      LEFT JOIN party_payments pay ON p.id = pay.party_id
      GROUP BY p.id
      ORDER BY p.name ASC
    `);
    
    // Map snake_case to camelCase properties for frontend consistency
    const parties = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      contactPerson: row.contact_person,
      category: row.category || 'Mixed',
      phone: row.phone,
      email: row.email,
      address: row.address,
      gstin: row.gstin,
      totalSpent: row.total_spent,
      totalPaid: row.total_paid,
      totalBalance: row.total_balance
    }));
    
    res.json(parties);
  } catch (error) {
    console.error('Error fetching parties:', error);
    res.status(500).json({ error: 'Failed to retrieve parties list.' });
  }
});

// 2. Add new party
router.post('/', async (req, res) => {
  const { name, contactPerson, category, phone, email, address, gstin } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Party/Supplier name is required.' });
  }

  // Generate ID
  const id = 'party-' + Math.random().toString(36).substr(2, 9);

  try {
    const result = await pool.query(
      `INSERT INTO parties (id, name, contact_person, category, phone, email, address, gstin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [id, name, contactPerson || '', category || 'Mixed', phone || '', email || '', address || '', gstin || '']
    );

    const row = result.rows[0];
    const newParty = {
      id: row.id,
      name: row.name,
      contactPerson: row.contact_person,
      category: row.category,
      phone: row.phone,
      email: row.email,
      address: row.address,
      gstin: row.gstin,
      totalSpent: 0,
      totalPaid: 0,
      totalBalance: 0
    };

    res.status(201).json(newParty);
  } catch (error) {
    console.error('Error creating party:', error);
    res.status(500).json({ error: 'Failed to create supplier profile.' });
  }
});

// 3. Update party
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, contactPerson, category, phone, email, address, gstin } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Party/Supplier name is required.' });
  }

  try {
    const checkParty = await pool.query('SELECT 1 FROM parties WHERE id = $1', [id]);
    if (checkParty.rowCount === 0) {
      return res.status(404).json({ error: 'Supplier not found.' });
    }

    const result = await pool.query(
      `UPDATE parties 
       SET name = $1, contact_person = $2, category = $3, phone = $4, email = $5, address = $6, gstin = $7
       WHERE id = $8
       RETURNING *`,
      [name, contactPerson || '', category || 'Mixed', phone || '', email || '', address || '', gstin || '', id]
    );

    const row = result.rows[0];
    
    // Fetch aggregated sums to keep stats intact in response
    const statsResult = await pool.query(`
      SELECT COALESCE(SUM(total_amount), 0)::numeric::double precision as spent,
             COALESCE(SUM(paid_amount), 0)::numeric::double precision as paid,
             COALESCE(SUM(balance_amount), 0)::numeric::double precision as balance
      FROM party_payments
      WHERE party_id = $1
    `, [id]);
    const statsRow = statsResult.rows[0];

    const updatedParty = {
      id: row.id,
      name: row.name,
      contactPerson: row.contact_person,
      category: row.category,
      phone: row.phone,
      email: row.email,
      address: row.address,
      gstin: row.gstin,
      totalSpent: statsRow.spent,
      totalPaid: statsRow.paid,
      totalBalance: statsRow.balance
    };

    res.json(updatedParty);
  } catch (error) {
    console.error('Error updating party:', error);
    res.status(500).json({ error: 'Failed to update supplier profile.' });
  }
});

// 4. Delete party
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const checkParty = await pool.query('SELECT 1 FROM parties WHERE id = $1', [id]);
    if (checkParty.rowCount === 0) {
      return res.status(404).json({ error: 'Supplier not found.' });
    }

    await pool.query('DELETE FROM parties WHERE id = $1', [id]);
    res.json({ success: true, message: 'Supplier deleted successfully.' });
  } catch (error) {
    console.error('Error deleting party:', error);
    res.status(500).json({ error: 'Failed to delete supplier profile.' });
  }
});

// 5. Get payment/purchase ledger for a party
router.get('/:id/payments', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `SELECT * FROM party_payments 
       WHERE party_id = $1 
       ORDER BY date DESC, id DESC`,
      [id]
    );

    const ledger = result.rows.map(row => ({
      id: row.id,
      partyId: row.party_id,
      date: row.date.toISOString().split('T')[0],
      description: row.description,
      totalAmount: parseFloat(row.total_amount),
      paidAmount: parseFloat(row.paid_amount),
      balanceAmount: parseFloat(row.balance_amount),
      paymentMode: row.payment_mode,
      remarks: row.remarks
    }));

    res.json(ledger);
  } catch (error) {
    console.error('Error fetching party payments:', error);
    res.status(500).json({ error: 'Failed to retrieve payment ledger.' });
  }
});

// 6. Log a new purchase / payment entry
router.post('/payments', async (req, res) => {
  const { partyId, date, description, totalAmount, paidAmount, paymentMode, remarks } = req.body;

  if (!partyId || !description || totalAmount === undefined || paidAmount === undefined || !paymentMode) {
    return res.status(400).json({ error: 'Required fields missing for ledger entry.' });
  }

  const checkParty = await pool.query('SELECT 1 FROM parties WHERE id = $1', [partyId]);
  if (checkParty.rowCount === 0) {
    return res.status(404).json({ error: 'Supplier profile not found.' });
  }

  // Generate ID
  const id = 'pp-' + Math.random().toString(36).substr(2, 9);
  
  // Compute balance
  const balance = parseFloat(totalAmount) - parseFloat(paidAmount);
  const dateStr = date || new Date().toISOString().split('T')[0];

  try {
    const result = await pool.query(
      `INSERT INTO party_payments (id, party_id, date, description, total_amount, paid_amount, balance_amount, payment_mode, remarks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [id, partyId, dateStr, description, totalAmount, paidAmount, balance, paymentMode, remarks || '']
    );

    const row = result.rows[0];
    const newEntry = {
      id: row.id,
      partyId: row.party_id,
      date: row.date.toISOString().split('T')[0],
      description: row.description,
      totalAmount: parseFloat(row.total_amount),
      paidAmount: parseFloat(row.paid_amount),
      balanceAmount: parseFloat(row.balance_amount),
      paymentMode: row.payment_mode,
      remarks: row.remarks
    };

    res.status(201).json(newEntry);
  } catch (error) {
    console.error('Error creating party payment entry:', error);
    res.status(500).json({ error: 'Failed to log purchase/payment entry.' });
  }
});

export default router;
