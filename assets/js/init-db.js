import firebaseConfig from './firebase-config.js';

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();

/**
 * Initialize the database with a complete structure
 */
async function initializeDatabase() {
    console.log("Initializing Database Structure...");

    const initialData = {
        // 1. Products (Menu)
        products: {
            "Iced_Special_Latte": {
                name: "Iced Special Latte",
                price: 65,
                category: "กาแฟ",
                img: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400",
                description: "กาแฟลาเต้สูตรพิเศษ กลมกล่อม หอมมัน"
            },
            "Thai_Milk_Tea": {
                name: "Thai Milk Tea",
                price: 55,
                category: "ชา",
                img: "https://images.unsplash.com/photo-1558160074-4d7d8bdf4256?w=400",
                description: "ชาไทยดั้งเดิม หอมกรุ่น สดชื่น"
            },
            "Premium_Matcha": {
                name: "Premium Matcha",
                price: 75,
                category: "มัทฉะ",
                img: "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?w=400",
                description: "มัทฉะเข้มข้นจากญี่ปุ่น"
            },
            "Dark_Cocoa": {
                name: "Dark Cocoa",
                price: 60,
                category: "โกโก้",
                img: "https://images.unsplash.com/photo-1544787210-2025687cc283?w=400",
                description: "โกโก้ดาร์กเข้มข้น ถึงรสช็อกโกแลต"
            }
        },

        // 2. Toppings (with stock management)
        toppings: {
            "ไข่มุก": { name: "ไข่มุก", price: 10, stock: 100, available: true },
            "วิปครีม": { name: "วิปครีม", price: 15, stock: 50, available: true },
            "บุกบราวน์ซูการ์": { name: "บุกบราวน์ซูการ์", price: 10, stock: 80, available: true }
        },

        // 3. Categories
        categories: ["กาแฟ", "ชา", "มัทฉะ", "โกโก้", "โซดา", "เบเกอรี่"],

        // 4. Initial Order (Sample)
        orders: {
            "sample_order": {
                items: [
                    { name: "Iced Special Latte", price: 65, options: { sweet: "50%", type: "เย็น", toppings: [] } }
                ],
                total: 65,
                status: "done",
                timestamp: firebase.database.ServerValue.TIMESTAMP
            }
        },

        // 5. Users System
        users: {
            "u1234": {
                uid: "u1234",
                pin: "1234",
                name: "Admin Manager",
                role: "admin",
                avatar: "https://ui-avatars.com/api/?name=Admin&background=FFD700&color=000"
            },
            "u0000": {
                uid: "u0000",
                pin: "0000",
                name: "Demo Customer",
                role: "customer",
                avatar: "https://ui-avatars.com/api/?name=Guest&background=FFD700&color=000"
            },
            "u1111": {
                uid: "u1111",
                pin: "1111",
                name: "Student A",
                role: "customer",
                avatar: "https://ui-avatars.com/api/?name=Student+A&background=FFD700&color=000"
            },
            "u2222": {
                uid: "u2222",
                pin: "2222",
                name: "Student B",
                role: "customer",
                avatar: "https://ui-avatars.com/api/?name=Student+B&background=FFD700&color=000"
            }
        }
    };


    try {
        // Set the entire structure to the root of the database
        await db.ref('/').set(initialData);
        console.log("Database initialized successfully!");
        return true;
    } catch (error) {
        console.error("Failed to initialize database:", error);
        return false;
    }
}

// Export for use in Admin panel or as a standalone setup tool
export { initializeDatabase };
