-- ============================================
-- TREKGO - DATABASE SCHEMA
-- ============================================

-- 1. Buat Database
CREATE DATABASE IF NOT EXISTS trekgo_db;
USE trekgo_db;

-- 2. Buat tabel kategori (Games)
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    brand VARCHAR(100) NOT NULL, -- Nama game dari Digiflazz (misal: "FREE FIRE")
    name VARCHAR(100) NOT NULL,  -- Nama tampilan di website
    slug VARCHAR(100) NOT NULL,  -- URL friendly (misal: "free-fire")
    logo VARCHAR(255) DEFAULT 'images/logo-placeholder.png',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Buat tabel produk (Nominal / Items)
CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    buyer_sku_code VARCHAR(50) NOT NULL UNIQUE, -- Kode produk dari Digiflazz (misal: "FF5")
    product_name VARCHAR(255) NOT NULL,         -- Nama produk (misal: "5 Diamonds")
    category VARCHAR(100) NOT NULL,             -- Relasi ke kategori (brand)
    price_provider INT NOT NULL,                -- Harga modal dari Digiflazz
    price_sell INT NOT NULL,                    -- Harga jual di website (bisa diubah manual)
    seller_name VARCHAR(100),                   -- Nama provider asli
    is_active BOOLEAN DEFAULT TRUE,             -- Apakah produk ini aktif?
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 4. Buat tabel transaksi (Telah dimodifikasi dari sebelumnya)
CREATE TABLE IF NOT EXISTS transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(50) NOT NULL UNIQUE,       -- ID Transaksi di sistem kita
    buyer_sku_code VARCHAR(50) NOT NULL,        -- Kode SKU yang dibeli
    game VARCHAR(100) NOT NULL,                 -- Nama Game
    nominal VARCHAR(255) NOT NULL,              -- Nama Produk (5 Diamond)
    user_id VARCHAR(100) NOT NULL,              -- ID Player Pembeli (Tujuan topup)
    price INT NOT NULL,                         -- Harga yang dibayar
    status VARCHAR(50) DEFAULT 'pending',       -- pending, success, failed, expired
    midtrans_order_id VARCHAR(100),             -- ID Transaksi Midtrans
    midtrans_transaction_id VARCHAR(100),       -- ID Pembayaran Midtrans
    digiflazz_status VARCHAR(50) DEFAULT 'Menunggu Pembayaran', -- Status dari Digiflazz
    digiflazz_message TEXT,                     -- Pesan dari Digiflazz (SN/Keterangan error)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Contoh Data Kategori Awal (Agar website tidak kosong sebelum ditarik dari Digiflazz)
INSERT IGNORE INTO categories (brand, name, slug, logo) VALUES 
('FREE FIRE', 'Free Fire', 'free-fire', 'images/ff.png'),
('MOBILE LEGENDS', 'Mobile Legends', 'mobile-legends', 'images/ml.png'),
('PUBG MOBILE', 'PUBG Mobile', 'pubg-mobile', 'images/pubg.png');
