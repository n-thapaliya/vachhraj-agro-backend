import express from 'express';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

// Get combined dashboard metrics
router.get('/', async (req, res) => {
  try {
    // 1. Fetch products
    const productsRes = await pool.query('SELECT * FROM products');
    const products = productsRes.rows;

    // 2. Fetch bills
    const billsRes = await pool.query('SELECT * FROM bills ORDER BY date DESC, bill_no DESC');
    const bills = billsRes.rows.map(b => ({
      ...b,
      date: b.date.toISOString().split('T')[0],
      netTotal: parseFloat(b.net_total),
      taxAmount: parseFloat(b.tax_amount),
      subtotal: parseFloat(b.subtotal)
    }));

    // 3. Fetch licenses
    const licensesRes = await pool.query('SELECT * FROM licenses');
    const today = new Date();
    today.setHours(0,0,0,0);
    const licenses = licensesRes.rows.map(row => {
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

    // 4. Calculations
    // Total sales revenue
    const totalRevenue = bills.reduce((acc, b) => acc + b.netTotal, 0);

    // Total unique customers
    const uniqueCustomers = new Set(bills.map(b => b.customer_name.trim().toLowerCase())).size;

    // Low stock count (quantity <= reorder_level)
    const lowStockProducts = products.filter(p => p.quantity <= p.reorder_level);

    // Critical licenses count (Warning or Expired)
    const criticalLicenses = licenses.filter(l => l.status === 'Warning' || l.status === 'Expired');

    // Expired products
    const todayStr = new Date().toISOString().split('T')[0];
    const expiredProducts = products.filter(p => p.expiry_date && p.expiry_date.toISOString().split('T')[0] < todayStr);

    // Near expiry products (next 60 days)
    const next60Days = new Date();
    next60Days.setDate(next60Days.getDate() + 60);
    const next60DaysStr = next60Days.toISOString().split('T')[0];
    
    const nearExpiryProducts = products.filter(p => {
      if (!p.expiry_date) return false;
      const expStr = p.expiry_date.toISOString().split('T')[0];
      return expStr >= todayStr && expStr <= next60DaysStr;
    });

    // Category wise valuation
    const categoryValuation = products.reduce((acc, p) => {
      const value = p.quantity * parseFloat(p.selling_price);
      acc[p.category] = (acc[p.category] || 0) + value;
      return acc;
    }, {});

    // Recent invoices (limit 5)
    const recentBills = bills.slice(0, 5).map(b => ({
      id: b.id,
      billNo: b.bill_no,
      date: b.date,
      customerName: b.customer_name,
      customerNameGuj: b.customer_name_guj,
      customerPhone: b.customer_phone,
      paymentMode: b.payment_mode,
      netTotal: b.netTotal
    }));

    // Smart Suggestions Engine
    const suggestions = [];

    // License warnings
    criticalLicenses.forEach(l => {
      if (l.status === 'Expired') {
        suggestions.push({
          type: 'danger',
          message: `CRITICAL: Your ${l.name} (${l.licenseNo}) has EXPIRED! Renew immediately to avoid regulatory penalties.`,
          action: 'Renew License'
        });
      } else {
        const days = Math.ceil((new Date(l.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
        suggestions.push({
          type: 'warning',
          message: `${l.name} (${l.licenseNo}) will expire in ${days} days. Prepare renewal documents.`,
          action: 'Renew License'
        });
      }
    });

    // Product Expirations
    expiredProducts.forEach(p => {
      const expStr = p.expiry_date.toISOString().split('T')[0];
      suggestions.push({
        type: 'danger',
        message: `EXPIRED STOCK: "${p.name}" (Batch ${p.batch_no}) expired on ${expStr}. Remove from shelves!`,
        action: 'Check Stock'
      });
    });

    nearExpiryProducts.forEach(p => {
      const expStr = p.expiry_date.toISOString().split('T')[0];
      const days = Math.ceil((new Date(expStr) - new Date()) / (1000 * 60 * 60 * 24));
      suggestions.push({
        type: 'warning',
        message: `EXPIRY ALERT: "${p.name}" (Batch ${p.batch_no}) expires in ${days} days. Sell or return to supplier.`,
        action: 'Check Stock'
      });
    });

    // Stock shortages
    lowStockProducts.forEach(p => {
      if (p.quantity === 0) {
        suggestions.push({
          type: 'danger',
          message: `OUT OF STOCK: "${p.name}" is completely sold out. Reorder immediately!`,
          action: 'Reorder'
        });
      } else {
        suggestions.push({
          type: 'info',
          message: `LOW STOCK: "${p.name}" is running low (${p.quantity} ${p.unit} remaining). Reorder threshold is ${p.reorder_level}.`,
          action: 'Reorder'
        });
      }
    });

    // Sales insights
    if (totalRevenue > 0) {
      // Find top selling products by joining bill_items
      const topItemsRes = await pool.query(
        `SELECT name, SUM(quantity) as total_qty 
         FROM bill_items 
         GROUP BY name 
         ORDER BY total_qty DESC 
         LIMIT 1`
      );
      if (topItemsRes.rowCount > 0) {
        const topProduct = topItemsRes.rows[0];
        suggestions.push({
          type: 'success',
          message: `HIGH DEMAND: "${topProduct.name}" is your top selling product (${topProduct.total_qty} units sold). Keep stock healthy.`,
          action: 'View Sales'
        });
      }

      // Seasonal advice (June)
      const currentMonth = new Date().getMonth(); // 5 = June
      if (currentMonth >= 5 && currentMonth <= 8) {
        suggestions.push({
          type: 'success',
          message: `SEASONAL TIP: Monsoon season is active. Demand for Cotton/Paddy seeds and weedicide/fungicides is usually peak.`,
          action: 'Stock Seeds'
        });
      }
    }

    // Chart trend: last 7 days
    const salesTrend = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      
      // Sum sales for this day
      const dayTotal = bills
        .filter(b => b.date === dateStr)
        .reduce((sum, b) => sum + b.netTotal, 0);

      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      salesTrend.push({ date: dateStr, label, amount: Math.round(dayTotal) });
    }

    res.json({
      totalRevenue: Math.round(totalRevenue),
      totalBills: bills.length,
      totalCustomers: uniqueCustomers,
      lowStockCount: lowStockProducts.length,
      criticalLicensesCount: criticalLicenses.length,
      recentBills,
      suggestions,
      salesTrend,
      categoryValuation
    });
  } catch (error) {
    console.error('Error generating dashboard stats:', error);
    res.status(500).json({ error: 'Failed to generate statistics.' });
  }
});

export default router;
