import firebaseConfig from './firebase-config.js';

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();

let cart = [];
let currentProduct = null;
let allProducts = [];
let selectedCategory = 'ทั้งหมด';
let menuSearchQuery = '';
let userData = {
    id: sessionStorage.getItem('uds_user_uid') || localStorage.getItem('uds_user_id') || 'u' + Math.random().toString(36).substr(2, 9),
    name: sessionStorage.getItem('uds_user_name') || localStorage.getItem('uds_user_name') || 'Customer_' + Math.random().toString(36).substr(2, 4),
    avatar: sessionStorage.getItem('uds_user_avatar') || localStorage.getItem('uds_user_avatar') || ''
};

// Persistence (Ensure it's in localStorage for safety)
localStorage.setItem('uds_user_id', userData.id);

// Notification state
let lastOrderStatuses = {};
const notificationAudio = new Audio('https://raw.githubusercontent.com/Zeta-S/Messenger-Sound/master/messenger.mp3');
notificationAudio.volume = 0.5;

// Load UI and listen for profile changes
document.addEventListener('DOMContentLoaded', () => {
    syncUserProfile();
    fetchProducts();
    fetchShopSettings();
    listenToMyOrders();
});

async function syncUserProfile() {
    // We already have userData from sessionStorage (set during login from Sheets)
    updateProfileUI();
}


async function fetchProducts() {
    // Fetch Products
    const productsRef = db.ref('products');
    productsRef.on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            allProducts = Object.keys(data).map(key => ({
                id: key,
                ...data[key]
            }));
            filterProducts();
        }
    });
}

async function fetchShopSettings() {
    db.ref('settings/shop').on('value', (snap) => {
        const settings = snap.val();
        if (settings && settings.qrCode) {
            const qrImg = document.getElementById('qrCodeImg');
            if (qrImg) qrImg.src = settings.qrCode;
        }
    });
}


window.handleMenuSearch = () => {
    const input = document.getElementById('menuSearch');
    menuSearchQuery = input.value;
    const clearBtn = document.getElementById('clearSearchMenu');
    if (clearBtn) {
        clearBtn.style.display = menuSearchQuery ? 'block' : 'none';
    }
    filterProducts();
};

window.setCategory = (cat) => {
    selectedCategory = cat;
    // Update UI chips
    document.querySelectorAll('.cat-chip').forEach(chip => {
        const isSelected = chip.getAttribute('onclick').includes(`'${cat}'`);
        chip.classList.toggle('selected', isSelected);
    });
    filterProducts();
};

window.clearSearch = (type) => {
    if (type === 'Menu') {
        const input = document.getElementById('menuSearch');
        input.value = '';
        menuSearchQuery = '';
        document.getElementById('clearSearchMenu').style.display = 'none';
        filterProducts();
        input.focus();
    }
};

function filterProducts() {
    let filtered = allProducts;

    // Filter by Category
    if (selectedCategory !== 'ทั้งหมด') {
        filtered = filtered.filter(p => p.category === selectedCategory);
    }

    // Filter by Search
    if (menuSearchQuery) {
        const q = menuSearchQuery.toLowerCase();
        filtered = filtered.filter(p =>
            p.name.toLowerCase().includes(q) ||
            (p.category && p.category.toLowerCase().includes(q))
        );
    }

    renderMenu(filtered);
}


function renderMenu(products) {
    const grid = document.getElementById('menuGrid');
    if (!grid) return;
    grid.innerHTML = products.map(p => {
        // Product is available only if: available property is not false AND (stock is not defined OR stock > 0)
        const isAvailable = p.available !== false && (p.stock === undefined || p.stock > 0);
        return `
            <div class="product-card animate-fade-in" 
                 ${isAvailable ? `onclick="openDetails('${p.id}', ${JSON.stringify(p).replace(/"/g, '&quot;')})"` : ''}
                 style="${isAvailable ? '' : 'opacity: 0.6; cursor: not-allowed; position: relative;'}">
                <img src="${p.img}" class="product-img" alt="${p.name}" style="${isAvailable ? '' : 'filter: grayscale(0.8);'}">
                <div class="product-info">
                    <div class="product-name">${p.name}</div>
                    <div class="product-price">฿${p.price.toFixed(2)}</div>
                </div>
                ${!isAvailable ? `
                    <div style="position: absolute; top: 10px; right: 10px; background: var(--error); color: white; padding: 4px 10px; border-radius: 8px; font-weight: 800; font-size: 0.75rem; box-shadow: 0 4px 10px rgba(255,82,82,0.3);">
                        สินค้าหมด
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');
}

let editingIndex = -1;

window.openDetails = (id, product, existingIndex = -1) => {
    editingIndex = existingIndex;

    // If editing, use existing options, else default
    if (existingIndex > -1) {
        const item = cart[existingIndex];
        currentProduct = {
            id: item.productId || id,
            name: item.name,
            price: item.price,
            img: item.img,
            qty: item.qty || 1,
            options: { ...item.options }
        };
    } else {
        currentProduct = {
            id: id,
            ...product,
            qty: 1,
            options: { sweet: '50%', type: 'เย็น', toppings: [] }
        };
    }

    const modal = document.getElementById('customModal');
    const body = document.getElementById('modalBody');

    const isDessert = (product.category === 'ของหวาน');

    body.innerHTML = `
        <div class="modal-flex-container">
            <!-- Left Side: Image (Large screens) -->
            <div class="modal-image-side">
                <img src="${currentProduct.img}" class="modal-main-img">
            </div>

            <!-- Right Side: Options -->
            <div class="modal-options-side">
                <h2>${currentProduct.name}</h2>
                <div class="product-price">฿${currentProduct.price.toFixed(2)}</div>
                
                <div id="drinkOptions" style="${isDessert ? 'display:none;' : ''}">
                    <div class="opt-title"><i class="fa-solid fa-droplet" style="color:var(--primary)"></i> ความหวาน</div>
                    <div class="opt-group">
                        <button class="opt-btn ${currentProduct.options.sweet === '0%' ? 'selected' : ''}" onclick="setOpt('sweet', '0%')">0%</button>
                        <button class="opt-btn ${currentProduct.options.sweet === '25%' ? 'selected' : ''}" onclick="setOpt('sweet', '25%')">25%</button>
                        <button class="opt-btn ${currentProduct.options.sweet === '50%' ? 'selected' : ''}" onclick="setOpt('sweet', '50%')">50%</button>
                        <button class="opt-btn ${currentProduct.options.sweet === '100%' ? 'selected' : ''}" onclick="setOpt('sweet', '100%')">100%</button>
                    </div>

                    <div class="opt-title"><i class="fa-solid fa-mug-hot" style="color:var(--primary)"></i> ประเภท</div>
                    <div class="opt-group">
                        <button class="opt-btn ${currentProduct.options.type === 'ร้อน' ? 'selected' : ''}" onclick="setOpt('type', 'ร้อน')">ร้อน</button>
                        <button class="opt-btn ${currentProduct.options.type === 'เย็น' ? 'selected' : ''}" onclick="setOpt('type', 'เย็น')">เย็น</button>
                        <button class="opt-btn ${currentProduct.options.type === 'ปั่น' ? 'selected' : ''}" onclick="setOpt('type', 'ปั่น')">ปั่น</button>
                    </div>
                </div>

                <div class="opt-title"><i class="fa-solid fa-plus-circle" style="color:var(--primary)"></i> เพิ่มท็อปปิ้ง (+฿10)</div>
                <div class="opt-group" id="toppingGroup">
                    <span style="font-size:0.8rem; color:var(--text-muted);">Loading toppings...</span>
                </div>

                <div class="opt-title"><i class="fa-solid fa-comment-dots" style="color:var(--primary)"></i> โน้ตเพิ่มเติม</div>
                <textarea id="orderNote" placeholder="ระบุสิ่งที่ต้องการเพิ่มเติม (เช่น หวานน้อยมาก, เพิ่มมุก)..." 
                    class="order-note-input">${currentProduct.options.note || ''}</textarea>

                <div class="opt-title"><i class="fa-solid fa-layer-group" style="color:var(--primary)"></i> จำนวน</div>
                <div class="qty-selector-container">
                    <button class="qty-btn" onclick="changeQty(-1)">-</button>
                    <span id="qtyDisp" class="qty-display">${currentProduct.qty}</span>
                    <button class="qty-btn" style="background: var(--primary); color: var(--secondary);" onclick="changeQty(1)">+</button>
                </div>

                <button class="btn btn-primary buy-btn" onclick="addToCart()">
                    ${editingIndex > -1 ? 'อัปเดตออเดอร์' : 'เพิ่มลงตะกร้า'} 
                    <span id="modalTotal" style="margin-left: 10px; opacity: 0.7;">฿0.00</span>
                </button>
            </div>
        </div>
    `;

    modal.style.display = 'flex';
    updateModalPrice();

    // Fetch and render toppings dynamically
    db.ref('toppings').once('value', (snap) => {
        const tops = snap.val();
        const topEl = document.getElementById('toppingGroup');
        if (tops && topEl) {
            topEl.innerHTML = Object.keys(tops).map(key => {
                const t = tops[key];
                const isAvailable = t.available !== false;
                const stock = t.stock ?? 0;
                const isOutOfStock = !isAvailable || stock === 0;
                const isSelected = currentProduct.options.toppings.some(st => st.id === key);

                return `<button class="opt-btn ${isSelected ? 'selected' : ''}" 
                        ${!isOutOfStock ? `onclick="toggleTopping('${key}', '${t.name}', ${t.price})"` : 'disabled'} 
                        style="${isOutOfStock ? 'opacity: 0.4; cursor: not-allowed; text-decoration: line-through;' : ''}">
                        ${t.name} ${isOutOfStock ? '(หมด)' : stock < 10 ? `(เหลือ ${stock})` : ''}
                </button>`;
            }).join('');
        }
    });
}

window.changeQty = (delta) => {
    currentProduct.qty = Math.max(1, currentProduct.qty + delta);
    const disp = document.getElementById('qtyDisp');
    if (disp) disp.innerText = currentProduct.qty;
    updateModalPrice();
}

function updateModalPrice() {
    const extra = currentProduct.options.toppings.reduce((acc, curr) => acc + curr.price, 0);
    const total = (currentProduct.price + extra) * currentProduct.qty;
    const modalTotal = document.getElementById('modalTotal');
    if (modalTotal) modalTotal.innerText = `฿${total.toFixed(2)}`;
}

window.setOpt = (type, val) => {
    currentProduct.options[type] = val;
    const btns = event.target.parentElement.querySelectorAll('.opt-btn');
    btns.forEach(b => b.classList.remove('selected'));
    event.target.classList.add('selected');
}

window.toggleTopping = (id, name, price = 10) => {
    const idx = currentProduct.options.toppings.findIndex(t => t.id === id);
    if (idx > -1) {
        currentProduct.options.toppings.splice(idx, 1);
        event.target.classList.remove('selected');
    } else {
        currentProduct.options.toppings.push({ id, name, price });
        event.target.classList.add('selected');
    }
    updateModalPrice();
}

window.addToCart = () => {
    const note = document.getElementById('orderNote').value;
    const extra = currentProduct.options.toppings.reduce((acc, curr) => acc + curr.price, 0);
    const finalItem = {
        productId: currentProduct.id,
        name: currentProduct.name,
        price: currentProduct.price,
        img: currentProduct.img,
        qty: currentProduct.qty,
        finalPrice: (currentProduct.price + extra) * currentProduct.qty,
        options: {
            ...currentProduct.options,
            note: note,
            toppings: currentProduct.options.toppings.map(t => ({ id: t.id, name: t.name, price: t.price }))
        }
    };

    if (editingIndex > -1) {
        cart[editingIndex] = finalItem;
    } else {
        cart.push(finalItem);
    }

    closeModal();
    updateUI();
}

function updateUI() {
    const count = document.getElementById('cartCount');
    const bar = document.getElementById('orderBar');
    const itemsSum = document.getElementById('itemsSummary');
    const totalSum = document.getElementById('totalSummary');

    if (count) count.innerText = cart.length;

    if (cart.length > 0) {
        bar.classList.add('show');
        const countAll = cart.reduce((s, i) => s + (i.qty || 1), 0);
        const total = cart.reduce((s, i) => s + i.finalPrice, 0);
        itemsSum.innerText = `${countAll} รายการ`;
        totalSum.innerText = `฿${total.toFixed(2)}`;
    } else {
        bar.classList.remove('show');
    }
}

window.closeModal = () => {
    document.getElementById('customModal').style.display = 'none';
}

// Profile & Settings
window.toggleSettings = () => {
    const panel = document.getElementById('settingsPanel');
    const overlay = document.getElementById('sidebarOverlay');
    panel.classList.toggle('open');
    overlay.classList.toggle('show');
};

// Swipe Gestures for Settings Panel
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

    const panel = document.getElementById('settingsPanel');
    const overlay = document.getElementById('sidebarOverlay');
    const panelOpen = panel.classList.contains('open');

    // Swipe Right from left edge (Open)
    if (!panelOpen && touchStartX < 50 && diffX > 80 && diffY < 100) {
        panel.classList.add('open');
        overlay.classList.add('show');
    }
    // Swipe Left (Close Sidebar)
    else if (panelOpen && diffX < -80 && diffY < 100) {
        panel.classList.remove('open');
        overlay.classList.remove('show');
    }

    // Swipe Down or Swipe Left to close all modals
    const isSwipeDown = (e.changedTouches[0].screenY - touchStartY) > 100;
    const isSwipeLeft = diffX < -100;

    if (isSwipeDown || isSwipeLeft) {
        document.querySelectorAll('.modal').forEach(modal => {
            if (modal.style.display === 'flex' || modal.style.display === 'block') {
                // Find close function based on ID
                if (modal.id === 'customModal') closeModal();
                if (modal.id === 'cartModal') closeCartModal();
                if (modal.id === 'paymentModal') closePaymentModal();
                if (modal.id === 'historyModal') closeHistoryModal();
                if (modal.id === 'orderDetailsModal') closeOrderDetails();
                if (modal.id === 'changePinModal') closeChangePin();
            }
        });
    }
}, { passive: true });

window.setReceiveMethod = undefined; // Deleted

// --- Change PIN Logic ---
window.openChangePin = () => {
    document.getElementById('changePinModal').style.display = 'flex';
};

window.closeChangePin = () => {
    document.getElementById('changePinModal').style.display = 'none';
};

window.submitChangePin = async () => {
    const oldPin = document.getElementById('oldPin').value;
    const newPin = document.getElementById('newPin').value;
    const confirmPin = document.getElementById('confirmPin').value;

    const savedPin = localStorage.getItem('uds_saved_pin');

    if (!oldPin || !newPin || !confirmPin) {
        alert('❌ กรุณากรอกข้อมูลให้ครบถ้วน');
        return;
    }

    if (oldPin !== savedPin) {
        alert('❌ รหัส PIN เดิมไม่ถูกต้อง');
        return;
    }

    if (newPin !== confirmPin) {
        alert('❌ รหัส PIN ใหม่ไม่ตรงกัน');
        return;
    }

    if (newPin.length !== 4) {
        alert('❌ รหัส PIN ต้องมี 4 หลัก');
        return;
    }

    try {
        let scriptUrl = localStorage.getItem('uds_google_script_url');
        if (!scriptUrl) {
            alert('❌ ยังไม่ได้ตั้งค่าการเชื่อมต่อ Google Sheets');
            return;
        }

        await fetch(scriptUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                action: 'update_pin',
                name: userData.name,
                pin: newPin
            })
        });

        localStorage.setItem('uds_saved_pin', newPin);
        alert('✅ เปลี่ยนรหัส PIN ใน Sheets สำเร็จแล้ว!');
        closeChangePin();
        // Clear fields
        document.getElementById('oldPin').value = '';
        document.getElementById('newPin').value = '';
        document.getElementById('confirmPin').value = '';
    } catch (err) {
        alert('❌ เกิดข้อผิดพลาดในการเชื่อมต่อ Google Sheets');
    }
};

let currentSlipBase64 = null;

window.editName = async () => {
    const newName = prompt('ระบุชื่อใหม่ของคุณ:', userData.name);
    if (newName && newName !== userData.name) {
        let scriptUrl = localStorage.getItem('uds_google_script_url');
        if (scriptUrl) {
            try {
                await fetch(scriptUrl, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({
                        action: 'update_user',
                        name: userData.name,
                        newName: newName
                    })
                });
            } catch (err) { console.error(err); }
        }

        userData.name = newName;
        localStorage.setItem('uds_user_name', newName);
        sessionStorage.setItem('uds_user_name', newName);
        updateProfileUI();
        alert('เปลี่ยนชื่อสำเร็จ!');
    }
};


window.updateProfileImg = async (input) => {
    if (input.files && input.files[0]) {
        const file = input.files[0];
        try {
            // Show local preview
            const reader = new FileReader();
            reader.onload = (e) => {
                document.getElementById('userAvatar').src = e.target.result;
                document.getElementById('panelAvatar').src = e.target.result;
            };
            reader.readAsDataURL(file);

            // Upload to Drive
            const uploadedUrl = await uploadFileToDrive(file, 'profiles', userData.avatar);
            if (uploadedUrl) {
                let scriptUrl = localStorage.getItem('uds_google_script_url');
                if (scriptUrl) {
                    try {
                        await fetch(scriptUrl, {
                            method: 'POST',
                            mode: 'no-cors',
                            headers: { 'Content-Type': 'text/plain' },
                            body: JSON.stringify({
                                action: 'update_user',
                                name: userData.name,
                                avatar: uploadedUrl
                            })
                        });
                    } catch (err) { console.error(err); }
                }

                userData.avatar = uploadedUrl;
                localStorage.setItem('uds_user_avatar', uploadedUrl);
                sessionStorage.setItem('uds_user_avatar', uploadedUrl);
                updateProfileUI();
                alert('อัปโหลดรูปโปรไฟล์เสร็จสิ้น!');
            }
        } catch (err) {
            alert("อัปโหลดรูปโปรไฟล์ไม่สำเร็จ: " + err);
        }
    }
};

function updateProfileUI() {
    const avatar = userData.avatar || `https://ui-avatars.com/api/?name=${userData.name}&background=FFD700&color=000`;
    document.getElementById('userAvatar').src = avatar;
    document.getElementById('panelAvatar').src = avatar;
    document.getElementById('userNameDisp').innerText = userData.name;
}

// Order History & Status Tracking
function listenToMyOrders() {
    const ordersRef = db.ref('orders').orderByChild('customerId').equalTo(userData.id);
    const container = document.getElementById('recentOrderHeader');

    ordersRef.on('value', (snapshot) => {
        const data = snapshot.val();
        if (!data || !container) {
            if (container) container.innerHTML = '';
            return;
        }

        const myOrders = Object.keys(data).map(key => ({
            id: key,
            ...data[key]
        })).sort((a, b) => b.timestamp - a.timestamp);

        if (myOrders.length === 0) {
            container.innerHTML = '';
            return;
        }

        // Show only the MOST RECENT order
        const latestOrder = myOrders[0];
        const firstName = latestOrder.items[0].name;

        // Status formatting
        let sText = 'รอดำเนินการ';
        let statusIcon = 'fa-clock';
        let statusColor = 'var(--primary)';

        if (latestOrder.status === 'cooking') {
            sText = 'กำลังทำ'; statusIcon = 'fa-fire-burner'; statusColor = '#00B0FF';
        }
        if (latestOrder.status === 'done') {
            sText = 'เสร็จแล้ว'; statusIcon = 'fa-check-double'; statusColor = '#00E676';
        }
        if (latestOrder.status === 'rejected') {
            sText = 'ถูกยกเลิก'; statusIcon = 'fa-ban'; statusColor = 'var(--error)';
        }

        // Notification logic
        myOrders.forEach(o => {
            const lastStatus = lastOrderStatuses[o.id];
            if (lastStatus && lastStatus !== o.status && o.status === 'done') {
                // Order just finished!
                playNotification();
                alert(`✅ ออเดอร์ของคุณ #${o.id.slice(-5).toUpperCase()} เสร็จเรียบร้อยแล้ว!`);
            }
            lastOrderStatuses[o.id] = o.status;
        });

        // Render compact status pill next to cart (REMOVED as per user request)
        container.innerHTML = '';


        // Populate History Modal
        const historyList = document.getElementById('historyItemsList');
        if (historyList) {
            historyList.innerHTML = myOrders.map(o => {
                let hSText = 'รอดำเนินการ';
                let hSClass = 'status-waiting';
                if (o.status === 'cooking') { hSText = 'กำลังทำ'; hSClass = 'status-cooking'; }
                if (o.status === 'done') { hSText = 'เสร็จแล้ว'; hSClass = 'status-done'; }
                if (o.status === 'rejected') { hSText = 'ยกเลิก'; hSClass = 'status-rejected'; }

                const time = new Date(o.timestamp).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
                const oFirstName = o.items[0].name;

                return `
                    <div onclick="viewOrderDetails('${o.id}')" 
                         style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 15px; padding: 15px; margin-bottom: 10px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <div style="font-weight: 700; font-size: 1rem;">${oFirstName}${o.items.length > 1 ? '...' : ''}</div>
                            <div style="font-size: 0.8rem; color: var(--text-muted);">${time} | ฿${o.total.toFixed(2)}</div>
                        </div>
                        <div class="status-badge ${hSClass}" style="font-size: 0.7rem;">${hSText}</div>
                    </div>
                `;
            }).join('');
        }
    });
}

window.showHistory = () => {
    document.getElementById('historyModal').style.display = 'flex';
};

window.closeHistoryModal = () => {
    document.getElementById('historyModal').style.display = 'none';
};

window.viewOrderDetails = (orderId) => {
    db.ref(`orders/${orderId}`).once('value', (snapshot) => {
        const order = snapshot.val();
        if (!order) return;

        const modal = document.getElementById('orderDetailsModal');
        const body = document.getElementById('orderDetailsBody');

        // Format timestamp
        const date = new Date(order.timestamp);
        const timeStr = date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

        let itemsHtml = order.items.map(item => `
            <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 12px; margin-bottom: 10px;">
                <div style="display: flex; justify-content: space-between; font-weight: 700; margin-bottom: 5px;">
                    <span>${item.name}</span>
                    <span style="color: var(--primary);">฿${item.finalPrice.toFixed(2)}</span>
                </div>
                <div style="font-size: 0.85rem; color: var(--text-muted);">
                    ${item.options.type} | หวาน ${item.options.sweet}
                    ${item.options.toppings && item.options.toppings.length > 0 ? `<br>+ ${item.options.toppings.map(t => typeof t === 'string' ? t : t.name).join(', ')}` : ''}
                    ${item.options.note ? `<br><span style="color: var(--primary);">โน้ต: ${item.options.note}</span>` : ''}
                </div>
            </div>
        `).join('');

        // Status formatting for modal
        let sText = 'รอดำเนินการ';
        let statusIcon = 'fa-clock';
        let statusColor = 'var(--primary)';
        if (order.status === 'cooking') { sText = 'กำลังทำ'; statusIcon = 'fa-fire-burner'; statusColor = '#00B0FF'; }
        if (order.status === 'done') { sText = 'เสร็จแล้ว'; statusIcon = 'fa-check-double'; statusColor = '#00E676'; }
        if (order.status === 'rejected') { sText = 'ถูกยกเลิก'; statusIcon = 'fa-ban'; statusColor = 'var(--error)'; }

        body.innerHTML = `
            <div style="margin-bottom: 20px; padding-bottom: 15px; border-bottom: 1px solid var(--accent);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                    <div class="status-badge" style="background: ${statusColor}; color: var(--secondary); font-size: 0.8rem; padding: 6px 12px; border-radius: 50px; font-weight: 800;">
                        <i class="fa-solid ${statusIcon}"></i> ${sText}
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 0.7rem; color: var(--text-muted);">เวลาที่สั่ง</div>
                        <div style="font-weight: 600; font-size: 0.9rem;">${timeStr}</div>
                    </div>
                </div>
                <div>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">เลขที่ออเดอร์</div>
                    <div style="font-weight: 800; font-size: 1.2rem; color: var(--primary);">#${orderId.slice(-4).toUpperCase()}</div>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <div style="font-size: 0.9rem; font-weight: 700; margin-bottom: 12px; color: var(--text-muted);">รายการอาหาร</div>
                ${itemsHtml}
            </div>

            <div style="background: var(--accent); padding: 15px; border-radius: 12px; margin-top: 20px;">
                <div style="display: flex; justify-content: space-between; font-weight: 800; font-size: 1.1rem;">
                    <span>ยอดรวมทั้งหมด</span>
                    <span style="color: var(--primary);">฿${order.total.toFixed(2)}</span>
                </div>
            </div>

            ${order.status === 'rejected' ? `
                <div style="background: rgba(255, 82, 82, 0.1); border: 1px solid var(--error); padding: 15px; border-radius: 12px; margin-top: 15px;">
                    <div style="color: var(--error); font-weight: 700; font-size: 0.9rem; margin-bottom: 5px;">เหตุผลที่ยกเลิก:</div>
                    <div style="font-size: 0.85rem;">${order.rejectNote || 'กรุณาติดต่อเจ้าหน้าที่'}</div>
                </div>
            ` : ''}
        `;

        modal.style.display = 'flex';
    });
};

window.closeOrderDetails = () => {
    document.getElementById('orderDetailsModal').style.display = 'none';
};

function showNotification(msg) {
    // Hidden as per user request to remove yellow tab
}

window.logout = () => {
    if (confirm('คุณต้องการออกจากระบบใช่หรือไม่?')) {
        sessionStorage.clear();
        window.location.href = 'index.html';
    }
};

window.showCart = () => {
    if (cart.length === 0) return;

    const cartModal = document.getElementById('cartModal');
    const itemsList = document.getElementById('cartItemsList');
    const totalText = document.getElementById('cartTotalText');

    let total = 0;
    itemsList.innerHTML = cart.map((item, index) => {
        total += item.finalPrice;
        return `
            <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 12px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; cursor: pointer;" onclick="openDetails(null, null, ${index})">
                <div style="flex: 1;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="background: var(--primary); color: var(--secondary); width: 22px; height: 22px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; font-weight: 800;">${item.qty}x</span>
                        <div style="font-weight: 700; font-size: 1.05rem;">${item.name}</div>
                    </div>
                    <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 4px;">
                        ${item.options.type} | หวาน ${item.options.sweet}
                        ${item.options.toppings.length > 0 ? `<br>+ ${item.options.toppings.map(t => typeof t === 'string' ? t : t.name).join(', ')}` : ''}
                    </div>
                    <div style="color: var(--primary); font-weight: 800; margin-top: 5px;">฿${item.finalPrice.toFixed(2)}</div>
                </div>
                <button onclick="event.stopPropagation(); removeFromCart(${index})" style="background: rgba(255,82,82,0.1); color: #ff5252; border: none; width: 35px; height: 35px; border-radius: 10px; cursor: pointer; margin-left: 10px;">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
    }).join('');

    totalText.innerText = `฿${total.toFixed(2)}`;
    cartModal.style.display = 'flex';
};

window.removeFromCart = (index) => {
    cart.splice(index, 1);
    if (cart.length === 0) {
        closeCartModal();
    } else {
        showCart(); // Refresh list
    }
    updateUI();
};

window.closeCartModal = () => {
    document.getElementById('cartModal').style.display = 'none';
};

window.showPayment = () => {
    const total = cart.reduce((s, i) => s + i.finalPrice, 0);
    closeCartModal();

    document.getElementById('payAmount').innerText = `฿${total.toFixed(2)}`;

    // Load saved phone number
    const savedPhone = localStorage.getItem('uds_customer_phone');
    if (savedPhone) {
        document.getElementById('phoneInput').value = savedPhone;
    }

    document.getElementById('paymentModal').style.display = 'flex';
};

let currentSlipFile = null;

window.closePaymentModal = () => {
    document.getElementById('paymentModal').style.display = 'none';
    document.getElementById('slipInput').value = '';
    document.getElementById('slipPreviewContainer').style.display = 'none';
    document.getElementById('confirmPayBtn').disabled = false;
    currentSlipFile = null;
};

window.handleSlipSelected = (input) => {
    if (input.files && input.files[0]) {
        currentSlipFile = input.files[0];
        const reader = new FileReader();
        reader.onload = (e) => {
            document.getElementById('slipPreview').src = e.target.result;
            document.getElementById('slipPreviewContainer').style.display = 'block';
            document.getElementById('confirmPayBtn').disabled = false;
        };
        reader.readAsDataURL(currentSlipFile);
    }
};

window.confirmOrderWithSlip = async () => {
    const phone = document.getElementById('phoneInput').value.trim();
    if (!phone || phone.length < 9) {
        alert('❌ กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง');
        return;
    }

    if (!currentSlipFile) {
        alert('❌ กรุณาอัปโหลดสลิปหลักฐานการโอนเงิน');
        return;
    }

    const confirmBtn = document.getElementById('confirmPayBtn');
    const originalText = confirmBtn.innerText;
    confirmBtn.disabled = true;
    confirmBtn.innerText = '🔄 กำลังอัปโหลดสลิป...';
    window.showLoader();

    let slipUrl = "";
    try {
        slipUrl = await uploadFileToDrive(currentSlipFile, 'slips');
    } catch (err) {
        alert("❌ อัปโหลดรูปสลิปไม่สำเร็จ: " + err);
        window.hideLoader();
        confirmBtn.disabled = false;
        confirmBtn.innerText = originalText;
        return;
    }

    // Save phone number for next time
    localStorage.setItem('uds_customer_phone', phone);

    const total = cart.reduce((s, i) => s + i.finalPrice, 0);
    const orderData = {
        customerId: userData.id,
        customerName: userData.name,
        customerAvatar: userData.avatar,
        customerPhone: phone,
        items: cart,
        total: total,
        status: 'waiting',
        paymentSlip: slipUrl,
        notified: false,
        timestamp: firebase.database.ServerValue.TIMESTAMP
    };

    confirmBtn.innerText = '🔄 กำลังบันทึกออเดอร์...';

    try {
        await db.ref('orders').push(orderData);

        // Deduct stock for products and toppings
        for (const item of cart) {
            // Dedut Product Stock
            if (item.productId) {
                const productRef = db.ref(`products/${item.productId}`);
                const prodSnap = await productRef.once('value');
                const prodData = prodSnap.val();
                if (prodData && prodData.stock !== undefined) {
                    const newProdStock = Math.max(0, prodData.stock - (item.qty || 1));
                    await productRef.update({
                        stock: newProdStock,
                        available: newProdStock > 0
                    });
                }
            }

            // Deduct Topping Stock
            if (item.options.toppings && item.options.toppings.length > 0) {
                for (const topping of item.options.toppings) {
                    const toppingId = topping.id;
                    if (toppingId) {
                        const toppingRef = db.ref(`toppings/${toppingId}`);
                        const toppingSnapshot = await toppingRef.once('value');
                        const toppingData = toppingSnapshot.val();
                        if (toppingData && toppingData.stock !== undefined) {
                            const newStock = Math.max(0, toppingData.stock - (item.qty || 1));
                            await toppingRef.update({
                                stock: newStock,
                                available: newStock > 0
                            });
                        }
                    }
                }
            }
        }

        alert('สั่งซื้อและส่งสลิปสำเร็จ! กรุณารอรับเครื่องดื่ม');
        window.hideLoader();
        cart = [];
        updateUI();
        closePaymentModal();
    } catch (error) {
        console.error('Order error:', error);
        alert('เกิดข้อผิดพลาดในการส่งข้อมูล');
        window.hideLoader();
        confirmBtn.disabled = false;
        confirmBtn.innerText = 'ยืนยันการสั่งซื้อ';
    }
};

window.setLayout = (layout) => {
    const grid = document.getElementById('menuGrid');
    const gridBtn = document.getElementById('gridBtn');
    const listBtn = document.getElementById('listBtn');

    if (layout === 'list') {
        grid.classList.add('list-view');
        listBtn.style.background = 'var(--primary)';
        listBtn.style.color = 'var(--secondary)';
        gridBtn.style.background = 'transparent';
        gridBtn.style.color = 'white';
    } else {
        grid.classList.remove('list-view');
        gridBtn.style.background = 'var(--primary)';
        gridBtn.style.color = 'var(--secondary)';
        listBtn.style.background = 'transparent';
        listBtn.style.color = 'white';
    }
    localStorage.setItem('uds_layout', layout);
};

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
            icon.classList.remove('fa-moon');
            icon.classList.add('fa-sun');
        } else {
            icon.classList.remove('fa-sun');
            icon.classList.add('fa-moon');
        }
    }
}

function applySavedSettings() {
    const layout = localStorage.getItem('uds_layout') || 'grid';
    const theme = localStorage.getItem('uds_theme') || 'dark';

    setLayout(layout);

    if (theme === 'light') {
        document.body.classList.add('light-theme');
    } else {
        document.body.classList.remove('light-theme');
    }
    updateThemeIcon();
}

function playNotification() {
    notificationAudio.play().catch(e => console.log('Audio play failed:', e));
}

// Initial Settings Apply
applySavedSettings();
