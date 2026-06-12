// ============================================
// TREKGO - SCRIPT.JS (LENGKAP)
// Frontend Logic untuk Top Up Game
// ============================================

// ============================================
// VARIABEL GLOBAL
// ============================================

let selectedGame = '';
let selectedGameId = '';
let selectedNominalName = '';
let selectedPrice = 0;

// ============================================
// DATA GAME & PRODUK (SEKARANG DINAMIS)
// ============================================
// Data akan diambil dari database / API
let gamesData = [];
let nominalData = {}; // Cache sementara produk per game

// ============================================
// DATA FALLBACK (JIKA DATABASE OFFLINE)
// ============================================

const fakeTransactions = [
    { game: 'Free Fire', user: 'Andi***', item: '100 Diamonds', time: 'Baru saja' },
    { game: 'Mobile Legends', user: 'Sarah***', item: '500 Diamonds', time: '2 menit lalu' },
    { game: 'PUBG Mobile', user: 'Budi***', item: '1000 UC', time: '5 menit lalu' },
    { game: 'Valorant', user: 'Rina***', item: '2050 VP', time: '8 menit lalu' },
    { game: 'Free Fire', user: 'Dimas***', item: '520 Diamonds', time: '10 menit lalu' },
    { game: 'Mobile Legends', user: 'Putri***', item: '86 Diamonds', time: '12 menit lalu' }
];

// ============================================
// FUNGSI UTAMA
// ============================================

// Inisialisasi saat halaman dimuat
document.addEventListener('DOMContentLoaded', function() {
    console.log('✅ TREKGO Website Loaded');
    fetchGamesFromAPI();
    fetchStats();
    fetchTransactions();
    
    // Refresh stats setiap 10 detik agar counter pelanggan selalu update
    setInterval(() => {
        fetchStats();
    }, 10000);
    
    // Setup navbar scroll effect
    setupNavbarScroll();
    
    // Setup smooth scroll
    setupSmoothScroll();
    
    // Tampilkan notification pertama setelah 5 detik
    setTimeout(() => {
        showLiveNotification();
    }, 5000);
    
    // Tampilkan notification acak setiap 20 detik
    setInterval(() => {
        if (Math.random() > 0.5) {
            generateNewTransaction();
        }
    }, 20000);
});

// Ambil Data Game dari API Backend
async function fetchGamesFromAPI() {
    try {
        const response = await fetch('http://localhost:3000/api/games');
        const result = await response.json();
        
        if (result.success && result.data.length > 0) {
            gamesData = result.data;
            renderGameGrid();
        } else {
            console.log('⚠️ Belum ada game di database. Silakan jalankan Sync Digiflazz.');
            document.getElementById('gameGrid').innerHTML = '<p class="placeholder-text">Belum ada game tersedia. Admin perlu sinkronisasi dari Digiflazz.</p>';
        }
    } catch (error) {
        console.error('❌ Error fetching games:', error);
        document.getElementById('gameGrid').innerHTML = '<p class="placeholder-text">Gagal memuat daftar game. Server offline?</p>';
    }
}

// Render Game Grid
function renderGameGrid() {
    const gameGrid = document.getElementById('gameGrid');
    if (!gameGrid) {
        console.error('❌ Element gameGrid tidak ditemukan!');
        return;
    }
    
    gameGrid.innerHTML = '';

    gamesData.forEach(game => {
        const card = document.createElement('div');
        card.className = 'game-card';
        card.dataset.id = game.slug; // Gunakan slug sebagai ID
        card.dataset.name = game.name;
        card.onclick = () => selectGame(game.slug, game.name, card);
        
        // Logo bisa dinamis, jika tidak ada pakai logo default
        const logoUrl = game.logo && game.logo !== '' ? game.logo : 'images/logo-placeholder.png';
        
        card.innerHTML = `
            <div class="game-logo-container">
                <img src="${logoUrl}" alt="${game.name}" class="game-logo" onerror="this.onerror=null; this.src='images/logo-placeholder.png'">
            </div>
            <h4>${game.name}</h4>
            <span>Top Up</span>
        `;
        
        gameGrid.appendChild(card);
    });
    
    console.log('✅ Game grid rendered:', gamesData.length, 'games');
}

// Pilih Game
async function selectGame(gameSlug, gameName, element) {
    selectedGame = gameName;
    selectedGameId = gameSlug;
    
    // Update visual
    document.querySelectorAll('.game-card').forEach(el => el.classList.remove('active'));
    element.classList.add('active');
    
    const titleElement = document.getElementById('selectedGameTitle');
    if (titleElement) {
        titleElement.innerHTML = `<i class="fas fa-gamepad"></i> Top Up ${gameName}`;
    }
    
    // Reset Nominal
    resetNominalSelection();
    const container = document.getElementById('nominalOptions');
    if (container) container.innerHTML = '<p class="placeholder-text"><i class="fas fa-spinner fa-spin"></i> Memuat daftar harga...</p>';
    
    // Scroll ke form
    const orderForm = document.getElementById('orderForm');
    if (orderForm) {
        orderForm.scrollIntoView({ behavior: 'smooth' });
    }

    // Ambil nominal dari API
    try {
        // Cek cache
        if (nominalData[gameSlug]) {
            renderNominalOptions(gameSlug);
        } else {
            const response = await fetch(`http://localhost:3000/api/products/${gameSlug}`);
            const result = await response.json();
            
            if (result.success) {
                nominalData[gameSlug] = result.data;
                renderNominalOptions(gameSlug);
            } else {
                if (container) container.innerHTML = '<p class="placeholder-text">Gagal memuat produk</p>';
            }
        }
    } catch (err) {
        console.error('Error fetching products:', err);
        if (container) container.innerHTML = '<p class="placeholder-text">Koneksi terputus</p>';
    }
}

// Render Opsi Nominal
function renderNominalOptions(gameSlug) {
    const container = document.getElementById('nominalOptions');
    if (!container) return;
    
    container.innerHTML = '';
    
    const nominals = nominalData[gameSlug] || [];
    
    if (nominals.length === 0) {
        container.innerHTML = '<p class="placeholder-text">Produk tidak tersedia atau sedang gangguan</p>';
        return;
    }
    
    nominals.forEach(item => {
        const div = document.createElement('div');
        div.className = 'nominal-option';
        // Menyimpan SKU ke elemen untuk diproses nanti
        div.dataset.sku = item.buyer_sku_code;
        div.onclick = () => selectNominal(item.product_name, item.price_sell, item.buyer_sku_code, div);
        div.innerHTML = `
            <span class="nominal-name">${item.product_name}</span>
            <span class="nominal-price">Rp ${item.price_sell.toLocaleString('id-ID')}</span>
        `;
        container.appendChild(div);
    });
}

let selectedSku = '';

// Pilih Nominal
function selectNominal(name, price, sku, element) {
    selectedNominalName = name;
    selectedPrice = price;
    selectedSku = sku;
    
    document.querySelectorAll('.nominal-option').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
    
    const summaryItem = document.getElementById('summaryItem');
    const summaryPrice = document.getElementById('summaryPrice');
    
    if (summaryItem) summaryItem.innerText = `${selectedGame} - ${name}`;
    if (summaryPrice) summaryPrice.innerText = `Rp ${price.toLocaleString('id-ID')}`;
    
    checkReady();
}

// Reset Nominal
function resetNominalSelection() {
    selectedNominalName = '';
    selectedPrice = 0;
    selectedSku = '';
    
    const summaryItem = document.getElementById('summaryItem');
    const summaryPrice = document.getElementById('summaryPrice');
    const payButton = document.getElementById('payButton');
    
    if (summaryItem) summaryItem.innerText = '-';
    if (summaryPrice) summaryPrice.innerText = 'Rp 0';
    if (payButton) payButton.disabled = true;
}

// Cek Apakah Form Sudah Lengkap
function checkReady() {
    const userId = document.getElementById('userId').value;
    const btn = document.getElementById('payButton');
    
    if (selectedGame && selectedPrice > 0 && userId.length > 0) {
        if (btn) btn.disabled = false;
    } else {
        if (btn) btn.disabled = true;
    }
}

// ============================================
// FUNGSI PEMBAYARAN
// ============================================

async function pay() {
    const userId = document.getElementById('userId').value;
    const btn = document.getElementById('payButton');

    // Validasi input
    if (!selectedGame) {
        alert('❌ Silakan pilih game terlebih dahulu!');
        return;
    }
    
    if (!selectedPrice || selectedPrice <= 0) {
        alert('❌ Silakan pilih nominal terlebih dahulu!');
        return;
    }
    
    if (!userId || userId.trim() === '') {
        alert('❌ Silakan masukkan User ID!');
        document.getElementById('userId').focus();
        return;
    }

    // Validasi Midtrans
    if (typeof snap === 'undefined') {
        alert('❌ Midtrans belum terload!\nPastikan server Node.js sudah berjalan.');
        return;
    }

    // Loading state
    if (btn) {
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';
        btn.disabled = true;
    }

    console.log('💳 Memulai transaksi...');
    console.log('   Game:', selectedGame);
    console.log('   Nominal:', selectedNominalName);
    console.log('   Price:', selectedPrice);
    console.log('   User ID:', userId);

    try {
        const response = await fetch('http://localhost:3000/create-transaction', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                game: selectedGame,
                nominal: selectedNominalName,
                userId: userId,
                price: selectedPrice,
                sku: selectedSku
            })
        });

        const result = await response.json();

        if (result.token) {
            console.log('✅ Token diterima, membuka popup pembayaran...');

            // Simpan data transaksi ke sessionStorage
            sessionStorage.setItem('trekgo_order', JSON.stringify({
                order_id: result.orderId,
                game: selectedGame,
                item: selectedNominalName,
                user_id: userId,
                total: selectedPrice
            }));

            // Buka popup Midtrans Snap
            snap.pay(result.token, {
                onSuccess: function(snapResult) {
                    console.log('✅ Pembayaran Sukses:', snapResult);
                    const params = new URLSearchParams({
                        order_id: snapResult.order_id || result.orderId,
                        game: selectedGame,
                        item: selectedNominalName,
                        user_id: userId,
                        total: selectedPrice
                    });
                    window.location.href = '/success?' + params.toString();
                },
                onPending: function(snapResult) {
                    console.log('⏳ Pembayaran Pending:', snapResult);
                    const params = new URLSearchParams({
                        order_id: snapResult.order_id || result.orderId,
                        game: selectedGame,
                        item: selectedNominalName,
                        user_id: userId,
                        total: selectedPrice
                    });
                    window.location.href = '/success?' + params.toString();
                },
                onError: function(snapResult) {
                    console.log('❌ Pembayaran Error:', snapResult);
                    alert('❌ Pembayaran Gagal!\nSilakan coba lagi.');
                    if (btn) {
                        btn.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
                        btn.disabled = false;
                    }
                },
                onClose: function() {
                    console.log('ℹ️ Popup ditutup oleh user');
                    if (btn) {
                        btn.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
                        btn.disabled = false;
                    }
                }
            });
        } else {
            console.error('❌ Token tidak diterima:', result);
            alert('❌ Gagal membuat transaksi!\n' + (result.error || 'Silakan coba lagi.'));
            if (btn) {
                btn.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
                btn.disabled = false;
            }
        }

    } catch (error) {
        console.error('❌ Error:', error);
        alert('❌ Terjadi kesalahan sistem!\nPastikan server Node.js sudah berjalan.\n\nError: ' + error.message);
        if (btn) {
            btn.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
            btn.disabled = false;
        }
    }
}

// Polling status transaksi
let pollingInterval;

async function startPollingStatus(pendingData) {
    // Hentikan polling yang mungkin masih berjalan sebelumnya
    if (pollingInterval) clearInterval(pollingInterval);
    
    const orderId = typeof pendingData === 'object' ? pendingData.orderId : pendingData;
    
    let attempts = 0;
    const maxAttempts = 100; // Sekitar 5 menit jika setiap 3 detik
    
    pollingInterval = setInterval(async () => {
        attempts++;
        if (attempts > maxAttempts) {
            clearInterval(pollingInterval);
            const btn = document.getElementById('payButton');
            if (btn) {
                btn.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
                btn.disabled = false;
            }
            return;
        }
        
        try {
            const response = await fetch(`http://localhost:3000/api/check-status/${orderId}`);
            const result = await response.json();
            
            if (result.success && result.data) {
                const status = result.data.status;
                if (status === 'success') {
                    clearInterval(pollingInterval);
                    console.log('✅ Polling mendeteksi pembayaran sukses!');
                    
                    // Redirect ke halaman sukses
                    const params = new URLSearchParams({
                        order_id: orderId,
                        game: typeof pendingData === 'object' ? pendingData.game : (result.data.game || ''),
                        item: typeof pendingData === 'object' ? pendingData.item : (result.data.nominal || ''),
                        user_id: typeof pendingData === 'object' ? pendingData.userId : (result.data.user_id || ''),
                        total: typeof pendingData === 'object' ? pendingData.total : (result.data.price || '')
                    });
                    window.location.href = '/success?' + params.toString();
                    
                } else if (status === 'failed' || status === 'expired') {
                    clearInterval(pollingInterval);
                    alert(`❌ Pembayaran Anda gagal atau kedaluwarsa.`);
                    const btn = document.getElementById('payButton');
                    if (btn) {
                        btn.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
                        btn.disabled = false;
                    }
                }
            }
        } catch (err) {
            console.error('Error saat polling:', err);
        }
    }, 3000); // Cek setiap 3 detik
}

// Reset Form
function resetForm() {
    document.getElementById('userId').value = '';
    
    const summaryItem = document.getElementById('summaryItem');
    const summaryPrice = document.getElementById('summaryPrice');
    const payButton = document.getElementById('payButton');
    const selectedGameTitle = document.getElementById('selectedGameTitle');
    const nominalOptions = document.getElementById('nominalOptions');
    
    if (summaryItem) summaryItem.innerText = '-';
    if (summaryPrice) summaryPrice.innerText = 'Rp 0';
    if (payButton) {
        payButton.disabled = true;
        payButton.innerHTML = '<i class="fas fa-lock"></i> Bayar Sekarang';
    }
    
    document.querySelectorAll('.game-card').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.nominal-option').forEach(el => el.classList.remove('selected'));
    
    selectedGame = '';
    selectedGameId = '';
    selectedNominalName = '';
    selectedPrice = 0;
    
    if (selectedGameTitle) {
        selectedGameTitle.innerHTML = '<i class="fas fa-gamepad"></i> Pilih Game Dulu';
    }
    
    if (nominalOptions) {
        nominalOptions.innerHTML = '<p class="placeholder-text">Pilih game terlebih dahulu</p>';
    }
}

// ============================================
// FUNGSI AMBIL DATA DARI DATABASE
// ============================================

// Ambil statistik dari database
async function fetchStats() {
    try {
        const response = await fetch('http://localhost:3000/api/stats');
        const result = await response.json();
        
        if (result.success) {
            console.log('✅ Stats loaded:', result);
            
            const counters = document.querySelectorAll('.stat-number[data-count]');
            console.log('Jumlah counter ditemukan:', counters.length);
            console.log('Counter[0] element:', counters[0]);
            
            if (counters.length > 0) {
                // Pelanggan: tampil statis 50.000+, tidak dianimasikan
                counters[0].textContent = '50.000+';
                
                // Game: selalu 7
                if (counters[1]) {
                    animateCounter(counters[1], 7, false);
                }
                
                // Rating: selalu 100%
                if (counters[2]) {
                    animateCounter(counters[2], 100, false);
                }
            }
            return;
        }
    } catch (error) {
        console.log('⚠️ Gagal mengambil stats dari database, menggunakan data default');
    }
    
    // Fallback: gunakan nilai dari data-count di HTML
    const counters = document.querySelectorAll('.stat-number[data-count]');
    counters.forEach((counter, index) => {
        if (index === 0) {
            counter.textContent = '50.000+'; // Pelanggan statis
        } else {
            const target = parseInt(counter.dataset.count);
            animateCounter(counter, target, false);
        }
    });
}

// Ambil transaksi dari database
async function fetchTransactions() {
    try {
        const response = await fetch('http://localhost:3000/api/transactions/success');
        const result = await response.json();
        
        if (result.success && result.data.length > 0) {
            console.log('✅ Transactions loaded:', result.data.length);
            renderRealTransactions(result.data);
            return;
        }
    } catch (error) {
        console.log('⚠️ Gagal mengambil transaksi dari database');
    }
    
    // Fallback ke data fake
    renderFakeTransactions();
}

// Render transaksi nyata dari database
function renderRealTransactions(transactions) {
    const grid = document.getElementById('transactionsGrid');
    if (!grid) return;
    
    grid.innerHTML = '';
    
    const recentTrans = transactions.slice(0, 6);
    
    if (recentTrans.length === 0) {
        grid.innerHTML = '<p class="placeholder-text">Belum ada transaksi</p>';
        return;
    }
    
    recentTrans.forEach((trans, index) => {
        const card = document.createElement('div');
        card.className = 'transaction-card';
        card.style.animationDelay = (index * 0.1) + 's';
        
        const timeAgo = getTimeAgo(trans.created_at);
        
        card.innerHTML = `
            <div class="transaction-icon">
                <i class="fas fa-check"></i>
            </div>
            <div class="transaction-info">
                <h4>${trans.game}</h4>
                <p>${trans.nominal} untuk User ID ${trans.user_id}</p>
            </div>
            <div class="transaction-time">${timeAgo}</div>
        `;
        
        grid.appendChild(card);
    });
}

// Render transaksi fake (fallback)
function renderFakeTransactions() {
    const grid = document.getElementById('transactionsGrid');
    if (!grid) return;
    
    grid.innerHTML = '';
    
    fakeTransactions.forEach((trans, index) => {
        const card = document.createElement('div');
        card.className = 'transaction-card';
        card.style.animationDelay = (index * 0.1) + 's';
        
        card.innerHTML = `
            <div class="transaction-icon">
                <i class="fas fa-check"></i>
            </div>
            <div class="transaction-info">
                <h4>${trans.game}</h4>
                <p>${trans.item} untuk ${trans.user}</p>
            </div>
            <div class="transaction-time">${trans.time}</div>
        `;
        
        grid.appendChild(card);
    });
}

// ============================================
// FUNGSI ANIMASI COUNTER
// ============================================

function animateCounter(element, target, useSuffix = false) {
    const current = parseInt(element.dataset.current || 0);
    
    // Jangan animasi ulang kalau angkanya sama
    if (current === target) return;
    
    element.dataset.current = target;
    
    const duration = 1500;
    const increment = (target - current) / (duration / 16);
    let val = current;
    
    const timer = setInterval(() => {
        val += increment;
        if ((increment > 0 && val >= target) || (increment < 0 && val <= target)) {
            val = target;
            clearInterval(timer);
        }
        const formatted = Math.floor(val).toLocaleString('id-ID');
        element.textContent = useSuffix ? formatted + '+' : formatted;
    }, 16);
}

// ============================================
// FUNGSI TIME AGO
// ============================================

function getTimeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);
    
    if (seconds < 60) {
        return 'Baru saja';
    } else if (seconds < 3600) {
        const minutes = Math.floor(seconds / 60);
        return minutes + ' menit lalu';
    } else if (seconds < 86400) {
        const hours = Math.floor(seconds / 3600);
        return hours + ' jam lalu';
    } else {
        const days = Math.floor(seconds / 86400);
        return days + ' hari lalu';
    }
}

// ============================================
// FUNGSI LIVE NOTIFICATION
// ============================================

function showLiveNotification() {
    const randomTrans = fakeTransactions[Math.floor(Math.random() * fakeTransactions.length)];
    const customerNames = ['Andi', 'Sarah', 'Budi', 'Rina', 'Dimas', 'Putri', 'Yoga', 'Nia'];
    const randomName = customerNames[Math.floor(Math.random() * customerNames.length)];
    
    const notification = document.createElement('div');
    notification.className = 'live-notification';
    notification.innerHTML = `
        <button class="close-btn" onclick="this.parentElement.remove()">×</button>
        <div class="icon">
            <i class="fas fa-check"></i>
        </div>
        <div class="content">
            <h4>✅ Pembayaran Berhasil!</h4>
            <p>${randomName} membeli ${randomTrans.item} untuk ${randomTrans.game}</p>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

// ============================================
// FUNGSI GENERATE TRANSAKSI BARU
// ============================================

function generateNewTransaction() {
    const games = Object.keys(nominalData);
    const randomGame = games[Math.floor(Math.random() * games.length)];
    const items = nominalData[randomGame];
    const randomItem = items[Math.floor(Math.random() * items.length)];
    const customerNames = ['Andi', 'Sarah', 'Budi', 'Rina', 'Dimas', 'Putri'];
    const randomName = customerNames[Math.floor(Math.random() * customerNames.length)];
    
    const newTrans = {
        game: randomGame,
        user: randomName + '***',
        item: randomItem.name,
        time: 'Baru saja'
    };
    
    fakeTransactions.unshift(newTrans);
    
    if (fakeTransactions.length > 20) {
        fakeTransactions.pop();
    }
    
    renderFakeTransactions();
    showLiveNotification();
}

// ============================================
// SETUP NAVBAR SCROLL EFFECT
// ============================================

function setupNavbarScroll() {
    window.addEventListener('scroll', function() {
        const navbar = document.querySelector('.navbar');
        if (navbar) {
            if (window.scrollY > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
        }
    });
}

// ============================================
// SETUP SMOOTH SCROLL
// ============================================

function setupSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({
                    behavior: 'smooth'
                });
            }
        });
    });
}

// ============================================
// EVENT LISTENERS
// ============================================

// Event listener untuk input user ID
document.getElementById('userId').addEventListener('input', checkReady);

// Event listener untuk tombol bayar
document.getElementById('payButton').addEventListener('click', pay);

// ============================================
// EXPORT (JIKA MENGGUNAKAN MODULE)
// ============================================

// module.exports = {
//     selectGame,
//     selectNominal,
//     pay,
//     resetForm
// };

console.log('✅ TREKGO Script Loaded Successfully');