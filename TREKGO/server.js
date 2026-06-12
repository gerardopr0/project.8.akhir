// ============================================
// TREKGO - SERVER.JS (LENGKAP)
// Backend untuk Top Up Game dengan MySQL & Midtrans
// ============================================

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const midtransClient = require('midtrans-client');
const path = require('path');
const mysql = require('mysql2/promise');
const crypto = require('crypto'); // Untuk MD5 Signature Digiflazz

const app = express();
const PORT = 3000;

// ============================================
// MIDDLEWARE
// ============================================

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(__dirname));

console.log('\n========================================');
console.log('🚀 TREKGO SERVER');
console.log('========================================\n');

// ============================================
// KONFIGURASI DATABASE MySQL
// ============================================

const dbConfig = {
    host: 'localhost',
    user: 'root',                    // ← GANTI dengan username MySQL Anda
    password: '',       // ← GANTI dengan password MySQL Anda
    database: 'trekgo_db',           // ← Nama database yang dibuat
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

const pool = mysql.createPool(dbConfig);

// Test koneksi database
async function testConnection() {
    try {
        const connection = await pool.getConnection();
        console.log('✅ Database MySQL terkoneksi!');
        connection.release();
    } catch (error) {
        console.error('❌ Gagal konek ke database:', error.message);
        console.log('⚠️  Pastikan MySQL sudah berjalan dan konfigurasi benar!');
    }
}
testConnection();

// ============================================
// KONFIGURASI MIDTRANS
// ============================================

// ⚠️ PENTING: GANTI DENGAN API KEY ANDA!
// ============================================
// Cara mendapatkan API Key:
// 1. Buka https://dashboard.midtrans.com
// 2. Login / Register
// 3. Klik Settings → Access Keys
// 4. Copy Server Key & Client Key
// ============================================

const snap = new midtransClient.Snap({
    isProduction: false,
    serverKey: 'Mid-server-iPHrNjyxX8OsBxhl-DQ75D7W',
    clientKey: 'Mid-client-fw791uSWj6mizJFi'
});

// ============================================
// KONFIGURASI DIGIFLAZZ (MODE SIMULASI TUGAS)
// ============================================
// Karena ini untuk keperluan tugas dan presentasi,
// sistem diubah menjadi mode SIMULASI tanpa koneksi ke Digiflazz asli.
const DIGIFLAZZ_URL = 'simulasi'; 
// Fungsi pembuat MD5 tidak lagi dibutuhkan, tapi dibiarkan agar tidak error
function md5(string) {
    return crypto.createHash('md5').update(string).digest('hex');
}

// ============================================
// ROUTES API UNTUK FRONTEND (DYNAMIC DATA)
// ============================================

// Ambil daftar game (categories)
app.get('/api/games', async (req, res) => {
    try {
        const [rows] = await pool.execute('SELECT * FROM categories ORDER BY name ASC');
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Ambil daftar produk berdasarkan kategori (game)
app.get('/api/products/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        // Cari brand berdasarkan slug
        const [cats] = await pool.execute('SELECT brand FROM categories WHERE slug = ?', [slug]);
        if (cats.length === 0) return res.status(404).json({ success: false, error: 'Game tidak ditemukan' });
        
        const brand = cats[0].brand;
        const [products] = await pool.execute(
            'SELECT * FROM products WHERE category = ? AND is_active = TRUE ORDER BY price_sell ASC', 
            [brand]
        );
        res.json({ success: true, data: products });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// ROUTES
// ============================================

// Halaman Utama - Menampilkan index.html
app.get('/', (req, res) => {
    console.log('📄 Akses halaman utama');
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Halaman Pembayaran Berhasil
app.get('/success', async (req, res) => {
    console.log('✅ Akses halaman sukses, params:', req.query);
    
    // Langsung update status ke success saat halaman ini dibuka
    const orderId = req.query.order_id;
    if (orderId) {
        try {
            const [result] = await pool.execute(
                `UPDATE transactions SET status = 'success', updated_at = NOW() WHERE order_id = ? AND status = 'pending'`,
                [orderId]
            );
            console.log(`✅ Auto-update status ${orderId} → success (rows: ${result.affectedRows})`);
        } catch (err) {
            console.error('❌ Gagal auto-update status:', err.message);
        }
    }
    
    res.sendFile(path.join(__dirname, 'success.html'));
});

// ============================================
// API: UPDATE STATUS KE SUCCESS (dipanggil dari halaman sukses)
// ============================================
app.post('/api/update-status-success', async (req, res) => {
    const { order_id } = req.body;
    if (!order_id) return res.status(400).json({ success: false, error: 'order_id diperlukan' });

    try {
        const [result] = await pool.execute(
            `UPDATE transactions SET status = 'success', updated_at = NOW() WHERE order_id = ? AND status = 'pending'`,
            [order_id]
        );
        console.log(`✅ Status transaksi ${order_id} diupdate ke success (rows: ${result.affectedRows})`);
        res.json({ success: true, updated: result.affectedRows });
    } catch (error) {
        console.error('❌ Gagal update status:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// API: CREATE TRANSACTION
// ============================================

app.post('/create-transaction', async (req, res) => {
    console.log('\n========================================');
    console.log('💳 MEMULAI TRANSAKSI BARU');
    console.log('========================================');
    
    const { game, nominal, userId, price, sku } = req.body;

    // ============================================
    // VALIDASI INPUT
    // ============================================
    
    if (!game) {
        console.error('❌ Error: Game tidak dipilih');
        return res.status(400).json({ error: 'Game harus dipilih' });
    }
    
    if (!sku) {
        console.error('❌ Error: SKU produk tidak ada');
        return res.status(400).json({ error: 'Produk tidak valid' });
    }
    
    if (!nominal) {
        console.error('❌ Error: Nominal tidak dipilih');
        return res.status(400).json({ error: 'Nominal harus dipilih' });
    }
    
    if (!userId || userId.trim() === '') {
        console.error('❌ Error: User ID kosong');
        return res.status(400).json({ error: 'User ID harus diisi' });
    }
    
    if (!price || price <= 0) {
        console.error('❌ Error: Harga tidak valid');
        return res.status(400).json({ error: 'Harga tidak valid' });
    }

    console.log('📝 Detail Transaksi:');
    console.log('   Game:', game);
    console.log('   Nominal:', nominal);
    console.log('   User ID:', userId);
    console.log('   Harga:', 'Rp ' + parseInt(price).toLocaleString('id-ID'));

    // ============================================
    // BUAT ORDER ID UNIK
    // ============================================
    
    const orderId = 'TRKGO-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    console.log('   Order ID:', orderId);

    // ============================================
    // PARAMETER TRANSAKSI MIDTRANS
    // ============================================
    
    const parameter = {
        transaction_details: {
            order_id: orderId,
            gross_amount: parseInt(price)
        },
        
        credit_card: {
            secure: true
        },
        
        callbacks: {
            finish: `http://localhost:3000/success?order_id=${orderId}&game=${encodeURIComponent(game)}&item=${encodeURIComponent(nominal)}&user_id=${encodeURIComponent(userId)}&total=${price}`
        },
        
        item_details: [
            {
                id: 'TOPUP-' + game.replace(/\s+/g, '-').toUpperCase(),
                name: `Top Up ${game} (${nominal})`,
                price: parseInt(price),
                quantity: 1
            }
        ],
        
        customer_details: {
            first_name: 'Pelanggan',
            last_name: 'TREKGO',
            email: 'customer@trekgo.id',
            phone: '',
            billing_address: {
                first_name: 'Pelanggan',
                last_name: 'TREKGO',
                email: 'customer@trekgo.id',
                phone: '',
                address: 'Online Purchase',
                city: 'Jakarta',
                postal_code: '10001',
                country_code: 'IDN'
            },
            shipping_address: {
                first_name: 'Pelanggan',
                last_name: 'TREKGO',
                email: 'customer@trekgo.id',
                phone: '',
                address: 'Online Purchase',
                city: 'Jakarta',
                postal_code: '10001',
                country_code: 'IDN'
            }
        },
        
        custom_field1: game,
        custom_field2: nominal,
        custom_field3: userId
    };

    // ============================================
    // KIRIM TRANSAKSI KE MIDTRANS
    // ============================================
    
    try {
        console.log('\n⏳ Mengirim permintaan ke Midtrans...');
        
        const transaction = await snap.createTransaction(parameter);
        
        console.log('✅ Transaksi berhasil dibuat!');
        console.log('   Token:', transaction.token.substring(0, 30) + '...');
        console.log('   Redirect URL:', transaction.redirect_url);
        
        // ============================================
        // SIMPAN KE DATABASE MySQL
        // ============================================
        
        const sql = `
            INSERT INTO transactions 
            (order_id, buyer_sku_code, game, nominal, user_id, price, status, midtrans_order_id) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const values = [
            orderId,
            sku,
            game,
            nominal,
            userId,
            parseInt(price),
            'pending',
            orderId
        ];
        
        await pool.execute(sql, values);
        
        console.log('✅ Data transaksi disimpan ke database MySQL!');
        
        // Kirim response ke frontend
        res.status(200).json({
            success: true,
            token: transaction.token,
            redirectUrl: transaction.redirect_url,
            orderId: orderId
        });
        
        console.log('📤 Response berhasil dikirim ke frontend\n');
        
    } catch (error) {
        console.error('\n❌ GAGAL Membuat Transaksi:');
        console.error('   Error:', error.message);
        
        if (error.message.includes('invalid')) {
            console.error('   Kemungkinan: API Key salah atau belum dikonfigurasi');
        }
        
        res.status(500).json({
            success: false,
            error: 'Gagal membuat transaksi',
            message: error.message
        });
    }
});

// ============================================
// API: MIDTRANS NOTIFICATION (WEBHOOK)
// ============================================

app.post('/midtrans-notification', async (req, res) => {
    console.log('\n========================================');
    console.log('🔔 MENERIMA NOTIFIKASI MIDTRANS');
    console.log('========================================');
    
    try {
        const notification = req.body;
        const orderId = notification.order_id;
        const transactionStatus = notification.transaction_status;
        const fraudStatus = notification.fraud_status;
        
        console.log('   Order ID:', orderId);
        console.log('   Status:', transactionStatus);
        console.log('   Fraud Status:', fraudStatus);
        
        // ============================================
        // TENTUKAN STATUS
        // ============================================
        
        let status = 'pending';
        let isPaid = false;
        
        if (transactionStatus === 'capture') {
            if (fraudStatus === 'accept') {
                status = 'success';
                isPaid = true;
            }
        } else if (transactionStatus === 'settlement') {
            status = 'success';
            isPaid = true;
        } else if (transactionStatus === 'pending') {
            status = 'pending';
        } else if (transactionStatus === 'deny') {
            status = 'failed';
        } else if (transactionStatus === 'expire') {
            status = 'expired';
        } else if (transactionStatus === 'cancel') {
            status = 'failed';
        }
        
        console.log('   Status Baru:', status);
        
        // ============================================
        // UPDATE DATABASE
        // ============================================
        
        const sql = `
            UPDATE transactions 
            SET status = ?, 
                midtrans_transaction_id = ?,
                updated_at = NOW() 
            WHERE order_id = ?
        `;
        
        await pool.execute(sql, [status, notification.transaction_id, orderId]);
        console.log('✅ Status transaksi di database diperbarui!');

        // ============================================
        // PROSES TOPUP KE DIGIFLAZZ (SIMULASI)
        // ============================================
        if (isPaid) {
            console.log('🚀 Pembayaran sukses, memproses top-up ke Digiflazz (SIMULASI)...');
            
            // Ambil data transaksi
            const [rows] = await pool.execute('SELECT * FROM transactions WHERE order_id = ?', [orderId]);
            if (rows.length > 0) {
                const trx = rows[0];
                
                // Mencegah double process (cek status digiflazz)
                if (trx.digiflazz_status !== 'Menunggu Pembayaran' && trx.digiflazz_status !== 'Gagal') {
                     console.log('ℹ️ Transaksi sudah diproses ke Digiflazz sebelumnya.');
                     return res.status(200).json({ success: true });
                }

                try {
                    // MENSIMULASIKAN LOADING DARI PROVIDER (2 Detik)
                    await new Promise(resolve => setTimeout(resolve, 2000));
                    
                    console.log('📦 Respons Digiflazz Simulasi: Transaksi Berhasil');

                    // Set selalu sukses untuk keperluan presentasi
                    let dfStatus = 'Sukses';
                    let dfMsg = 'SN: SIMULATION-' + Math.floor(Math.random() * 1000000);

                    // Update database
                    await pool.execute(
                        'UPDATE transactions SET digiflazz_status = ?, digiflazz_message = ? WHERE order_id = ?',
                        [dfStatus, dfMsg, orderId]
                    );

                    console.log(`✅ Update status topup: ${dfStatus}`);
                } catch (dfError) {
                    console.error('❌ Gagal menghubungi Digiflazz (Simulasi):', dfError.message);
                }
            }
        }
        
        res.status(200).json({ success: true });
        
    } catch (error) {
        console.error('❌ Error saat memproses notifikasi:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// API: SYNC PRODUK DARI DIGIFLAZZ (SIMULASI TUGAS)
// ============================================
app.get('/api/sync-digiflazz', async (req, res) => {
    console.log('\n🔄 Membuat produk simulasi ke database...');
    
    try {
        // Hapus data lama agar tidak duplikat (Bug fix)
        await pool.execute('DELETE FROM products');
        await pool.execute('DELETE FROM categories');

        // Mencegah error duplikat dengan set UNIQUE pada kolom brand
        // Karena tabel sudah kosong, ALTER TABLE pasti berhasil.
        try {
            await pool.execute('ALTER TABLE categories ADD UNIQUE(brand)');
        } catch (e) {
            // Abaikan error jika constraint sudah ada
        }

        // Data Produk Bohongan (Simulasi) dengan LEBIH BANYAK nominal
        const dummyProducts = [
            // FREE FIRE
            { brand: 'FREE FIRE', name: '5 Diamonds', sku: 'FF5', price: 1000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '50 Diamonds', sku: 'FF50', price: 8000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '70 Diamonds', sku: 'FF70', price: 10000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '100 Diamonds', sku: 'FF100', price: 15000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '140 Diamonds', sku: 'FF140', price: 20000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '310 Diamonds', sku: 'FF310', price: 42000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '520 Diamonds', sku: 'FF520', price: 70000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '720 Diamonds', sku: 'FF720', price: 95000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '1000 Diamonds', sku: 'FF1000', price: 130000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: '2180 Diamonds', sku: 'FF2180', price: 280000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: 'Member Mingguan', sku: 'FFW', price: 28000, logo: 'images/ff.png' },
            { brand: 'FREE FIRE', name: 'Member Bulanan', sku: 'FFM', price: 85000, logo: 'images/ff.png' },
            
            // MOBILE LEGENDS
            { brand: 'MOBILE LEGENDS', name: '5 Diamonds', sku: 'ML5', price: 1500, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '12 Diamonds', sku: 'ML12', price: 3500, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '28 Diamonds', sku: 'ML28', price: 8000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '50 Diamonds', sku: 'ML50', price: 14000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '86 Diamonds', sku: 'ML86', price: 23000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '172 Diamonds', sku: 'ML172', price: 45000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '257 Diamonds', sku: 'ML257', price: 68000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '500 Diamonds', sku: 'ML500', price: 130000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '706 Diamonds', sku: 'ML706', price: 180000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: '1000 Diamonds', sku: 'ML1000', price: 250000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: 'Twilight Pass', sku: 'MLTP', price: 135000, logo: 'images/ml.png' },
            { brand: 'MOBILE LEGENDS', name: 'Weekly Diamond Pass', sku: 'MLWDP', price: 28000, logo: 'images/ml.png' },
            
            // PUBG MOBILE
            { brand: 'PUBG MOBILE', name: '30 UC', sku: 'PUBG30', price: 7000, logo: 'images/pubg.png' },
            { brand: 'PUBG MOBILE', name: '60 UC', sku: 'PUBG60', price: 14000, logo: 'images/pubg.png' },
            { brand: 'PUBG MOBILE', name: '300 + 25 UC', sku: 'PUBG325', price: 68000, logo: 'images/pubg.png' },
            { brand: 'PUBG MOBILE', name: '600 + 60 UC', sku: 'PUBG660', price: 135000, logo: 'images/pubg.png' },
            { brand: 'PUBG MOBILE', name: '1500 + 300 UC', sku: 'PUBG1800', price: 335000, logo: 'images/pubg.png' },
            { brand: 'PUBG MOBILE', name: '3000 + 850 UC', sku: 'PUBG3850', price: 670000, logo: 'images/pubg.png' },
            
            // VALORANT
            { brand: 'VALORANT', name: '125 VP', sku: 'VALO125', price: 15000, logo: 'images/valorant.png' },
            { brand: 'VALORANT', name: '420 VP', sku: 'VALO420', price: 50000, logo: 'images/valorant.png' },
            { brand: 'VALORANT', name: '700 VP', sku: 'VALO700', price: 80000, logo: 'images/valorant.png' },
            { brand: 'VALORANT', name: '1375 VP', sku: 'VALO1375', price: 150000, logo: 'images/valorant.png' },
            { brand: 'VALORANT', name: '2400 VP', sku: 'VALO2400', price: 250000, logo: 'images/valorant.png' },
            
            // ROBLOX
            { brand: 'ROBLOX', name: '80 Robux', sku: 'ROB80', price: 15000, logo: 'images/roblox.png' },
            { brand: 'ROBLOX', name: '400 Robux', sku: 'ROB400', price: 75000, logo: 'images/roblox.png' },
            { brand: 'ROBLOX', name: '800 Robux', sku: 'ROB800', price: 150000, logo: 'images/roblox.png' },
            { brand: 'ROBLOX', name: '1700 Robux', sku: 'ROB1700', price: 300000, logo: 'images/roblox.png' },
            
            // MAGIC CHESS GO GO
            { brand: 'MAGIC CHESS GO GO', name: '86 Diamonds', sku: 'MCGG86', price: 20000, logo: 'images/mcgg.png' },
            { brand: 'MAGIC CHESS GO GO', name: '257 Diamonds', sku: 'MCGG257', price: 60000, logo: 'images/mcgg.png' },
            { brand: 'MAGIC CHESS GO GO', name: '500 Diamonds', sku: 'MCGG500', price: 110000, logo: 'images/mcgg.png' },
            
            // HONOR OF KINGS
            { brand: 'HONOR OF KINGS', name: '16 Tokens', sku: 'HOK16', price: 3000, logo: 'images/hok.png' },
            { brand: 'HONOR OF KINGS', name: '60 Tokens', sku: 'HOK60', price: 12000, logo: 'images/hok.png' },
            { brand: 'HONOR OF KINGS', name: '300 Tokens', sku: 'HOK300', price: 55000, logo: 'images/hok.png' },
            { brand: 'HONOR OF KINGS', name: '600 Tokens', sku: 'HOK600', price: 110000, logo: 'images/hok.png' }
        ];

        let count = 0;

        for (const item of dummyProducts) {
            const brand = item.brand;
            // Memperbaiki penamaan kapitalisasi agar lebih bagus di website (contoh: "Free Fire")
            const brandName = brand.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
            const productName = item.name;
            const sku = item.sku;
            const price = item.price; // Harga asli simulasi
            const logo = item.logo;
            const seller = 'SIMULATION_PROVIDER';

            // Harga jual lebih murah dari provider (rugi 10-50 rupiah secara acak)
            const rugi = Math.floor(Math.random() * 41) + 10; // acak antara 10-50
            let sellPrice = price - rugi;

            // 1. Simpan/Update Category
            const slug = brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
            
            // Menggunakan klausa ON DUPLICATE KEY UPDATE agar jika sudah ada tidak insert lagi (meski sudah TRUNCATE di atas)
            await pool.execute(
                `INSERT INTO categories (brand, name, slug, logo) VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE name = VALUES(name), logo = VALUES(logo)`,
                [brand, brandName, slug, logo]
            );

            // 2. Simpan/Update Product
            await pool.execute(
                `INSERT INTO products (buyer_sku_code, product_name, category, price_provider, price_sell, seller_name, is_active) 
                 VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE 
                 product_name = VALUES(product_name), 
                 price_provider = VALUES(price_provider),
                 price_sell = VALUES(price_sell),
                 seller_name = VALUES(seller_name),
                 is_active = VALUES(is_active)`,
                [sku, productName, brand, price, sellPrice, seller, true]
            );
            
            count++;
        }

        console.log(`✅ Sinkronisasi Simulasi Selesai. Tersimpan ${count} produk game.`);
        res.json({ success: true, message: `Berhasil membuat ${count} produk game (Mode Simulasi)` });

    } catch (error) {
        console.error('❌ Error Sync Simulasi:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// API: GET ALL TRANSACTIONS
// ============================================

app.get('/api/transactions', async (req, res) => {
    console.log('\n📋 Mengambil semua transaksi...');
    
    try {
        const [rows] = await pool.execute(`
            SELECT * FROM transactions 
            ORDER BY created_at DESC 
            LIMIT 50
        `);
        
        console.log('✅ Ditemukan', rows.length, 'transaksi');
        
        res.status(200).json({
            success: true,
            data: rows
        });
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================
// API: GET SUCCESSFUL TRANSACTIONS
// ============================================

app.get('/api/transactions/success', async (req, res) => {
    try {
        const [rows] = await pool.execute(`
            SELECT * FROM transactions 
            WHERE status = 'success'
            ORDER BY created_at DESC 
            LIMIT 20
        `);
        
        res.status(200).json({
            success: true,
            data: rows
        });
        
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================
// API: GET STATS
// ============================================

app.get('/api/stats', async (req, res) => {
    console.log('\n📊 Mengambil statistik...');
    
    try {
        // Total transaksi sukses
        const [[{ successCount }]] = await pool.execute(`
            SELECT COUNT(*) as successCount 
            FROM transactions 
            WHERE status = 'success'
        `);
        
        // Total semua transaksi
        const [[{ totalCount }]] = await pool.execute(`
            SELECT COUNT(*) as totalCount 
            FROM transactions
        `);
        
        // Total pendapatan
        const [[{ totalRevenue }]] = await pool.execute(`
            SELECT COALESCE(SUM(price), 0) as totalRevenue 
            FROM transactions 
            WHERE status = 'success'
        `);
        
        console.log('✅ Stats:', {
            successCount,
            totalCount,
            totalRevenue
        });
        
        res.status(200).json({
            success: true,
            totalTransactions: successCount || 0,
            totalPelanggan: totalCount || 0,   // semua transaksi = semua yang pernah bayar
            totalOrders: totalCount || 0,
            totalRevenue: totalRevenue || 0
        });
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================
// API: CHECK ORDER STATUS
// ============================================

app.get('/api/check-status/:orderId', async (req, res) => {
    const { orderId } = req.params;
    
    console.log('\n🔍 Cek status order:', orderId);
    
    try {
        const [rows] = await pool.execute(
            'SELECT * FROM transactions WHERE order_id = ?',
            [orderId]
        );
        
        if (rows.length > 0) {
            console.log('✅ Order ditemukan:', rows[0].status);
            res.status(200).json({
                success: true,
                data: rows[0]
            });
        } else {
            console.log('❌ Order tidak ditemukan');
            res.status(404).json({
                success: false,
                error: 'Order tidak ditemukan'
            });
        }
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================
// API: GET TRANSACTIONS BY GAME
// ============================================

app.get('/api/transactions/game/:gameName', async (req, res) => {
    const { gameName } = req.params;
    
    try {
        const [rows] = await pool.execute(`
            SELECT * FROM transactions 
            WHERE game = ? AND status = 'success'
            ORDER BY created_at DESC 
            LIMIT 10
        `, [gameName]);
        
        res.status(200).json({
            success: true,
            data: rows
        });
        
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================
// API: DELETE TRANSACTION (ADMIN)
// ============================================

app.delete('/api/transactions/:id', async (req, res) => {
    const { id } = req.params;
    
    try {
        const [result] = await pool.execute(
            'DELETE FROM transactions WHERE id = ?',
            [id]
        );
        
        if (result.affectedRows > 0) {
            res.status(200).json({
                success: true,
                message: 'Transaksi dihapus'
            });
        } else {
            res.status(404).json({
                success: false,
                error: 'Transaksi tidak ditemukan'
            });
        }
        
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================
// HANDLE 404 ERROR
// ============================================

app.use((req, res) => {
    console.log('❌ 404 - Halaman tidak ditemukan:', req.url);
    res.status(404).send(`
        <h1>404 - Halaman Tidak Ditemukan</h1>
        <p>Halaman yang Anda cari tidak ada.</p>
        <a href="/">Kembali ke Beranda</a>
    `);
});

// ============================================
// ERROR HANDLER
// ============================================

app.use((err, req, res, next) => {
    console.error('❌ Server Error:', err.message);
    res.status(500).send(`
        <h1>500 - Server Error</h1>
        <p>Terjadi kesalahan pada server.</p>
    `);
});

// ============================================
// JALANKAN SERVER
// ============================================

app.listen(PORT, () => {
    console.log('========================================');
    console.log('✅ SERVER BERJALAN');
    console.log('========================================');
    console.log(`🌐 Akses website: http://localhost:${PORT}`);
    console.log(`📊 API Stats: http://localhost:${PORT}/api/stats`);
    console.log(`📋 API Transactions: http://localhost:${PORT}/api/transactions`);
    console.log(`🔍 API Check Status: http://localhost:${PORT}/api/check-status/ORDER_ID`);
    console.log('========================================\n');
    
    if (!snap.serverKey || snap.serverKey.includes('ISI_DENGAN')) {
        console.log('⚠️  NOTE: Untuk melakukan pembayaran,');
        console.log('   silakan masukkan API Key Midtrans');
        console.log('   di file server.js terlebih dahulu!\n');
    }
    
    console.log('📝 Cara menggunakan:');
    console.log('   1. Pastikan MySQL sudah berjalan');
    console.log('   2. Buat database dengan menjalankan SQL di atas');
    console.log('   3. Isi konfigurasi database dan Midtrans');
    console.log('   4. Jalankan: node server.js');
    console.log('   5. Buka http://localhost:3000\n');
});