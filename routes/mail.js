import express from 'express';
import nodemailer from 'nodemailer';
import PDFDocument from 'pdfkit';
import pool from '../db.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

function createTransporter() {
  const { SMTP_HOST, SMTP_PORT = '587', SMTP_USER, SMTP_PASSWORD } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });
}

function createInvoicePdf(bill, items) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks = [];
    document.on('data', (chunk) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    document.fillColor('#2e7d32').fontSize(20).text('Vachhraj Agro Center');
    document.fillColor('#333333').fontSize(10).text('Agriculture Seeds, Fertilizer & Crop Protection');
    document.moveDown().fontSize(12).text(`Invoice: ${bill.bill_no}`, { align: 'right' });
    document.fontSize(10).text(`Date: ${new Date(bill.date).toLocaleDateString('en-IN')}`, { align: 'right' });
    document.moveDown().fontSize(11).text(`Customer: ${bill.customer_name}`);
    if (bill.customer_phone) document.text(`Phone: ${bill.customer_phone}`);
    document.moveDown().fontSize(10);
    document.text('Product', 48, document.y, { width: 230 });
    document.text('Qty', 285, document.y - 12, { width: 55, align: 'right' });
    document.text('Rate', 345, document.y - 12, { width: 75, align: 'right' });
    document.text('Amount', 425, document.y - 12, { width: 120, align: 'right' });
    document.moveTo(48, document.y + 4).lineTo(545, document.y + 4).stroke('#cccccc');
    document.moveDown(0.7);
    items.forEach((item) => {
      if (document.y > 720) document.addPage();
      const y = document.y;
      document.text(item.name, 48, y, { width: 230 });
      document.text(`${item.quantity} ${item.unit}`, 285, y, { width: 55, align: 'right' });
      document.text(`Rs. ${Number(item.price).toFixed(2)}`, 345, y, { width: 75, align: 'right' });
      document.text(`Rs. ${Number(item.subtotal).toFixed(2)}`, 425, y, { width: 120, align: 'right' });
      document.moveDown();
    });
    document.moveDown().fontSize(11);
    document.text(`Subtotal: Rs. ${Number(bill.subtotal).toFixed(2)}`, { align: 'right' });
    document.text(`Tax: Rs. ${Number(bill.tax_amount).toFixed(2)}`, { align: 'right' });
    document.fillColor('#2e7d32').fontSize(14).text(`Total: Rs. ${Number(bill.net_total).toFixed(2)}`, { align: 'right' });
    document.fillColor('#666666').fontSize(9).text('Thank you for choosing Vachhraj Agro Center.', 48, 760, { align: 'center', width: 497 });
    document.end();
  });
}

router.post('/invoices/:id', async (req, res) => {
  const recipient = String(req.body.email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(recipient)) {
    return res.status(400).json({ error: 'A valid recipient email is required.' });
  }

  const transporter = createTransporter();
  const from = process.env.MAIL_FROM;
  if (!transporter || !from) {
    return res.status(503).json({ error: 'Email is not configured on the server. Add SMTP settings to the backend .env file.' });
  }

  try {
    const billResult = await pool.query('SELECT * FROM bills WHERE id = $1', [req.params.id]);
    if (!billResult.rowCount) return res.status(404).json({ error: 'Invoice not found.' });
    const bill = billResult.rows[0];
    const itemsResult = await pool.query('SELECT * FROM bill_items WHERE bill_id = $1 ORDER BY id', [bill.id]);
    const rows = itemsResult.rows.map((item) => `
      <tr><td>${escapeHtml(item.name)}</td><td align="center">${item.quantity} ${escapeHtml(item.unit)}</td><td align="right">₹${Number(item.price).toFixed(2)}</td><td align="right">₹${Number(item.subtotal).toFixed(2)}</td></tr>`).join('');
    const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#24322a"><div style="max-width:640px;margin:auto;border:1px solid #dbe5dd;border-radius:12px;padding:24px"><h2 style="color:#2e7d32;margin:0">Vachhraj Agro Center</h2><p>Invoice <strong>${escapeHtml(bill.bill_no)}</strong> · ${new Date(bill.date).toLocaleDateString('en-IN')}</p><p>Dear ${escapeHtml(bill.customer_name)},</p><table width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse"><thead><tr style="background:#2e7d32;color:white"><th align="left">Product</th><th>Qty</th><th align="right">Rate</th><th align="right">Amount</th></tr></thead><tbody>${rows}</tbody></table><p style="text-align:right">Subtotal: ₹${Number(bill.subtotal).toFixed(2)}<br/>Tax: ₹${Number(bill.tax_amount).toFixed(2)}<br/><strong style="font-size:18px;color:#2e7d32">Total: ₹${Number(bill.net_total).toFixed(2)}</strong></p><p>Thank you for choosing us.</p></div></body></html>`;
    const pdf = await createInvoicePdf(bill, itemsResult.rows);
    const info = await transporter.sendMail({
      from,
      to: recipient,
      subject: `Invoice ${bill.bill_no} — Vachhraj Agro Center`,
      html,
      attachments: [{ filename: `${bill.bill_no}.pdf`, content: pdf, contentType: 'application/pdf' }],
    });
    res.json({ success: true, messageId: info.messageId, recipient });
  } catch (error) {
    console.error('Invoice email failed:', error);
    res.status(502).json({ error: 'The server could not send the invoice email. Check SMTP settings and server logs.' });
  }
});

export default router;
