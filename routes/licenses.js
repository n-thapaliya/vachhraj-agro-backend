import express from 'express';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

// Get all licenses
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM licenses ORDER BY id ASC');
    
    // Dynamically calculate status in query or in javascript code
    const today = new Date();
    today.setHours(0,0,0,0);

    const licenses = result.rows.map(row => {
      const expDate = new Date(row.expiry_date);
      expDate.setHours(0,0,0,0);
      const diffTime = expDate - today;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      let status = 'Active';
      if (diffDays <= 0) {
        status = 'Expired';
      } else if (diffDays <= 60) {
        status = 'Warning';
      }

      return {
        id: row.id,
        name: row.name,
        licenseNo: row.license_no,
        authority: row.authority,
        issueDate: row.issue_date.toISOString().split('T')[0],
        expiryDate: row.expiry_date.toISOString().split('T')[0],
        status: status
      };
    });

    res.json(licenses);
  } catch (error) {
    console.error('Error fetching licenses:', error);
    res.status(500).json({ error: 'Failed to retrieve licenses.' });
  }
});

// Update license details
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { licenseNo, authority, issueDate, expiryDate } = req.body;

  if (!licenseNo || !authority || !issueDate || !expiryDate) {
    return res.status(400).json({ error: 'Required fields missing.' });
  }

  try {
    const checkLicense = await pool.query('SELECT 1 FROM licenses WHERE id = $1', [id]);
    if (checkLicense.rowCount === 0) {
      return res.status(404).json({ error: 'License not found.' });
    }

    // Determine status
    const today = new Date();
    today.setHours(0,0,0,0);
    const expDate = new Date(expiryDate);
    expDate.setHours(0,0,0,0);
    const diffTime = expDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    let status = 'Active';
    if (diffDays <= 0) {
      status = 'Expired';
    } else if (diffDays <= 60) {
      status = 'Warning';
    }

    const result = await pool.query(
      `UPDATE licenses 
       SET license_no = $1, authority = $2, issue_date = $3, expiry_date = $4, status = $5
       WHERE id = $6
       RETURNING *`,
      [licenseNo, authority, issueDate, expiryDate, status, id]
    );

    const row = result.rows[0];
    const updatedLicense = {
      id: row.id,
      name: row.name,
      licenseNo: row.license_no,
      authority: row.authority,
      issueDate: row.issue_date.toISOString().split('T')[0],
      expiryDate: row.expiry_date.toISOString().split('T')[0],
      status: row.status
    };

    res.json(updatedLicense);
  } catch (error) {
    console.error('Error updating license:', error);
    res.status(500).json({ error: 'Failed to update license.' });
  }
});

export default router;
