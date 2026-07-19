import express from 'express';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

// Get all bills with their items
router.get('/', async (req, res) => {
  try {
    const billsResult = await pool.query('SELECT * FROM bills ORDER BY date DESC, bill_no DESC');
    const bills = billsResult.rows;

    const populatedBills = [];

    for (const bill of bills) {
      const itemsResult = await pool.query('SELECT * FROM bill_items WHERE bill_id = $1', [bill.id]);
      const items = itemsResult.rows.map(item => ({
        productId: item.product_id,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        price: parseFloat(item.price),
        taxRate: parseFloat(item.tax_rate),
        discountRate: parseFloat(item.discount_rate),
        subtotal: parseFloat(item.subtotal)
      }));

      populatedBills.push({
        id: bill.id,
        billNo: bill.bill_no,
        date: bill.date.toISOString().split('T')[0],
        customerName: bill.customer_name,
        customerNameGuj: bill.customer_name_guj,
        customerPhone: bill.customer_phone,
        customerEmail: bill.customer_email || '',
        paymentMode: bill.payment_mode,
        subtotal: parseFloat(bill.subtotal),
        discountAmount: parseFloat(bill.discount_amount),
        taxAmount: parseFloat(bill.tax_amount),
        netTotal: parseFloat(bill.net_total),
        remarks: bill.remarks,
        items
      });
    }

    res.json(populatedBills);
  } catch (error) {
    console.error('Error fetching bills:', error);
    res.status(500).json({ error: 'Failed to retrieve bills ledger.' });
  }
});

// Get unique customer details from prior bills
router.get('/customers', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT customer_name, customer_name_guj, customer_phone, customer_email
       FROM bills 
       WHERE customer_name IS NOT NULL AND customer_name != ''`
    );

    const customerMap = new Map();
    result.rows.forEach(row => {
      const key = row.customer_name.trim().toLowerCase();
      if (!customerMap.has(key)) {
        customerMap.set(key, {
          customerName: row.customer_name,
          customerNameGuj: row.customer_name_guj || '',
          customerPhone: row.customer_phone || '',
          customerEmail: row.customer_email || ''
        });
      } else {
        const existing = customerMap.get(key);
        if (!existing.customerNameGuj && row.customer_name_guj) {
          existing.customerNameGuj = row.customer_name_guj;
        }
        if (!existing.customerPhone && row.customer_phone) {
          existing.customerPhone = row.customer_phone;
        }
        if (!existing.customerEmail && row.customer_email) {
          existing.customerEmail = row.customer_email;
        }
      }
    });

    res.json(Array.from(customerMap.values()));
  } catch (error) {
    console.error('Error fetching old customers:', error);
    res.status(500).json({ error: 'Failed to retrieve customer history.' });
  }
});

// Create a new bill (transactional: creates invoice and decreases stock)
router.post('/', async (req, res) => {
  const { customerName, customerNameGuj, customerPhone, customerEmail, paymentMode, items, subtotal, discountAmount, taxAmount, netTotal, remarks } = req.body;

  if (!customerName || !paymentMode || !items || items.length === 0) {
    return res.status(400).json({ error: 'Invoice must contain customer name and at least one item.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Generate sequence based invoice number
    const countRes = await client.query('SELECT COUNT(*) FROM bills');
    const nextSeq = parseInt(countRes.rows[0].count) + 1;
    const billNo = `VAC-2026-${String(nextSeq).padStart(4, '0')}`;
    
    // 2. Generate random ID for invoice
    const billId = 'bill-' + Math.random().toString(36).substr(2, 9);
    const dateStr = new Date().toISOString().split('T')[0];

    // 3. Insert Invoice Header record
    const billResult = await client.query(
      `INSERT INTO bills (id, bill_no, date, customer_name, customer_name_guj, customer_phone, customer_email, payment_mode, subtotal, discount_amount, tax_amount, net_total, remarks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [billId, billNo, dateStr, customerName, customerNameGuj || customerName, customerPhone || '', customerEmail || '', paymentMode, subtotal, discountAmount, taxAmount, netTotal, remarks || '']
    );

    // 4. Process individual items and deduct corresponding stock quantities
    for (const item of items) {
      // Insert item
      await client.query(
        `INSERT INTO bill_items (bill_id, product_id, name, quantity, unit, price, tax_rate, discount_rate, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [billId, item.productId, item.name, item.quantity, item.unit, item.price, item.taxRate, item.discountRate, item.subtotal]
      );

      // Decrement product inventory (but keep it >= 0)
      const prodCheck = await client.query('SELECT quantity, name FROM products WHERE id = $1', [item.productId]);
      if (prodCheck.rowCount > 0) {
        const currentQty = prodCheck.rows[0].quantity;
        const newQty = Math.max(0, currentQty - item.quantity);
        
        await client.query(
          'UPDATE products SET quantity = $1 WHERE id = $2',
          [newQty, item.productId]
        );
      }
    }

    await client.query('COMMIT');
    
    // Construct response object
    const savedBill = {
      id: billId,
      billNo,
      date: dateStr,
      customerName,
      customerNameGuj: customerNameGuj || customerName,
      customerPhone: customerPhone || '',
      customerEmail: customerEmail || '',
      paymentMode,
      items,
      subtotal,
      discountAmount,
      taxAmount,
      netTotal,
      remarks: remarks || ''
    };

    res.status(201).json(savedBill);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating bill in transaction:', error);
    res.status(500).json({ error: 'Failed to create invoice. Transaction rolled back.' });
  } finally {
    client.release();
  }
});

export default router;
