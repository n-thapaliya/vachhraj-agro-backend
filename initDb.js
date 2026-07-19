import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INITIAL_PRODUCTS = [
  {
    id: 'p1',
    name: 'DAP 50kg',
    category: 'Fertilizer',
    quantity: 45,
    unit: 'bags',
    costPrice: 1250,
    sellingPrice: 1350,
    batchNo: 'DA-2024-11',
    expiryDate: '2027-03-31',
    reorderLevel: 15,
    location: 'Shelf A2'
  },
  {
    id: 'p2',
    name: 'Urea 50kg',
    category: 'Fertilizer',
    quantity: 8,
    unit: 'bags',
    costPrice: 260,
    sellingPrice: 320,
    batchNo: 'UR-2024-09',
    expiryDate: '2026-12-31',
    reorderLevel: 20,
    location: 'Shelf A1'
  },
  {
    id: 'p3',
    name: 'Cotton Seeds BT',
    category: 'Seeds',
    quantity: 120,
    unit: 'pkt',
    costPrice: 750,
    sellingPrice: 890,
    batchNo: 'CT-2025-02',
    expiryDate: '2027-02-28',
    reorderLevel: 30,
    location: 'Cool Room'
  },
  {
    id: 'p4',
    name: 'Paddy Seeds GR-11',
    category: 'Seeds',
    quantity: 6,
    unit: 'kg',
    costPrice: 80,
    sellingPrice: 95,
    batchNo: 'GR-2025-03',
    expiryDate: '2026-04-30',
    reorderLevel: 25,
    location: 'Cool Room'
  },
  {
    id: 'p5',
    name: 'Zinc Sulphate 1kg',
    category: 'Fertilizer',
    quantity: 4,
    unit: 'bags',
    costPrice: 150,
    sellingPrice: 180,
    batchNo: 'ZN-2024-08',
    expiryDate: '2027-06-30',
    reorderLevel: 20,
    location: 'Shelf C1'
  },
  {
    id: 'p6',
    name: 'Chlorpyrifos 1L',
    category: 'Pesticide',
    quantity: 35,
    unit: 'btls',
    costPrice: 200,
    sellingPrice: 240,
    batchNo: 'CP-2024-05',
    expiryDate: '2026-09-30',
    reorderLevel: 10,
    location: 'Rack B1'
  }
];

const INITIAL_LICENSES = [
  {
    id: 'lic-1',
    name: 'Fertilizer Retail License',
    authority: 'Dept. of Agriculture, Gujarat',
    licenseNo: 'GJ-FRL-2021-0847',
    category: 'Fertilizer',
    issueDate: '2021-08-15',
    expiryDate: '2027-08-14',
    status: 'Active'
  },
  {
    id: 'lic-2',
    name: 'Pesticide Retail License',
    authority: 'Central Insecticides Board',
    licenseNo: 'CIB-PRL-2022-3341',
    category: 'Pesticide',
    issueDate: '2022-10-01',
    expiryDate: '2026-08-15',
    status: 'Warning'
  },
  {
    id: 'lic-3',
    name: 'Seeds Dealer License',
    authority: 'State Seeds Certification',
    licenseNo: 'GJ-SDL-2023-0112',
    category: 'Seeds',
    issueDate: '2023-06-20',
    expiryDate: '2028-06-19',
    status: 'Active'
  },
  {
    id: 'lic-4',
    name: 'Trade License (Municipal)',
    authority: 'Anand Nagarpalika',
    licenseNo: 'AND-TL-2024-08814',
    category: 'Business',
    issueDate: '2024-04-15',
    expiryDate: '2026-04-14',
    status: 'Expired'
  },
  {
    id: 'lic-5',
    name: 'GSTIN Registration',
    authority: 'GST Department, India',
    licenseNo: '24AAAFV1234A1Z5',
    category: 'Taxation',
    issueDate: '2018-04-15',
    expiryDate: '2026-03-15',
    status: 'Expired'
  }
];

const INITIAL_BILLS = [
  {
    id: 'bill-c1',
    billNo: 'VAC-2026-0001',
    date: '2026-07-18',
    customerName: 'Rameshbhai Patel',
    customerNameGuj: 'રમેશભાઈ પટેલ',
    customerPhone: '9876543211',
    paymentMode: 'Credit',
    subtotal: 22285.71,
    discountAmount: 0,
    taxAmount: 1114.29,
    netTotal: 23400.00,
    remarks: 'Outstanding Credit - 12 invoices',
    items: [
      { productId: 'p1', name: 'DAP 50kg', quantity: 15, unit: 'bags', price: 1350, taxRate: 5, discountRate: 0, subtotal: 20250 }
    ]
  },
  {
    id: 'bill-c2',
    billNo: 'VAC-2026-0002',
    date: '2026-07-18',
    customerName: 'Sureshbhai Desai',
    customerNameGuj: 'સુરેશભાઈ દેસાઈ',
    customerPhone: '9876543212',
    paymentMode: 'Credit',
    subtotal: 8190.48,
    discountAmount: 0,
    taxAmount: 409.52,
    netTotal: 8600.00,
    remarks: 'Outstanding Credit - 7 invoices',
    items: [
      { productId: 'p3', name: 'Cotton Seeds BT', quantity: 10, unit: 'pkt', price: 890, taxRate: 0, discountRate: 0, subtotal: 8900 }
    ]
  },
  {
    id: 'bill-c3',
    billNo: 'VAC-2026-0003',
    date: '2026-07-15',
    customerName: 'Jethabhai Solanki',
    customerNameGuj: 'જેઠાભાઈ સોલંકી',
    customerPhone: '9876543213',
    paymentMode: 'Credit',
    subtotal: 14285.71,
    discountAmount: 0,
    taxAmount: 714.29,
    netTotal: 15000.00,
    remarks: 'Outstanding Credit - 23 invoices',
    items: [
      { productId: 'p1', name: 'DAP 50kg', quantity: 10, unit: 'bags', price: 1350, taxRate: 5, discountRate: 0, subtotal: 13500 }
    ]
  },
  {
    id: 'bill-c4',
    billNo: 'VAC-2026-0004',
    date: '2026-07-17',
    customerName: 'Dhirubhai Chauhan',
    customerNameGuj: 'ધીરુભાઈ ચૌહાણ',
    customerPhone: '9876543214',
    paymentMode: 'Credit',
    subtotal: 43047.62,
    discountAmount: 0,
    taxAmount: 2152.38,
    netTotal: 45200.00,
    remarks: 'Outstanding Credit - 5 invoices',
    items: [
      { productId: 'p1', name: 'DAP 50kg', quantity: 30, unit: 'bags', price: 1350, taxRate: 5, discountRate: 0, subtotal: 40500 }
    ]
  },
  {
    id: 'bill-c5',
    billNo: 'VAC-2026-0005',
    date: '2026-07-14',
    customerName: 'Maheshbhai Patel',
    customerNameGuj: 'મહેશભાઈ પટેલ',
    customerPhone: '9876543215',
    paymentMode: 'Credit',
    subtotal: 12190.48,
    discountAmount: 0,
    taxAmount: 609.52,
    netTotal: 12800.00,
    remarks: 'Outstanding Credit - 9 invoices',
    items: [
      { productId: 'p1', name: 'DAP 50kg', quantity: 9, unit: 'bags', price: 1350, taxRate: 5, discountRate: 0, subtotal: 12150 }
    ]
  }
];

const INITIAL_CUSTOMER_PAYMENTS = [
  {
    id: 'cp-1',
    customerPhone: '9876543213',
    customerName: 'Jethabhai Solanki',
    amount: 15000,
    date: '2026-07-15',
    remarks: 'Settle outstanding'
  }
];

const INITIAL_PARTIES = [
  {
    id: 's1',
    name: 'Gujarat Agro Corp',
    contactPerson: 'Nareshbhai Shah',
    category: 'Fertilizer',
    phone: '9924100101',
    email: 'gujaratagro@gmail.com',
    address: 'Ahmedabad',
    gstin: '24GJAGC1234A1Z1'
  },
  {
    id: 's2',
    name: 'Agro Chem India Ltd',
    contactPerson: 'Kalpesh Mehta',
    category: 'Pesticide',
    phone: '9924100102',
    email: 'agrochem@gmail.com',
    address: 'Baroda',
    gstin: '24ACIL1234A1Z2'
  },
  {
    id: 's3',
    name: 'National Seeds Corp.',
    contactPerson: 'Rajeshbhai Modi',
    category: 'Seeds',
    phone: '9924100103',
    email: 'nationalseeds@gmail.com',
    address: 'Delhi',
    gstin: '07NSC1234A1Z3'
  },
  {
    id: 's4',
    name: 'Krishi Udyog Pvt Ltd',
    contactPerson: 'Hiteshbhai Patel',
    category: 'Mixed',
    phone: '9924100104',
    email: 'krishiudyog@gmail.com',
    address: 'Rajkot',
    gstin: '24KUPL1234A1Z4'
  }
];

const INITIAL_PARTY_PAYMENTS = [
  {
    id: 'pp-1',
    partyId: 's1',
    description: 'Fertilizer stock purchase',
    totalAmount: 67200,
    paidAmount: 0,
    paymentMode: 'Credit',
    date: '2026-07-10'
  },
  {
    id: 'pp-2',
    partyId: 's2',
    description: 'Pesticide stock purchase',
    totalAmount: 15000,
    paidAmount: 15000,
    paymentMode: 'Cash',
    date: '2026-07-15'
  },
  {
    id: 'pp-3',
    partyId: 's3',
    description: 'Seeds stock purchase',
    totalAmount: 23500,
    paidAmount: 0,
    paymentMode: 'Credit',
    date: '2026-07-05'
  },
  {
    id: 'pp-4',
    partyId: 's4',
    description: 'Mixed stock purchase',
    totalAmount: 12400,
    paidAmount: 0,
    paymentMode: 'Credit',
    date: '2026-07-18'
  }
];

async function run() {
  const { Client } = pg;

  const tempClient = new Client({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: 'postgres',
    ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {})
  });

  try {
    await tempClient.connect();
    const dbName = process.env.DB_NAME || 'vachhraj_agro';
    
    const dbCheck = await tempClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [dbName]
    );

    if (dbCheck.rowCount === 0) {
      console.log(`Database "${dbName}" does not exist. Creating...`);
      await tempClient.query(`CREATE DATABASE ${dbName}`);
      console.log(`Database "${dbName}" created successfully!`);
    } else {
      console.log(`Database "${dbName}" already exists.`);
    }
  } catch (error) {
    console.error('Error checking/creating database:', error);
    process.exit(1);
  } finally {
    await tempClient.end();
  }

  const client = new Client({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {})
  });

  try {
    await client.connect();
    console.log('Connected to application database.');

    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    console.log('Database schema applied successfully.');

    // Seed default admin user
    const userCheck = await client.query('SELECT 1 FROM users LIMIT 1');
    if (userCheck.rowCount === 0) {
      const email = 'admin@vachhraj.com';
      const hashedPassword = bcrypt.hashSync('adminpassword', 10);
      await client.query(
        'INSERT INTO users (email, password, role) VALUES ($1, $2, $3)',
        [email, hashedPassword, 'admin']
      );
      console.log('Admin user seeded.');
    }

    // Clean tables before seeding to guarantee exact mockup alignment
    await client.query('TRUNCATE bill_items, bills, customer_payments, party_payments, parties, licenses, products CASCADE');
    console.log('Cleaned existing business data tables.');

    // Seed products
    console.log('Seeding products...');
    for (const p of INITIAL_PRODUCTS) {
      await client.query(
        `INSERT INTO products (id, name, category, quantity, unit, cost_price, selling_price, batch_no, expiry_date, reorder_level, location)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [p.id, p.name, p.category, p.quantity, p.unit, p.costPrice, p.sellingPrice, p.batchNo, p.expiryDate || null, p.reorderLevel, p.location]
      );
    }

    // Seed licenses
    console.log('Seeding licenses...');
    for (const l of INITIAL_LICENSES) {
      await client.query(
        `INSERT INTO licenses (id, name, license_no, authority, issue_date, expiry_date, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [l.id, l.name, l.licenseNo, l.authority, l.issueDate, l.expiryDate, l.status]
      );
    }

    // Seed bills
    console.log('Seeding credit bills...');
    for (const b of INITIAL_BILLS) {
      await client.query(
        `INSERT INTO bills (id, bill_no, date, customer_name, customer_name_guj, customer_phone, payment_mode, subtotal, discount_amount, tax_amount, net_total, remarks)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [b.id, b.billNo, b.date, b.customerName, b.customerNameGuj, b.customerPhone, b.paymentMode, b.subtotal, b.discountAmount, b.taxAmount, b.netTotal, b.remarks]
      );

      for (const item of b.items) {
        await client.query(
          `INSERT INTO bill_items (bill_id, product_id, name, quantity, unit, price, tax_rate, discount_rate, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [b.id, item.productId, item.name, item.quantity, item.unit, item.price, item.taxRate, item.discountRate, item.subtotal]
        );
      }
    }

    // Seed customer payments
    console.log('Seeding customer payments...');
    for (const cp of INITIAL_CUSTOMER_PAYMENTS) {
      await client.query(
        `INSERT INTO customer_payments (id, customer_phone, customer_name, amount, date, remarks)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [cp.id, cp.customerPhone, cp.customerName, cp.amount, cp.date, cp.remarks]
      );
    }

    // Seed parties (suppliers)
    console.log('Seeding suppliers...');
    for (const s of INITIAL_PARTIES) {
      await client.query(
        `INSERT INTO parties (id, name, contact_person, category, phone, email, address, gstin)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [s.id, s.name, s.contactPerson, s.category, s.phone, s.email, s.address, s.gstin]
      );
    }

    // Seed party payments
    console.log('Seeding party payments...');
    for (const pp of INITIAL_PARTY_PAYMENTS) {
      await client.query(
        `INSERT INTO party_payments (id, party_id, date, description, total_amount, paid_amount, balance_amount, payment_mode)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [pp.id, pp.partyId, pp.date, pp.description, pp.totalAmount, pp.paidAmount, pp.totalAmount - pp.paidAmount, pp.paymentMode]
      );
    }

    console.log('Database initialization completed successfully!');
  } catch (error) {
    console.error('Error during database initialization:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
