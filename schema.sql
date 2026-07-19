-- Vachhraj Agro Center - PostgreSQL Schema

-- Users Table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'customer')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'customer';
UPDATE users SET role = 'admin' WHERE email = 'admin@vachhraj.com';

-- Products Table
CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    unit VARCHAR(50) NOT NULL,
    cost_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
    selling_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
    batch_no VARCHAR(100),
    expiry_date DATE,
    reorder_level INTEGER NOT NULL DEFAULT 5,
    location VARCHAR(255)
);

-- Licenses Table
CREATE TABLE IF NOT EXISTS licenses (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    license_no VARCHAR(100) NOT NULL,
    authority VARCHAR(255) NOT NULL,
    issue_date DATE NOT NULL,
    expiry_date DATE NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Active'
);

-- Bills Table
CREATE TABLE IF NOT EXISTS bills (
    id VARCHAR(50) PRIMARY KEY,
    bill_no VARCHAR(50) UNIQUE NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    customer_name VARCHAR(255) NOT NULL,
    customer_name_guj VARCHAR(255),
    customer_phone VARCHAR(15),
    customer_email VARCHAR(255),
    payment_mode VARCHAR(50) NOT NULL,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    net_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    remarks TEXT
);

-- Bill Items Table
CREATE TABLE IF NOT EXISTS bill_items (
    id SERIAL PRIMARY KEY,
    bill_id VARCHAR(50) REFERENCES bills(id) ON DELETE CASCADE,
    product_id VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    quantity INTEGER NOT NULL,
    unit VARCHAR(50) NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    discount_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    subtotal NUMERIC(12, 2) NOT NULL
);

-- Create index for quick searches
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_bills_customer ON bills(customer_name);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill_id ON bill_items(bill_id);

-- Parties Table
CREATE TABLE IF NOT EXISTS parties (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255),
    category VARCHAR(100) DEFAULT 'Mixed',
    phone VARCHAR(15),
    email VARCHAR(255),
    address TEXT,
    gstin VARCHAR(15),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Party Payments / Purchases Table
CREATE TABLE IF NOT EXISTS party_payments (
    id VARCHAR(50) PRIMARY KEY,
    party_id VARCHAR(50) REFERENCES parties(id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    balance_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payment_mode VARCHAR(50) NOT NULL,
    remarks TEXT
);

CREATE INDEX IF NOT EXISTS idx_party_payments_party_id ON party_payments(party_id);

-- Applied safely to databases created before customer email was added.
ALTER TABLE bills ADD COLUMN IF NOT EXISTS customer_email VARCHAR(255);

-- Payments received from customers with credit invoices.
CREATE TABLE IF NOT EXISTS customer_payments (
    id VARCHAR(50) PRIMARY KEY,
    customer_phone VARCHAR(15) NOT NULL,
    customer_name VARCHAR(255) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_customer_payments_phone ON customer_payments(customer_phone);

ALTER TABLE parties ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Mixed';

