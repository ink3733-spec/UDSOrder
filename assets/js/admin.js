import firebaseConfig from './firebase-config.js';
import { initializeDatabase } from './init-db.js';

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();
let allOrders = [];
let orderSearchQuery = '';
let orderLayout = localStorage.getItem('uds_admin_layout') || 'list';

// Helper to create Firebase-friendly keys starting with the name
const sanitizeKey = (name) => {
    return name.trim()
        .replace(/[.#$/[\]]/g, '_') // Remove chars not allowed in FB keys
        .replace(/\s+/g, '_');      // Replace spaces with underscores
};


// --- Image Preview Logic ---
window.previewImage = (input, previewId) => {
    const file = input.files[0];
    const containerId = previewId + 'Container';
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            document.getElementById(previewId).src = e.target.result;
            document.getElementById(containerId).style.display = 'block';
        };
        reader.readAsDataURL(file);
    }
};

window.clearPreview = (inputId, containerId) => {
    document.getElementById(inputId).value = '';
    document.getElementById(containerId).style.display = 'none';
};

document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize Default View (Orders)
    listenToOrders();
    updateDashboardStats();
    loadAdminMenu();
    loadAdminToppings();
    loadShopSettings();
    applyOrderLayout(orderLayout);
    updateThemeIcon();

    // 2. Setup DB Button Logic
    const setupBtn = document.getElementById('setupBtn');
    if (setupBtn) {
        setupBtn.addEventListener('click', async () => {
            if (confirm('คุณต้องการรีเซ็ตและสร้างโครงสร้าง Database ใหม่ทั้งหมดใช่หรือไม่? (ข้อมูลเดิมจะถูกลบ)')) {
                setupBtn.disabled = true;
                setupBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Initializing...';
                window.showLoader();
                const success = await initializeDatabase();
                if (success) {
                    alert('สร้างโครงสร้าง Database สำเร็จแล้ว!');
                    window.hideLoader();
                    location.reload();
                } else {
                    alert('เกิดข้อผิดพลาดในการสร้าง Database');
                    window.hideLoader();
                    setupBtn.disabled = false;
                    setupBtn.innerText = 'Setup Database';
                }
            }
        });
    }

    // Toggle Sidebar logic
    window.toggleSidebar = () => {
        const sidebar = document.getElementById('adminSidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar && overlay) {
            sidebar.classList.toggle('open');
            overlay.classList.toggle('show');
        }
    };

    // Swipe Gestures for Sidebar
    let touchStartX = 0;
    let touchStartY = 0;

    document.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].screenX;
        touchStartY = e.changedTouches[0].screenY;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
        const endX = e.changedTouches[0].screenX;
        const endY = e.changedTouches[0].screenY;
        const diffX = endX - touchStartX;
        const diffY = Math.abs(endY - touchStartY);

        const sidebar = document.getElementById('adminSidebar');
        const overlay = document.getElementById('sidebarOverlay');
        const sidebarOpen = sidebar.classList.contains('open');

        // Swipe Right from edge (Open)
        if (!sidebarOpen && touchStartX < 50 && diffX > 80 && diffY < 100) {
            sidebar.classList.add('open');
            overlay.classList.add('show');
        }
        // Swipe Left (Close)
        else if (sidebarOpen && diffX < -80 && diffY < 100) {
            sidebar.classList.remove('open');
            overlay.classList.remove('show');
        }
    }, { passive: true });
});

window.toggleDarkMode = () => {
    const isDark = !document.body.classList.contains('light-theme');
    if (isDark) {
        document.body.classList.add('light-theme');
        localStorage.setItem('uds_theme', 'light');
    } else {
        document.body.classList.remove('light-theme');
        localStorage.setItem('uds_theme', 'dark');
    }
    updateThemeIcon();
};

function updateThemeIcon() {
    const icon = document.querySelector('#themeToggle i');
    if (icon) {
        if (document.body.classList.contains('light-theme')) {
            icon.className = 'fa-solid fa-sun';
        } else {
            icon.className = 'fa-solid fa-moon';
        }
    }
}

function applySavedSettings() {
    const theme = localStorage.getItem('uds_theme') || 'dark';
    if (theme === 'light') {
        document.body.classList.add('light-theme');
    } else {
        document.body.classList.remove('light-theme');
    }
    updateThemeIcon();
}

// Initial Theme Apply
applySavedSettings();

window.setOrderLayout = (layout) => {
    orderLayout = layout;
    localStorage.setItem('uds_admin_layout', layout);
    applyOrderLayout(layout);
};

function applyOrderLayout(layout) {
    const listEl = document.getElementById('adminOrders');
    if (!listEl) return;

    listEl.classList.remove('grid-view', 'list-view');
    listEl.classList.add(`${layout}-view`);

    // Update UI Buttons
    const gridBtn = document.getElementById('orderGridBtn');
    const listBtn = document.getElementById('orderListBtn');
    if (gridBtn && listBtn) {
        gridBtn.style.background = layout === 'grid' ? 'var(--primary)' : 'transparent';
        gridBtn.style.color = layout === 'grid' ? 'var(--secondary)' : 'white';
        listBtn.style.background = layout === 'list' ? 'var(--primary)' : 'transparent';
        listBtn.style.color = layout === 'list' ? 'var(--secondary)' : 'white';
    }
}

// Real-time Order Stream
function listenToOrders() {
    // IMPORTANT: Add ".indexOn": ["timestamp"] to your Firebase Realtime Database rules for "orders" 
    // to ensure this query remains fast as the database grows.
    const ordersRef = db.ref('orders').orderByChild('timestamp').limitToLast(50);
    ordersRef.on('value', (snapshot) => {
        const orders = snapshot.val();
        if (!orders) {
            allOrders = [];
        } else {
            allOrders = Object.keys(orders).map(key => ({
                id: key,
                ...orders[key]
            })).sort((a, b) => b.timestamp - a.timestamp);
        }
        renderOrders();
        renderHistory();
    });
}

function renderOrders() {
    const orderListEl = document.getElementById('adminOrders');
    if (!orderListEl) return;

    let filteredOrders = allOrders.filter(o => o.status === 'waiting' || o.status === 'cooking');

    if (orderSearchQuery) {
        const q = orderSearchQuery.toLowerCase();
        filteredOrders = filteredOrders.filter(o =>
            o.id.toLowerCase().includes(q) ||
            (o.customerName && o.customerName.toLowerCase().includes(q))
        );
    }

    if (filteredOrders.length === 0) {
        orderListEl.innerHTML = '<p style="color:var(--text-muted); padding:40px; text-align:center;">ไม่มีออเดอร์ที่กำลังรอดำเนินการ</p>';
        return;
    }

    orderListEl.innerHTML = filteredOrders.map(order => buildOrderCard(order)).join('');
}

function renderHistory() {
    const historyListEl = document.getElementById('adminHistory');
    if (!historyListEl) return;

    let filteredOrders = allOrders.filter(o => o.status === 'done' || o.status === 'rejected');

    // We can use the same search query for history too if needed, but usually search is for active.
    // Let's keep it simple for now or use the same query.
    if (orderSearchQuery) {
        const q = orderSearchQuery.toLowerCase();
        filteredOrders = filteredOrders.filter(o =>
            o.id.toLowerCase().includes(q) ||
            (o.customerName && o.customerName.toLowerCase().includes(q))
        );
    }

    if (filteredOrders.length === 0) {
        historyListEl.innerHTML = '<p style="color:var(--text-muted); padding:40px; text-align:center;">ไม่พบประวัติออเดอร์</p>';
        return;
    }

    historyListEl.innerHTML = filteredOrders.map(order => buildOrderCard(order)).join('');
}

function buildOrderCard(order) {
    const time = new Date(order.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const items = order.items.map(i => {
        const typeBadge = `<span style="background:var(--primary); color:var(--secondary); padding:4px 10px; border-radius:10px; font-size:0.85rem; font-weight:800; display:inline-flex; align-items:center; gap:6px;"><i class="fa-solid fa-mug-hot"></i> ${i.options.type || 'เย็น'}</span>`;
        const sweetBadge = `<span style="background:rgba(255,215,0,0.15); color:var(--primary); padding:4px 10px; border-radius:10px; font-size:0.85rem; font-weight:800; border:1.5px solid var(--primary); display:inline-flex; align-items:center; gap:6px;"><i class="fa-solid fa-droplet"></i> ${i.options.sweet}</span>`;

        let toppingBadges = '';
        if (i.options.toppings && i.options.toppings.length > 0) {
            toppingBadges = i.options.toppings.map(t => `<span style="background:rgba(0,230,118,0.1); color:#00E676; padding:4px 10px; border-radius:10px; font-size:0.8rem; font-weight:800; border:1.5px solid rgba(0,230,118,0.3); margin-top:6px; margin-right:6px; display:inline-flex; align-items:center; gap:6px;"><i class="fa-solid fa-plus-circle"></i> ${typeof t === 'string' ? t : t.name}</span>`).join('');
        }

        return `
            <div style="margin-bottom:15px; padding-bottom:15px; border-bottom:1px solid rgba(255,255,255,0.05);">
                <div style="font-weight:800; font-size:1.2rem; color:white; margin-bottom:8px; display:flex; justify-content:space-between;">
                    <span>${i.name}</span>
                    <span style="color:var(--primary);">x${i.qty || 1}</span>
                </div>
                <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
                    ${typeBadge}
                    ${sweetBadge}
                </div>
                ${toppingBadges ? `<div style="display:flex; flex-wrap:wrap;">${toppingBadges}</div>` : ''}
                ${i.options.note ? `
                    <div style="font-size:0.95rem; color:var(--secondary); background:var(--primary); padding:8px 15px; border-radius:12px; display:inline-flex; align-items:center; gap:10px; margin-top:10px; font-weight:800; box-shadow:0 4px 15px rgba(255,215,0,0.3);">
                        <i class="fa-solid fa-comment-dots" style="font-size:1.1rem;"></i> ${i.options.note}
                    </div>` : ''}
            </div>
        `;
    }).join('');

    const avatar = order.customerAvatar || `https://ui-avatars.com/api/?name=${order.customerName || 'User'}&background=FFD700&color=000`;
    const methodBadge = `<span style="background:${order.receiveMethod === 'delivery' ? '#FFAB00' : 'rgba(255,255,255,0.1)'}; color:${order.receiveMethod === 'delivery' ? 'black' : 'white'}; padding:6px 15px; border-radius:10px; font-size:0.75rem; font-weight:900; letter-spacing:1px; text-transform:uppercase;">${order.receiveMethod || 'pickup'}</span>`;

    return `
        <div class="order-row animate-fade-in" 
            onclick="openOrderDetail('${order.id}', ${JSON.stringify(order).replace(/"/g, '&quot;')})"
            style="${order.status === 'done' ? 'opacity:0.8' : ''};">
            
            <!-- Left Info Section -->
            <div class="order-info">
                <div style="display:flex; align-items:center; gap:15px;">
                    <img src="${avatar}" style="width:55px; height:55px; border-radius:50%; object-fit:cover; border:3px solid var(--accent); box-shadow: 0 5px 15px rgba(0,0,0,0.3);">
                    <div>
                        <div style="font-weight: 900; color: var(--primary); font-size:1.4rem; letter-spacing:0.5px;">#${order.id.slice(-5).toUpperCase()}</div>
                        <div style="margin-top:4px; display:flex; align-items:center; gap:12px;">
                            ${methodBadge}
                            <span style="font-size: 0.9rem; color: var(--text-muted); font-weight:600;"><i class="fa-regular fa-clock"></i> ${time}</span>
                        </div>
                    </div>
                </div>

                <div style="margin-top:10px;">
                    ${items}
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:15px; border-top:1.5px solid rgba(255,255,255,0.05); flex-wrap:wrap; gap:15px;">
                    <div>
                        <div style="font-size: 0.9rem; color: var(--text-muted); margin-bottom:4px; font-weight:500;">
                            <i class="fa-solid fa-user-circle"></i> ${order.customerName || 'Guest'} • <i class="fa-solid fa-phone"></i> ${order.customerPhone || '-'}
                        </div>
                        <div style="color: var(--primary); font-size:2rem; font-weight:900; letter-spacing:-1px;">฿${order.total.toFixed(2)}</div>
                    </div>
                    
                    <div style="display: flex; gap: 10px; align-items:center;" onclick="event.stopPropagation()">
                        ${order.status === 'waiting' ? `<button onclick="event.stopPropagation(); updateStatus('${order.id}', 'cooking')" class="btn btn-primary" style="height:45px; padding: 0 15px; font-size: 0.9rem; border-radius:12px;">เริ่มทำ</button>` : ''}
                        ${order.status === 'cooking' ? `<button onclick="event.stopPropagation(); updateStatus('${order.id}', 'done')" class="btn btn-primary" style="height:45px; padding: 0 15px; font-size: 0.9rem; border-radius:12px; background:#00E676; color:black;">เสร็จสิ้น</button>` : ''}
                        ${(order.status === 'waiting' || order.status === 'cooking') ? `<button onclick="event.stopPropagation(); rejectOrder('${order.id}')" class="btn btn-outline" style="height:45px; padding: 0 15px; font-size: 0.9rem; color:#ff5252; border-color:rgba(255,82,82,0.3); border-radius:12px;">ปฏิเสธ</button>` : ''}
                        ${(order.status === 'done' || order.status === 'rejected') ? `<button onclick="event.stopPropagation(); deleteOrder('${order.id}')" class="btn btn-primary" style="width:45px; height:45px; background: rgba(255, 82, 82, 0.1); color:#ff5252; border: 1.2px solid rgba(255, 82, 82, 0.2); border-radius:12px;"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                    </div>
                </div>
            </div>

            <!-- Right Slip Section -->
            <div class="order-slip-preview" onclick="event.stopPropagation(); viewSlip('${order.paymentSlip}')">
                ${order.paymentSlip ? `
                    <div style="width:100%; height:100%; position:relative; border-radius:20px; overflow:hidden; border:2px solid rgba(255,255,255,0.08); background:#000; box-shadow: 0 10px 30px rgba(0,0,0,0.4);">
                        <img src="${order.paymentSlip}" style="width:100%; height:100%; object-fit:cover; display:block; opacity:0.85; transition:all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);" onmouseover="this.style.transform='scale(1.1)'; this.style.opacity='1'" onmouseout="this.style.transform='scale(1)'; this.style.opacity='0.85'">
                        <div style="position:absolute; bottom:0; left:0; right:0; background:linear-gradient(transparent, rgba(0,0,0,0.9)); padding:15px 10px; text-align:center; backdrop-filter:blur(2px);">
                            <span style="font-size:0.7rem; color:var(--primary); font-weight:800; text-transform:uppercase;"><i class="fa-solid fa-expand"></i> ดูสลิป</span>
                        </div>
                    </div>
                ` : `
                    <div style="width:100%; height:100%; background:rgba(255,255,255,0.01); border-radius:20px; border:2px dashed rgba(255,255,255,0.1); display:flex; flex-direction:column; align-items:center; justify-content:center; color:var(--text-muted); min-height:120px;">
                        <i class="fa-solid fa-receipt" style="font-size:2rem; opacity:0.1; margin-bottom:12px;"></i>
                        <div style="font-size:0.8rem; font-weight:600;">ไม่มีสลิป</div>
                    </div>
                `}
            </div>
        </div>
    `;
}

window.handleOrderSearch = () => {
    const input = document.getElementById('orderSearch');
    orderSearchQuery = input.value;
    const clearBtn = document.getElementById('clearSearchAdmin');
    if (clearBtn) {
        clearBtn.style.display = orderSearchQuery ? 'block' : 'none';
    }
    renderOrders(allOrders); // Re-render with current allOrders and new search query
};

window.clearSearch = (type) => {
    if (type === 'Admin') {
        const input = document.getElementById('orderSearch');
        input.value = '';
        orderSearchQuery = '';
        document.getElementById('clearSearchAdmin').style.display = 'none';
        renderOrders(allOrders); // Re-render with allOrders (no search query)
        input.focus();
    }
};

// Menu Management logic
function loadAdminMenu() {
    const menuGrid = document.getElementById('adminMenuGrid');
    if (!menuGrid) return;

    db.ref('products').on('value', (snap) => {
        const products = snap.val();
        if (!products) {
            menuGrid.innerHTML = '<p style="color:var(--text-muted); padding:20px; text-align:center; width:100%;">ไม่มีข้อมูลเมนู</p>';
            return;
        }

        menuGrid.innerHTML = Object.keys(products).map(key => {
            const p = products[key];
            const isAvailable = p.available !== false;
            const stock = p.stock || 0;
            const stockColor = stock < 10 ? '#ff5252' : '#00E676';

            return `
                <div class="stat-card" style="padding:15px; border-left:none; border-top:4px solid ${isAvailable ? 'var(--primary)' : '#555'}; background:rgba(255,255,255,0.03); opacity: ${isAvailable ? '1' : '0.6'}; position: relative;">
                    <img src="${p.img}" style="width:100%; height:130px; object-fit:cover; border-radius:12px; margin-bottom:12px; filter: ${isAvailable ? 'none' : 'grayscale(1)'};">
                    <div style="font-weight:700; font-size:0.95rem; margin-bottom:4px; color: white;">${p.name}</div>
                    <div style="color:var(--primary); font-weight:800; font-size:1.1rem; margin-bottom: 10px;">฿${p.price.toFixed(2)}</div>
                    
                    <div style="cursor: pointer; margin-bottom: 12px; background: rgba(${stock < 10 ? '255,82,82' : '0,230,118'}, 0.1); border: 1.5px solid ${stockColor}; padding: 10px; border-radius: 12px; text-align: center; transition: var(--transition);" 
                         onclick="openEditMenu('${key}', ${JSON.stringify(p).replace(/"/g, '&quot;')})">
                        <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; font-weight: 800; margin-bottom: 2px;">สต็อกสินค้า</div>
                        <div style="font-size: 1.1rem; font-weight: 900; color: ${stockColor};">
                            <i class="fa-solid fa-box-open"></i> ${stock} ${stock < 10 ? '<span style="font-size: 0.7rem;">(ต่ำ!)</span>' : ''}
                        </div>
                    </div>

                    <div style="display: flex; align-items: center; justify-content: space-between; background: rgba(0,0,0,0.2); padding: 8px 12px; border-radius: 10px; margin-bottom: 10px;">
                        <span style="font-size: 0.8rem; font-weight: 600; color: ${isAvailable ? 'var(--success)' : 'var(--error)'};">
                            ${isAvailable ? 'พร้อมขาย' : 'สินค้าหมด'}
                        </span>
                        <label class="switch" style="position: relative; display: inline-block; width: 40px; height: 22px;">
                            <input type="checkbox" ${isAvailable ? 'checked' : ''} onchange="toggleProductAvailability('${key}', ${isAvailable})" style="opacity: 0; width: 0; height: 0;">
                            <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ${isAvailable ? 'var(--primary)' : '#555'}; transition: .4s; border-radius: 34px;">
                                <span style="position: absolute; content: ''; height: 16px; width: 16px; left: ${isAvailable ? '20px' : '4px'}; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                            </span>
                        </label>
                    </div>

                    <button class="btn btn-outline" style="width:100%; padding:8px; font-size:0.75rem; color:#ff5252; border-color:rgba(255,82,82,0.2);" onclick="deleteProduct('${key}')">
                        <i class="fa-solid fa-trash-can"></i> ลบเมนู
                    </button>
                </div>
            `;
        }).join('');
        checkLowStock();
    });
}

// Stats & Statistics Reporting
function updateDashboardStats() {
    // Optimization: Only fetch orders from the last 7 days for stats and chart
    // This prevents downloading thousands of orders as the database grows.
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const ordersRef = db.ref('orders').orderByChild('timestamp').startAt(sevenDaysAgo.getTime());

    ordersRef.on('value', (snapshot) => {
        const orders = snapshot.val() || {};
        const orderArray = Object.keys(orders).map(key => ({ id: key, ...orders[key] }));

        const todayTimestamp = new Date().setHours(0, 0, 0, 0);

        // Today's Sales (Only 'done')
        const todaySales = orderArray
            .filter(o => o.status === 'done' && new Date(o.timestamp).setHours(0, 0, 0, 0) === todayTimestamp)
            .reduce((acc, curr) => acc + (curr.total || 0), 0);

        // Total Active/Recent Orders count in this window
        const totalValidOrders = orderArray.filter(o => o.status !== 'rejected').length;

        // Update UI
        const todayStat = document.getElementById('stat-total-today');
        const countStat = document.getElementById('stat-count-total');

        if (todayStat) todayStat.innerText = `฿${todaySales.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
        if (countStat) countStat.innerText = totalValidOrders;

        // Render Report Bars
        renderReportBars(orderArray);
    });
}

function renderReportBars(orders) {
    const container = document.getElementById('chartBarsContainer');
    if (!container) return;

    // 1. Prepare Last 7 Days Range
    const dayLabels = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i);
        last7Days.push({
            dateStamp: d.getTime(),
            label: dayLabels[d.getDay()],
            sales: 0
        });
    }

    // 2. Map only 'done' orders to their respective days
    orders.forEach(order => {
        if (order.status !== 'done') return;
        const orderDate = new Date(order.timestamp).setHours(0, 0, 0, 0);
        const dayMatch = last7Days.find(d => d.dateStamp === orderDate);
        if (dayMatch) {
            dayMatch.sales += (order.total || 0);
        }
    });

    // 3. Find Max Sales for scaling
    const maxSales = Math.max(...last7Days.map(d => d.sales), 100);

    // 4. Inject Dynamic Bars
    container.innerHTML = last7Days.map(day => {
        const height = (day.sales / maxSales) * 100;
        return `
            <div class="report-bar" style="height: ${Math.max(height, 5)}%;" data-label="${day.label}" title="฿${day.sales.toFixed(2)}"></div>
        `;
    }).join('');
}

// Global Actions (Exposed to HTML)
window.updateStatus = (id, newStatus) => {
    db.ref('orders/' + id).update({ status: newStatus });
};

window.deleteOrder = (id) => {
    if (confirm('ยืนยันว่าต้องการลบออเดอร์นี้ออกจากฐานข้อมูลอย่างถาวร?')) {
        db.ref('orders/' + id).remove();
    }
};

window.clearOldOrders = async () => {
    const oldOrders = allOrders.filter(o => o.status === 'done' || o.status === 'rejected');

    if (oldOrders.length === 0) {
        alert('ไม่มีออเดอร์เก่าที่เสร็จสิ้นหรือถูกยกเลิกให้ลบ');
        return;
    }

    if (confirm(`คุณต้องการลบประวัติออเดอร์เก่าที่ "เสร็จสิ้น" หรือ "ยกเลิก" ทั้งหมดจำนวน ${oldOrders.length} รายการใช่หรือไม่? (ข้อมูลจะถูกลบถาวร)`)) {
        try {
            const updates = {};
            oldOrders.forEach(o => {
                updates[`/orders/${o.id}`] = null;
            });
            await db.ref().update(updates);
            alert('ล้างประวัติออเดอร์เก่าสำเร็จ!');
        } catch (error) {
            console.error(error);
            alert('เกิดข้อผิดพลาดในการลบข้อมูล');
        }
    }
};

window.openOrderDetail = (id, order) => {
    const content = document.getElementById('orderDetailContent');
    const items = (order.items || []).map(i => `
        <div style="background:rgba(255,255,255,0.03); padding:15px; border-radius:18px; margin-bottom:10px; border:1px solid rgba(255,255,255,0.05);">
            <div style="font-weight:900; display:flex; justify-content:space-between; align-items:center; font-size:1.15rem;">
                <span style="color:white;">${i.name} <span style="color:var(--primary); margin-left:10px;">x${i.qty || 1}</span></span>
                <span style="color:var(--primary);">฿${(i.finalPrice || 0).toFixed(2)}</span>
            </div>
            
            <div style="margin-top:10px; display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <span style="background:var(--primary); color:var(--secondary); padding:4px 12px; border-radius:10px; font-size:0.85rem; font-weight:800; display:inline-flex; align-items:center; gap:6px;"><i class="fa-solid fa-mug-hot"></i> ${i.options.type || 'เย็น'}</span>
                    <span style="background:rgba(255,215,0,0.1); color:var(--primary); padding:4px 12px; border-radius:10px; font-size:0.85rem; font-weight:800; border:1.5px solid var(--primary); display:inline-flex; align-items:center; gap:6px;"><i class="fa-solid fa-droplet"></i> ${i.options.sweet}</span>
                </div>
                ${i.options.toppings && i.options.toppings.length ? `
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${i.options.toppings.map(t => `<span style="background:rgba(0,230,118,0.1); color:#00E676; padding:4px 10px; border-radius:8px; font-size:0.8rem; font-weight:800; border:1.5px solid rgba(0,230,118,0.2);"><i class="fa-solid fa-plus-circle"></i> ${typeof t === 'string' ? t : t.name}</span>`).join('')}
                    </div>
                ` : ''}
                ${i.options.note ? `<div style="font-size:0.95rem; color:var(--secondary); background:var(--primary); padding:8px 15px; border-radius:12px; display:inline-flex; align-items:center; gap:8px; margin-top:5px; font-weight:800;"><i class="fa-solid fa-comment-dots"></i> โน้ต: ${i.options.note}</div>` : ''}
            </div>
        </div>
    `).join('');

    content.innerHTML = `
        <div class="order-detail-flex-container">
            <!-- LEFT COLUMN: Information and Items -->
            <div style="flex: 1.5; min-width: 300px;">
                <div style="margin-bottom: 20px; background:rgba(255,255,255,0.02); padding:15px; border-radius:18px; border-left:5px solid var(--primary);">
                    <h2 style="font-size: 1.8rem; font-weight: 900; color: var(--primary); margin-bottom: 5px; letter-spacing:-0.5px;">ออเดอร์ #${order.id.slice(-5).toUpperCase()}</h2>
                    <div style="display: flex; gap: 15px; color: var(--text-muted); font-size: 0.95rem; font-weight:600; flex-wrap:wrap;">
                        <span><i class="fa-solid fa-user" style="color:var(--primary);"></i> ${order.customerName || 'Guest'}</span>
                        <span><i class="fa-solid fa-phone" style="color:var(--primary);"></i> ${order.customerPhone || '-'}</span>
                        <span><i class="fa-solid fa-clock" style="color:var(--primary);"></i> ${new Date(order.timestamp).toLocaleTimeString()}</span>
                    </div>
                </div>

                <div style="margin-bottom: 25px;">
                    <h3 style="font-size: 0.85rem; text-transform: uppercase; letter-spacing: 2px; color: var(--text-muted); margin-bottom: 12px; font-weight:800; display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-list-ul"></i> รายการสั่งซื้อ</h3>
                    <div style="display: flex; flex-direction: column; gap:10px;">
                        ${items}
                    </div>
                </div>

                <div style="background: linear-gradient(135deg, rgba(255, 215, 0, 0.15) 0%, rgba(255, 215, 0, 0.05) 100%); padding: 20px; border-radius: 20px; border: 1px solid rgba(255, 215, 0, 0.2); display: flex; justify-content: space-between; align-items: center; box-shadow: 0 10px 30px rgba(0,0,0,0.2);">
                    <span style="font-weight: 900; font-size: 1.3rem; color:white;">ยอดชำระสุทธิ</span>
                    <span style="font-weight: 900; font-size: 2.2rem; color: var(--primary); letter-spacing:-1px;">฿${(order.total || 0).toFixed(2)}</span>
                </div>
            </div>

            <!-- RIGHT COLUMN: Payment Evidence -->
            <div style="flex: 1; min-width: 280px; max-width: 400px;">
                <h3 style="font-size: 0.85rem; text-transform: uppercase; letter-spacing: 2px; color: var(--text-muted); margin-bottom: 12px; font-weight:800; display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-receipt"></i> หลักฐานโอนเงิน</h3>
                ${order.paymentSlip ? `
                    <div class="payment-preview-card" style="position: relative; border-radius: 20px; overflow: hidden; background: #000; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 15px 40px rgba(0,0,0,0.4);">
                        <img src="${order.paymentSlip}" style="width: 100%; display: block; border-radius: 20px; opacity: 0.95; cursor: zoom-in;" onclick="viewSlip('${order.paymentSlip}')">
                    </div>
                ` : `
                    <div style="height: 250px; background: rgba(255,255,255,0.02); border-radius: 20px; border: 2px dashed rgba(255,255,255,0.05); display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--text-muted);">
                        <i class="fa-solid fa-receipt" style="font-size: 2.5rem; margin-bottom: 15px; opacity: 0.1;"></i>
                        <p style="font-size: 0.9rem; font-weight:600;">ไม่พบข้อมูลสลิป</p>
                    </div>
                `}
            </div>
        </div>

        <!-- Action Bar in Modal -->
        <div style="margin-top: 30px; display: flex; gap: 15px; justify-content: flex-end; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 20px;">
            ${order.status === 'waiting' ? `
                <button onclick="updateStatus('${order.id}', 'cooking'); closeOrderDetailModal();" class="btn btn-primary" style="height:50px; padding: 0 25px; font-size:1rem; border-radius:14px;">
                    <i class="fa-solid fa-clipboard-check"></i> รับออเดอร์ & เริ่มทำ
                </button>
            ` : ''}
            ${order.status === 'cooking' ? `
                <button onclick="updateStatus('${order.id}', 'done'); closeOrderDetailModal();" class="btn btn-primary" style="height:50px; padding: 0 25px; font-size:1rem; border-radius:14px; background:#00E676; color:black;">
                    <i class="fa-solid fa-check-double"></i> ดำเนินการเสร็จสิ้น
                </button>
            ` : ''}
            ${(order.status === 'waiting' || order.status === 'cooking') ? `
                <button onclick="rejectOrder('${order.id}'); closeOrderDetailModal();" class="btn btn-outline" style="height:50px; padding: 0 20px; font-size:1rem; color:#ff5252; border-color:rgba(255,82,82,0.2); border-radius:14px;">
                    <i class="fa-solid fa-times-circle"></i> ปฏิเสธ
                </button>
            ` : ''}
        </div>
    `;
    document.getElementById('orderDetailModal').style.display = 'flex';
};

window.closeOrderDetailModal = () => {
    document.getElementById('orderDetailModal').style.display = 'none';
};

window.rejectOrder = (id) => {
    document.getElementById('rejectOrderId').value = id;
    document.getElementById('rejectReason').value = '';
    document.getElementById('rejectModal').style.display = 'flex';
};

window.closeRejectModal = () => {
    document.getElementById('rejectModal').style.display = 'none';
};

window.confirmReject = async () => {
    const id = document.getElementById('rejectOrderId').value;
    const reason = document.getElementById('rejectReason').value;

    if (!reason.trim()) {
        alert('กรุณาระบุเหตุผลในการปฏิเสธ');
        return;
    }

    try {
        await db.ref('orders/' + id).update({
            status: 'rejected',
            rejectNote: reason
        });
        alert('ปฏิเสธรายการเรียบร้อย');
        closeRejectModal();
    } catch (error) {
        alert('เกิดข้อผิดพลาด');
    }
};

// Menu CRUD Actions 
window.openAddMenu = () => {
    document.getElementById('menuModalTitle').innerText = 'เพิ่มเมนูใหม่';
    document.getElementById('menuForm').reset();
    document.getElementById('menuId').value = '';
    document.getElementById('menuModal').style.display = 'flex';
};

window.openEditMenu = (id, product) => {
    document.getElementById('menuModalTitle').innerText = 'แก้ไขเมนู';
    document.getElementById('menuId').value = id;
    document.getElementById('menuName').value = product.name;
    document.getElementById('menuPrice').value = product.price;
    document.getElementById('menuCategory').value = product.category || 'น้ำ';
    document.getElementById('menuStock').value = product.stock || 0;
    document.getElementById('menuImg').value = product.img || '';

    // Show preview for existing image
    if (product.img) {
        document.getElementById('menuPreview').src = product.img;
        document.getElementById('menuPreviewContainer').style.display = 'block';
    } else {
        document.getElementById('menuPreviewContainer').style.display = 'none';
    }
    document.getElementById('menuModal').style.display = 'flex';
};

window.closeMenuModal = () => {
    document.getElementById('menuModal').style.display = 'none';
};

if (document.getElementById('menuForm')) {
    document.getElementById('menuForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('menuId').value;
        const name = document.getElementById('menuName').value;
        const price = parseFloat(document.getElementById('menuPrice').value);
        const category = document.getElementById('menuCategory').value;
        const stock = parseInt(document.getElementById('menuStock').value) || 0;
        let img = document.getElementById('menuImg').value;
        const fileInput = document.getElementById('menuFile');
        const progress = document.getElementById('uploadProgressMenu');

        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn.innerText;

        // If a new file is selected, upload it first
        if (fileInput.files.length > 0) {
            try {
                submitBtn.disabled = true;
                submitBtn.innerText = "กำลังอัปโหลดรูป...";
                progress.style.display = 'block';
                window.showLoader();
                const uploadedUrl = await uploadFileToDrive(fileInput.files[0], 'products', img);
                if (uploadedUrl) img = uploadedUrl;
            } catch (err) {
                alert("อัปโหลดรูปไม่สำเร็จ: " + err);
                window.hideLoader();
                submitBtn.disabled = false;
                submitBtn.innerText = originalBtnText;
                progress.style.display = 'none';
                return;
            } finally {
                progress.style.display = 'none';
            }
        }

        const data = {
            name,
            price,
            category,
            img,
            stock,
            available: stock > 0
        };

        try {
            const newId = sanitizeKey(name);
            if (id) {
                if (id !== newId) {
                    // Name changed: Move data to new key
                    await db.ref('products/' + newId).set(data);
                    await db.ref('products/' + id).remove();
                } else {
                    await db.ref('products/' + id).update(data);
                }
            } else {
                // New product: use name-based key
                await db.ref('products/' + newId).set(data);
            }
            closeMenuModal();
            window.hideLoader();
            // Clear file input
            document.getElementById('menuFile').value = '';
            document.getElementById('menuPreviewContainer').style.display = 'none';
        } catch (err) {
            alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล');
            window.hideLoader();
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerText = originalBtnText;
        }
    });
}

window.viewSlip = (slip) => {
    const modal = document.getElementById('slipViewModal');
    const img = document.getElementById('slipViewImage');
    if (modal && img) {
        img.src = slip;
        modal.style.display = 'flex';
    }
};

window.closeSlipModal = () => {
    const modal = document.getElementById('slipViewModal');
    if (modal) modal.style.display = 'none';
};

window.deleteProduct = async (id) => {
    if (confirm('คุณแน่ใจว่าต้องการลบเมนูนี้ออกจากร้านอย่างถาวร?')) {
        try {
            await db.ref('products/' + id).remove();
            alert('ลบเมนูเรียบร้อย!');
        } catch (err) {
            alert('ไม่สามารถลบข้อมูลได้');
        }
    }
};

window.toggleProductAvailability = async (id, currentStatus) => {
    try {
        await db.ref('products/' + id).update({
            available: !currentStatus
        });
    } catch (err) {
        alert('เกิดข้อผิดพลาดในการอัปเดตสถานะ');
    }
};

// --- Topping Management Logic ---
function loadAdminToppings() {
    const listEl = document.getElementById('adminToppingList');
    if (!listEl) return;

    db.ref('toppings').on('value', (snap) => {
        const toppings = snap.val();
        if (!toppings) {
            listEl.innerHTML = '<p style="color:var(--text-muted); grid-column: 1/-1; text-align:center; padding: 20px;">ไม่มีข้อมูลท็อปปิ้ง</p>';
            return;
        }

        listEl.innerHTML = Object.keys(toppings).map(key => {
            const t = toppings[key];
            const isAvailable = t.available !== false;
            const stock = t.stock || 0;
            const stockColor = stock < 10 ? '#ff5252' : '#00E676';

            return `
                <div class="glass-card" style="padding: 20px; border-left: 4px solid ${isAvailable ? 'var(--primary)' : '#555'}; background: rgba(255,255,255,0.02); display: flex; justify-content: space-between; align-items: center; opacity: ${isAvailable ? '1' : '0.6'}; transition: var(--transition);">
                    <div style="flex: 1;">
                        <div style="font-weight: 700; font-size: 1.1rem; color: white;">${t.name}</div>
                        <div style="color: var(--primary); font-weight: 800; margin-bottom: 10px;">+ ฿${t.price.toFixed(2)}</div>
                        
                        <div style="cursor: pointer; background: rgba(${stock < 10 ? '255,82,82' : '0,230,118'}, 0.1); border: 1.5px solid ${stockColor}; padding: 8px 15px; border-radius: 12px; display: inline-flex; align-items: center; gap: 10px; transition: var(--transition);" 
                             onclick="openEditTopping('${key}', ${JSON.stringify(t).replace(/"/g, '&quot;')})">
                            <i class="fa-solid fa-box" style="color: ${stockColor};"></i>
                            <span style="font-weight: 800; color: ${stockColor}; font-size: 0.9rem;">สต็อก: ${stock} ${stock < 10 ? '(ด่วน!)' : ''}</span>
                        </div>
                    </div>
                    
                    <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 12px;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <span style="font-size: 0.75rem; font-weight: 600; color: ${isAvailable ? 'var(--success)' : 'var(--error)'};">
                                ${isAvailable ? 'เปิดบริการ' : 'ปิดชั่วคราว'}
                            </span>
                            <label class="switch" style="position: relative; display: inline-block; width: 40px; height: 22px;">
                                <input type="checkbox" ${isAvailable ? 'checked' : ''} onchange="toggleToppingAvailability('${key}', ${isAvailable})" style="opacity: 0; width: 0; height: 0;">
                                <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ${isAvailable ? 'var(--primary)' : '#555'}; transition: .4s; border-radius: 34px;">
                                    <span style="position: absolute; content: ''; height: 16px; width: 16px; left: ${isAvailable ? '20px' : '4px'}; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                </span>
                            </label>
                        </div>
                        <button class="btn btn-outline" style="padding: 6px 12px; font-size: 0.7rem; color: #ff5252; border-color: rgba(255,82,82,0.2);" onclick="deleteTopping('${key}')">
                            <i class="fa-solid fa-trash"></i> ลบท็อปปิ้ง
                        </button>
                    </div>
                </div>
            `;
        }).join('');
        checkLowStock();
    });
}

function checkLowStock() {
    const alertBar = document.getElementById('lowStockAlert');
    const itemsList = document.getElementById('lowStockItemsList');
    if (!alertBar || !itemsList) return;

    // Get products and toppings
    db.ref().once('value', (snap) => {
        const data = snap.val();
        const lowStockItems = [];

        if (data.products) {
            Object.keys(data.products).forEach(k => {
                const p = data.products[k];
                if ((p.stock || 0) < 10) lowStockItems.push({ name: p.name, type: 'เมนู' });
            });
        }
        if (data.toppings) {
            Object.keys(data.toppings).forEach(k => {
                const t = data.toppings[k];
                if ((t.stock || 0) < 10) lowStockItems.push({ name: t.name, type: 'ท็อปปิ้ง' });
            });
        }

        if (lowStockItems.length > 0) {
            alertBar.style.display = 'block';
            itemsList.innerHTML = lowStockItems.map(item => `
                <span style="background: rgba(255, 255, 255, 0.1); padding: 4px 10px; border-radius: 8px; border: 1px solid rgba(255, 82, 82, 0.2);">
                    [${item.type}] ${item.name}
                </span>
            `).join('');
        } else {
            alertBar.style.display = 'none';
        }
    });
}

window.openEditTopping = (id, topping) => {
    document.getElementById('toppingModalTitle').innerText = 'แก้ไขท็อปปิ้ง';
    document.getElementById('toppingId').value = id;
    document.getElementById('toppingName').value = topping.name;
    document.getElementById('toppingPrice').value = topping.price;
    document.getElementById('toppingStock').value = topping.stock || 0;
    document.getElementById('toppingModal').style.display = 'flex';
};

window.closeToppingModal = () => {
    document.getElementById('toppingModal').style.display = 'none';
};

if (document.getElementById('toppingForm')) {
    document.getElementById('toppingForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('toppingId').value;
        const name = document.getElementById('toppingName').value.trim();
        const price = parseFloat(document.getElementById('toppingPrice').value);
        const stock = parseInt(document.getElementById('toppingStock').value) || 0;
        let img = '';

        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn.innerText;
        window.showLoader();

        if (!name) return;

        const data = {
            name,
            price,
            stock,
            img,
            available: stock > 0
        };

        try {
            const newId = sanitizeKey(name);
            if (id) {
                if (id !== newId) {
                    await db.ref('toppings/' + newId).set(data);
                    await db.ref('toppings/' + id).remove();
                } else {
                    await db.ref('toppings/' + id).update(data);
                }
            } else {
                await db.ref('toppings/' + newId).set(data);
            }
            alert('บันทึกข้อมูลท็อปปิ้งเรียบร้อย!');
            window.hideLoader();
            closeToppingModal();
        } catch (err) {
            alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล');
            window.hideLoader();
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerText = originalBtnText;
        }
    });
}

window.deleteTopping = async (id) => {
    if (confirm('คุณแน่ใจว่าต้องการลบท็อปปิ้งนี้ใช่หรือไม่?')) {
        try {
            await db.ref('toppings/' + id).remove();
            alert('ลบท็อปปิ้งเรียบร้อย!');
        } catch (err) {
            alert('ไม่สามารถลบข้อมูลได้');
        }
    }
};

window.toggleToppingAvailability = async (id, currentStatus) => {
    try {
        await db.ref('toppings/' + id).update({
            available: !currentStatus
        });
    } catch (err) {
        alert('เกิดข้อผิดพลาดในการอัปเดตสถานะ');
    }
};

// --- Shop Settings Logic ---
async function loadShopSettings() {
    db.ref('settings/shop').on('value', (snap) => {
        const settings = snap.val();
        if (settings) {
            if (settings.qrCode) {
                const qrImg = document.getElementById('qrPreview');
                const qrUrlInput = document.getElementById('qrCodeUrl');
                if (qrImg) qrImg.src = settings.qrCode;
                if (qrUrlInput) qrUrlInput.value = settings.qrCode;
                const container = document.getElementById('qrPreviewContainer');
                if (container) container.style.display = 'block';
            }
            if (settings.googleScriptUrl) {
                const urlInput = document.getElementById('googleScriptUrl');
                if (urlInput) urlInput.value = settings.googleScriptUrl;
                localStorage.setItem('uds_google_script_url', settings.googleScriptUrl);
            }
        }
    });
}

window.saveShopSettings = async () => {
    const fileInput = document.getElementById('qrCodeFile');
    let qrUrl = document.getElementById('qrCodeUrl').value;
    const progress = document.getElementById('saveSettingsProgress');
    const saveBtn = document.querySelector('[onclick="saveShopSettings()"]');
    if (!saveBtn) return;
    const originalText = saveBtn.innerHTML;

    if (progress) progress.style.display = 'block';
    saveBtn.disabled = true;
    window.showLoader();

    try {
        if (fileInput && fileInput.files.length > 0) {
            const uploadedUrl = await uploadFileToDrive(fileInput.files[0], 'settings', qrUrl);
            if (uploadedUrl) qrUrl = uploadedUrl;
        }

        const scriptUrl = document.getElementById('googleScriptUrl')?.value || '';

        await db.ref('settings/shop').update({
            qrCode: qrUrl,
            googleScriptUrl: scriptUrl,
            updatedAt: firebase.database.ServerValue.TIMESTAMP
        });

        alert('✅ บันทึกข้อมูลตั้งค่าเรียบร้อย!');
        window.hideLoader();
        if (fileInput) fileInput.value = '';
    } catch (err) {
        alert('❌ เกิดข้อผิดพลาด: ' + err);
        window.hideLoader();
    } finally {
        if (progress) progress.style.display = 'none';
        saveBtn.disabled = false;
        saveBtn.innerHTML = originalText;
    }
};

// Touch gestures for Admin
let touchStartX = 0;
let touchStartY = 0;

document.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}, { passive: true });

document.addEventListener('touchend', (e) => {
    const endX = e.changedTouches[0].screenX;
    const endY = e.changedTouches[0].screenY;
    const diffX = endX - touchStartX;
    const diffY = endY - touchStartY;

    const sidebar = document.getElementById('adminSidebar');
    if (sidebar && sidebar.classList.contains('open') && diffX < -80 && Math.abs(diffY) < 100) {
        toggleSidebar();
    }

    if (diffX < -100 || diffY > 100) {
        document.querySelectorAll('.modal').forEach(modal => {
            if (modal.style.display === 'flex' || modal.style.display === 'block') {
                if (modal.id === 'menuModal') closeMenuModal();
                if (modal.id === 'toppingModal') closeToppingModal();
                if (modal.id === 'orderDetailModal') closeOrderDetailModal();
                if (modal.id === 'rejectModal') closeRejectModal();
                if (modal.id === 'slipViewModal') closeSlipModal();
            }
        });
    }
}, { passive: true });