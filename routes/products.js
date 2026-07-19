import express from 'express';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

// Apply authMiddleware to all product routes
router.use(authMiddleware);

// Get all products
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY name ASC');
    // Map database snake_case properties to camelCase expected by the frontend UI
    const products = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      unit: row.unit,
      costPrice: parseFloat(row.cost_price),
      sellingPrice: parseFloat(row.selling_price),
      batchNo: row.batch_no,
      expiryDate: row.expiry_date ? row.expiry_date.toISOString().split('T')[0] : '',
      reorderLevel: row.reorder_level,
      location: row.location
    }));
    res.json(products);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Failed to retrieve products.' });
  }
});

// Add new product
router.post('/', async (req, res) => {
  const { name, category, quantity, unit, costPrice, sellingPrice, batchNo, expiryDate, reorderLevel, location } = req.body;

  if (!name || !category || quantity === undefined || !unit || costPrice === undefined || sellingPrice === undefined) {
    return res.status(400).json({ error: 'Required fields missing.' });
  }

  // Generate ID if not provided
  const id = 'p-' + Math.random().toString(36).substr(2, 9);

  try {
    const result = await pool.query(
      `INSERT INTO products (id, name, category, quantity, unit, cost_price, selling_price, batch_no, expiry_date, reorder_level, location)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [id, name, category, quantity, unit, costPrice, sellingPrice, batchNo, expiryDate || null, reorderLevel || 5, location]
    );

    const row = result.rows[0];
    const newProduct = {
      id: row.id,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      unit: row.unit,
      costPrice: parseFloat(row.cost_price),
      sellingPrice: parseFloat(row.selling_price),
      batchNo: row.batch_no,
      expiryDate: row.expiry_date ? row.expiry_date.toISOString().split('T')[0] : '',
      reorderLevel: row.reorder_level,
      location: row.location
    };
    
    res.status(201).json(newProduct);
  } catch (error) {
    console.error('Error adding product:', error);
    res.status(500).json({ error: 'Failed to add product.' });
  }
});

// Update product
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, category, quantity, unit, costPrice, sellingPrice, batchNo, expiryDate, reorderLevel, location } = req.body;

  try {
    const checkProduct = await pool.query('SELECT 1 FROM products WHERE id = $1', [id]);
    if (checkProduct.rowCount === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const result = await pool.query(
      `UPDATE products 
       SET name = $1, category = $2, quantity = $3, unit = $4, cost_price = $5, selling_price = $6, batch_no = $7, expiry_date = $8, reorder_level = $9, location = $10
       WHERE id = $11
       RETURNING *`,
      [name, category, quantity, unit, costPrice, sellingPrice, batchNo, expiryDate || null, reorderLevel, location, id]
    );

    const row = result.rows[0];
    const updatedProduct = {
      id: row.id,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      unit: row.unit,
      costPrice: parseFloat(row.cost_price),
      sellingPrice: parseFloat(row.selling_price),
      batchNo: row.batch_no,
      expiryDate: row.expiry_date ? row.expiry_date.toISOString().split('T')[0] : '',
      reorderLevel: row.reorder_level,
      location: row.location
    };

    res.json(updatedProduct);
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

// Delete product
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const checkProduct = await pool.query('SELECT 1 FROM products WHERE id = $1', [id]);
    if (checkProduct.rowCount === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    await pool.query('DELETE FROM products WHERE id = $1', [id]);
    res.json({ success: true, message: 'Product deleted successfully.' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

export default router;
