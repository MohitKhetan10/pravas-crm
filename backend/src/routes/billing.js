const express = require('express');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { query } = require('../db');
const { asyncHandler, receiptNumber } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const invoiceDir = path.resolve(process.env.UPLOAD_DIR || './uploads', 'invoices');
if (!fs.existsSync(invoiceDir)) fs.mkdirSync(invoiceDir, { recursive: true });

router.get('/payments', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT p.*, s.name as student_name, inv.invoice_number FROM payments p
     JOIN students s ON s.id = p.student_id LEFT JOIN invoices inv ON inv.payment_id = p.id
     WHERE p.org_id = $1 ORDER BY p.paid_at DESC`,
    [orgId]
  );
  res.json(result.rows);
}));

// Record a payment. VAT is 13% per Nepal's standard VAT rate, applied on
// PROCESSING_FEE / TRANSLATION_FEE / TEST_PREP_FEE (tuition deposits pass
// through to the university and are typically not VAT-able consultancy
// revenue — adjust generateInvoice() per your accountant's guidance).
router.post('/payments', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { studentId, type, amountNpr, method, notes, generateInvoice } = req.body;
  if (!studentId || !type || !amountNpr || !method) {
    return res.status(400).json({ error: 'studentId, type, amountNpr, method are required' });
  }
  const paymentRes = await query(
    `INSERT INTO payments (org_id, student_id, type, amount_npr, method, receipt_number, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [orgId, studentId, type, amountNpr, method, receiptNumber(), notes || null]
  );
  const payment = paymentRes.rows[0];

  let invoice = null;
  if (generateInvoice !== false) {
    invoice = await createInvoiceForPayment(orgId, payment);
  }
  res.status(201).json({ payment, invoice });
}));

async function createInvoiceForPayment(orgId, payment) {
  const orgRes = await query('SELECT * FROM organizations WHERE id = $1', [orgId]);
  const org = orgRes.rows[0];
  const vatable = ['PROCESSING_FEE', 'TRANSLATION_FEE', 'TEST_PREP_FEE', 'APPLICATION_FEE'].includes(payment.type);
  const vatPercent = vatable ? 13 : 0;
  const subtotal = Number(payment.amountNpr);
  const vatAmount = vatable ? Math.round((subtotal * vatPercent) / (100 + vatPercent) * 100) / 100 : 0; // VAT-inclusive back-calc
  const countRes = await query('SELECT COUNT(*) as c FROM invoices WHERE org_id = $1', [orgId]);
  const invoiceNumber = `INV-${new Date().getFullYear()}-${String(Number(countRes.rows[0].c) + 1).padStart(5, '0')}`;

  const invoiceRes = await query(
    `INSERT INTO invoices (org_id, payment_id, invoice_number, pan_number, subtotal_npr, vat_percent, vat_amount_npr, total_npr)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [orgId, payment.id, invoiceNumber, org.panNumber, subtotal - vatAmount, vatPercent, vatAmount, subtotal]
  );
  const invoice = invoiceRes.rows[0];

  const studentRes = await query('SELECT * FROM students WHERE id = $1', [payment.studentId]);
  const student = studentRes.rows[0];
  const pdfPath = path.join(invoiceDir, `${invoiceNumber}.pdf`);
  await renderInvoicePdf(pdfPath, { org, student, payment, invoice });
  await query('UPDATE invoices SET pdf_path = $1 WHERE id = $2', [`/uploads/invoices/${invoiceNumber}.pdf`, invoice.id]);
  invoice.pdfPath = `/uploads/invoices/${invoiceNumber}.pdf`;
  return invoice;
}

function renderInvoicePdf(filePath, { org, student, payment, invoice }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(18).text(org.name, { continued: false });
    doc.fontSize(9).fillColor('#555').text(org.address || 'Kathmandu, Nepal');
    if (org.panNumber) doc.text(`PAN: ${org.panNumber}`);
    doc.moveDown(1.5);

    doc.fillColor('#000').fontSize(14).text('TAX INVOICE / RECEIPT', { align: 'right' });
    doc.fontSize(10).text(`Invoice No: ${invoice.invoiceNumber}`, { align: 'right' });
    doc.text(`Date: ${new Date(invoice.issuedAt).toLocaleDateString('en-GB')}`, { align: 'right' });
    doc.moveDown(1);

    doc.fontSize(11).text(`Billed to: ${student.name}`);
    doc.fontSize(10).text(`Phone: ${student.phone}`);
    doc.moveDown(1);

    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(10).text('Description', 50, doc.y, { continued: true }).text('Amount (NPR)', { align: 'right' });
    doc.moveDown(0.3);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);

    doc.text(payment.type.replace(/_/g, ' '), 50, doc.y, { continued: true }).text(Number(invoice.subtotalNpr).toFixed(2), { align: 'right' });
    doc.moveDown(0.3);
    if (Number(invoice.vatAmountNpr) > 0) {
      doc.text(`VAT (${invoice.vatPercent}%)`, 50, doc.y, { continued: true }).text(Number(invoice.vatAmountNpr).toFixed(2), { align: 'right' });
      doc.moveDown(0.3);
    }
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(12).text('Total', 50, doc.y, { continued: true }).text(`NPR ${Number(invoice.totalNpr).toFixed(2)}`, { align: 'right' });
    doc.moveDown(0.3);
    doc.fontSize(9).fillColor('#555').text(`Payment method: ${payment.method.replace(/_/g, ' ')}   Receipt #: ${payment.receiptNumber}`);

    doc.moveDown(2);
    doc.fontSize(8).fillColor('#888').text('This is a system-generated invoice. Configure your organization\'s IRD-registered PAN in Settings for full compliance.', { align: 'center' });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

router.get('/invoices', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT i.*, s.name as student_name FROM invoices i JOIN payments p ON p.id = i.payment_id JOIN students s ON s.id = p.student_id
     WHERE i.org_id = $1 ORDER BY i.issued_at DESC`,
    [orgId]
  );
  res.json(result.rows);
}));

router.post('/invoices/from-payment/:paymentId', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const paymentRes = await query('SELECT * FROM payments WHERE id = $1 AND org_id = $2', [req.params.paymentId, orgId]);
  if (!paymentRes.rows.length) return res.status(404).json({ error: 'Payment not found' });
  const existing = await query('SELECT * FROM invoices WHERE payment_id = $1', [req.params.paymentId]);
  if (existing.rows.length) return res.json(existing.rows[0]);
  const invoice = await createInvoiceForPayment(orgId, paymentRes.rows[0]);
  res.status(201).json(invoice);
}));

module.exports = router;
