// ===== INVENTORY BACKEND - FINAL (FIXED) =====

require("dotenv").config();
const bwipjs = require("bwip-js");
const express = require("express");
const QRCode = require("qrcode");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { promisePool, testConnection } = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret_change_me";

// ===== HELPER: LOG ACTIVITY =====
async function logActivity(user, action, itemCode, itemName, details) {
    try {
        await promisePool.query(
            `INSERT INTO activity_logs (user_id, username, action, item_code, item_name, details) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            [user.id, user.username, action, itemCode || "", itemName || "", details || ""]
        );
    } catch (error) {
        console.error("Log error:", error.message);
    }
}

// ===== MIDDLEWARE =====
const corsOptions = {
    origin: process.env.CORS_ORIGIN 
        ? [process.env.CORS_ORIGIN, "http://localhost:5500", "http://127.0.0.1:5500"]
        : "*",
    credentials: true
};
app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

function authenticateToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({ success: false, message: "⚠️ No token provided." });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ success: false, message: "❌ Invalid or expired token." });
        }
        req.user = user;
        next();
    });
}

function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "⚠️ Not authenticated." });
        }
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ success: false, message: `❌ Access denied.` });
        }
        next();
    };
}

// ===== ROOT =====
app.get("/", (req, res) => {
    res.json({ message: "📦 Inventory API with MySQL is running!", version: "2.3.0" });
});

// ===== ITEMS =====
app.get("/api/items", authenticateToken, async (req, res) => {
    try {
        const [rows] = await promisePool.query(
            `SELECT i.id, i.code, i.name, i.category, i.quantity, 
                    i.location, i.condition_status AS \`condition\`,
                    i.unit, i.reorder_level, i.warehouse_id,
                    i.item_type, i.department, i.brand, i.unit_price,
                    w.name AS warehouse_name
             FROM items i
             LEFT JOIN warehouses w ON i.warehouse_id = w.id
             ORDER BY i.id ASC`
        );
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get("/api/items/:id", authenticateToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const [rows] = await promisePool.query(
            `SELECT i.id, i.code, i.name, i.category, i.quantity,
                    i.location, i.condition_status AS \`condition\`,
                    i.unit, i.reorder_level, i.warehouse_id,
                    i.item_type, i.department, i.brand, i.unit_price,
                    w.name AS warehouse_name
             FROM items i
             LEFT JOIN warehouses w ON i.warehouse_id = w.id
             WHERE i.id = ?`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Item not found" });
        }

        res.json({ success: true, data: rows[0] });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/items", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const { code, name, category, quantity, location, condition, unit, reorder_level, warehouse_id, item_type, department, brand, unit_price } = req.body;
        if (!code || !name || !category || quantity === undefined || !condition) {
            return res.status(400).json({ success: false, message: "⚠️ Missing required fields" });
        }
        const [existing] = await promisePool.query("SELECT id FROM items WHERE code = ?", [code.trim()]);
        if (existing.length > 0) {
            return res.status(409).json({ success: false, message: `❌ Unique Code "${code}" already exists!` });
        }
        await promisePool.query(
            `INSERT INTO items (code, name, category, quantity, location, condition_status, unit, reorder_level, warehouse_id, item_type, department, brand, unit_price) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [code.trim(), name.trim(), category, parseInt(quantity), location || "", condition, unit || "pcs", reorder_level || 5, warehouse_id || null, item_type || "Tools", department || "Construction", brand || "", parseFloat(unit_price) || 0.00]
        );

        // 🔥 ACTIVITY LOG
        await logActivity(req.user, "ADD_ITEM", code, name, `Added new item (Qty: ${quantity})`);

        res.status(201).json({ success: true, message: `✅ "${name}" added successfully!` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put("/api/items/:id", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { code, name, category, quantity, location, condition, unit, reorder_level, warehouse_id, item_type, department, brand, unit_price } = req.body;
        
        await promisePool.query(
            `UPDATE items SET code = ?, name = ?, category = ?, quantity = ?, location = ?, condition_status = ?, unit = ?, reorder_level = ?, warehouse_id = ?, item_type = ?, department = ?, brand = ?, unit_price = ? WHERE id = ?`,
            [code.trim(), name.trim(), category, parseInt(quantity), location || "", condition, unit || "pcs", reorder_level || 5, warehouse_id || null, item_type || "Tools", department || "Construction", brand || "", parseFloat(unit_price) || 0.00, id]
        );

        // 🔥 ACTIVITY LOG
        await logActivity(req.user, "EDIT_ITEM", code, name, `Updated item details`);

        res.json({ success: true, message: `✅ "${name}" updated successfully!` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.delete("/api/items/:id", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        
        // Kunin muna ang code/name bago burahin
        const [itemData] = await promisePool.query("SELECT code, name FROM items WHERE id = ?", [id]);
        
        await promisePool.query("DELETE FROM items WHERE id = ?", [id]);

        // 🔥 ACTIVITY LOG
        if (itemData.length > 0) {
            await logActivity(req.user, "DELETE_ITEM", itemData[0].code, itemData[0].name, `Deleted item`);
        }

        res.json({ success: true, message: `🗑️ Item deleted successfully!` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== WAREHOUSES =====
app.get("/api/warehouses", authenticateToken, async (req, res) => {
    try {
        const [rows] = await promisePool.query("SELECT * FROM warehouses ORDER BY name ASC");
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/warehouses", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const { name, location, description, allocated_budget } = req.body;
        await promisePool.query(
            "INSERT INTO warehouses (name, location, description, allocated_budget) VALUES (?, ?, ?, ?)",
            [name.trim(), location || "", description || "", parseFloat(allocated_budget) || 0.00]
        );
        res.status(201).json({ success: true, message: `✅ Warehouse "${name}" added!` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== QR CODE =====
app.get("/api/items/:id/qrcode", authenticateToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const [rows] = await promisePool.query("SELECT id, code, name FROM items WHERE id = ?", [id]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: "Item not found" });

        const qrImage = await QRCode.toDataURL(JSON.stringify({ id: rows[0].id, code: rows[0].code, name: rows[0].name }), { width: 300 });
        res.json({ success: true, data: { item: rows[0], qrCode: qrImage } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== BARCODE GENERATION =====
app.get("/api/items/:id/barcode", authenticateToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const [rows] = await promisePool.query("SELECT id, code, name FROM items WHERE id = ?", [id]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: `Item with ID ${id} not found` });
        }

        const item = rows[0];

        const png = await bwipjs.toBuffer({
            bcid: 'code128',
            text: item.code,
            scale: 3,
            height: 10,
            includetext: true,
            textxalign: 'center',
        });

        const barcodeImage = `data:image/png;base64,${png.toString('base64')}`;

        res.json({
            success: true,
            data: {
                item: item,
                barcode: barcodeImage
            }
        });
    } catch (error) {
        console.error("Barcode generation error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== VERIFICATIONS =====
app.get("/api/verifications", authenticateToken, async (req, res) => {
    try {
        const [rows] = await promisePool.query(
            `SELECT v.*, i.code, i.name, i.brand, i.location, i.unit 
             FROM verifications v
             JOIN items i ON v.item_id = i.id
             ORDER BY v.created_at DESC`
        );
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/verifications", authenticateToken, authorizeRoles("Admin", "Personnel"), async (req, res) => {
    try {
        const { item_id, expected_qty, actual_qty, remarks, verified_by, photo_data, photo_data_2, photo_data_3, photo_data_4, photo_data_5 } = req.body;
        const status = (parseInt(expected_qty) === parseInt(actual_qty)) ? "Matched" : "Discrepancy";

        await promisePool.query(
            `INSERT INTO verifications (item_id, expected_qty, actual_qty, status, remarks, verified_by, photo_data, photo_data_2, photo_data_3, photo_data_4, photo_data_5) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [item_id, parseInt(expected_qty), parseInt(actual_qty), status, remarks || "", verified_by || "Personnel", 
             photo_data || null, photo_data_2 || null, photo_data_3 || null, photo_data_4 || null, photo_data_5 || null]
        );
        res.status(201).json({ success: true, message: `✅ Record saved!`, data: { status } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== RESOLVE DISCREPANCY =====
app.put("/api/verifications/:id/resolve", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { remarks } = req.body;

        await promisePool.query(
            "UPDATE verifications SET status = 'Resolved', remarks = CONCAT(IFNULL(remarks, ''), ' | RESOLVED: ', ?) WHERE id = ?",
            [remarks, id]
        );

        res.json({ success: true, message: "Discrepancy resolved successfully." });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== REQUESTS (ISSUE/RELEASE) =====
app.get("/api/requests", authenticateToken, async (req, res) => {
    try {
        const [rows] = await promisePool.query(
            `SELECT r.*, i.code, i.name AS item_name, i.quantity AS current_stock, i.unit FROM requests r JOIN items i ON r.item_id = i.id ORDER BY r.created_at DESC`
        );
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/requests", authenticateToken, authorizeRoles("Admin", "Personnel"), async (req, res) => {
    try {
        const { item_id, quantity, purpose, project_site, requested_by, notes } = req.body;

        if (!item_id || !quantity || quantity <= 0) {
            return res.status(400).json({ success: false, message: "⚠️ Invalid item or quantity." });
        }

        await promisePool.query(
            `INSERT INTO requests (item_id, quantity, purpose, project_site, requested_by, notes) VALUES (?, ?, ?, ?, ?, ?)`,
            [item_id, parseInt(quantity), purpose || "", project_site || "", requested_by, notes || ""]
        );
        res.status(201).json({ success: true, message: `✅ Request submitted!` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put("/api/requests/:id/approve", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const [rows] = await promisePool.query("SELECT status FROM requests WHERE id = ?", [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: "Request not found" });
        if (rows[0].status !== "Pending") {
            return res.status(400).json({ success: false, message: `❌ Cannot approve. Status is "${rows[0].status}".` });
        }

        await promisePool.query("UPDATE requests SET status = 'Approved', approved_by = ? WHERE id = ?", [req.user.username, req.params.id]);
        res.json({ success: true, message: "✅ Request approved!" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put("/api/requests/:id/reject", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const { reason } = req.body; // <-- Kunin ang reason mula sa frontend
        const [rows] = await promisePool.query("SELECT status FROM requests WHERE id = ?", [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: "Request not found" });
        if (rows[0].status !== "Pending") {
            return res.status(400).json({ success: false, message: `❌ Cannot reject. Status is "${rows[0].status}".` });
        }

        // I-save ang reason sa notes
        await promisePool.query(
            "UPDATE requests SET status = 'Rejected', approved_by = ?, notes = CONCAT(IFNULL(notes, ''), ' | REJECTED: ', ?) WHERE id = ?", 
            [req.user.username, reason || "No reason provided", req.params.id]
        );
        
        res.json({ success: true, message: "Request rejected." });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put("/api/requests/:id/release", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const { released_to } = req.body;
        const [rows] = await promisePool.query("SELECT * FROM requests WHERE id = ?", [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: "Request not found" });

        const reqData = rows[0];

        if (reqData.status !== "Approved") {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Cannot release. Request status is "${reqData.status}".` 
            });
        }

        const [items] = await promisePool.query("SELECT quantity, reorder_level FROM items WHERE id = ?", [reqData.item_id]);
        if (items.length === 0) return res.status(404).json({ success: false, message: "Item not found" });

        if (items[0].quantity < reqData.quantity) {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Insufficient stock. Available: ${items[0].quantity}, Requested: ${reqData.quantity}` 
            });
        }

        const newQty = items[0].quantity - reqData.quantity;
        const newCondition = newQty === 0 
            ? "Out of Stock" 
            : (newQty <= items[0].reorder_level ? "Low Stock" : "Available");

        await promisePool.query("UPDATE items SET quantity = ?, condition_status = ? WHERE id = ?", [newQty, newCondition, reqData.item_id]);
        await promisePool.query(
            "UPDATE requests SET status = 'Released', released_by = ?, released_to = ? WHERE id = ?",
            [req.user.username, released_to || "N/A", req.params.id]
        );
        res.json({ success: true, message: `✅ Released! New stock: ${newQty}`, data: { newQty } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== AUTH & USERS =====
app.post("/api/auth/register", async (req, res) => {
    try {
        const { username, email, password, full_name } = req.body;
        let { role } = req.body;

        if (!username || !email || !password || !full_name) {
            return res.status(400).json({ success: false, message: "⚠️ Missing required fields." });
        }

        const [existing] = await promisePool.query("SELECT COUNT(*) AS count FROM users");
        const isFirstUser = existing[0].count === 0;

        if (isFirstUser) {
            role = "Admin";
        } else {
            const authHeader = req.headers["authorization"];
            const token = authHeader && authHeader.split(" ")[1];

            if (!token) {
                return res.status(401).json({ success: false, message: "⚠️ Admin token required to register users." });
            }

            try {
                const decoded = jwt.verify(token, JWT_SECRET);
                if (decoded.role !== "Admin") {
                    return res.status(403).json({ success: false, message: "❌ Only Admins can register new users." });
                }
            } catch (err) {
                return res.status(403).json({ success: false, message: "❌ Invalid or expired token." });
            }
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await promisePool.query(
            "INSERT INTO users (username, email, password, full_name, role) VALUES (?, ?, ?, ?, ?)",
            [username, email, hashedPassword, full_name, role || "Personnel"]
        );

        res.status(201).json({ 
            success: true, 
            message: isFirstUser 
                ? "✅ First Admin account created!" 
                : "✅ User registered!" 
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/auth/login", async (req, res) => {
    try {
        const { username, password } = req.body;
        const [users] = await promisePool.query("SELECT * FROM users WHERE username = ? OR email = ?", [username, username]);
        if (users.length === 0) return res.status(401).json({ success: false, message: "❌ Invalid credentials" });

        const isMatch = await bcrypt.compare(password, users[0].password);
        if (!isMatch) return res.status(401).json({ success: false, message: "❌ Invalid credentials" });

        const token = jwt.sign({ id: users[0].id, username: users[0].username, role: users[0].role }, JWT_SECRET, { expiresIn: "8h" });
        res.json({ success: true, data: { token, user: users[0] } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get("/api/users", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const [users] = await promisePool.query("SELECT id, username, email, full_name, role, created_at FROM users ORDER BY id");
        res.json({ success: true, count: users.length, data: users });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put("/api/auth/change-password", authenticateToken, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const userId = req.user.id; 

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: "⚠️ Please fill in all fields." });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ success: false, message: "⚠️ New password must be at least 6 characters." });
        }

        const [users] = await promisePool.query("SELECT password FROM users WHERE id = ?", [userId]);
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: "❌ User not found." });
        }

        const isMatch = await bcrypt.compare(currentPassword, users[0].password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: "❌ Current password is incorrect." });
        }

        const hashedNewPassword = await bcrypt.hash(newPassword, 10);
        await promisePool.query("UPDATE users SET password = ? WHERE id = ?", [hashedNewPassword, userId]);

        res.json({ success: true, message: "✅ Password changed successfully!" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put("/api/users/:id", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { role } = req.body;

        if (!["Admin", "Personnel", "Management"].includes(role)) {
            return res.status(400).json({ success: false, message: "❌ Invalid role." });
        }

        if (id === req.user.id && role !== "Admin") {
            return res.status(400).json({ success: false, message: "❌ Cannot change your own role." });
        }

        await promisePool.query("UPDATE users SET role = ? WHERE id = ?", [role, id]);
        res.json({ success: true, message: `✅ User role updated to "${role}".` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.delete("/api/users/:id", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        if (parseInt(req.params.id) === req.user.id) {
            return res.status(400).json({ success: false, message: "❌ Cannot delete yourself." });
        }
        await promisePool.query("DELETE FROM users WHERE id = ?", [req.params.id]);
        res.json({ success: true, message: "User deleted." });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== STOCK MOVEMENTS =====
app.get("/api/movements", authenticateToken, async (req, res) => {
    try {
        const [rows] = await promisePool.query(
            `SELECT m.*, i.code, i.name AS item_name, 
                    wf.name AS from_warehouse, wt.name AS to_warehouse
             FROM stock_movements m 
             JOIN items i ON m.item_id = i.id 
             LEFT JOIN warehouses wf ON m.from_warehouse_id = wf.id
             LEFT JOIN warehouses wt ON m.to_warehouse_id = wt.id
             ORDER BY m.created_at DESC`
        );
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/movements", authenticateToken, authorizeRoles("Admin", "Personnel"), async (req, res) => {
    try {
        const { item_id, movement_type, quantity, reference, remarks, expected_date, actual_date, from_warehouse_id, to_warehouse_id } = req.body;
        const recorded_by = req.user.username;
        
        if (!item_id || !movement_type || !quantity) {
            return res.status(400).json({ success: false, message: "Missing fields" });
        }

        // 1. I-save ang movement (kasama ang from/to kung transfer)
        await promisePool.query(
            `INSERT INTO stock_movements (item_id, movement_type, quantity, reference, remarks, recorded_by, expected_date, actual_date, from_warehouse_id, to_warehouse_id) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [item_id, movement_type, parseInt(quantity), reference, remarks, recorded_by, expected_date || null, actual_date || null, from_warehouse_id || null, to_warehouse_id || null]
        );

        // 2. Logic para sa stock update
        if (movement_type === "OUT") {
            await promisePool.query(`UPDATE items SET quantity = quantity - ? WHERE id = ?`, [quantity, item_id]);
        } 
        else if (movement_type === "IN" && actual_date) {
            await promisePool.query(`UPDATE items SET quantity = quantity + ? WHERE id = ?`, [quantity, item_id]);
        }
        else if (movement_type === "TRANSFER") {
            // Check stock
            const [item] = await promisePool.query(`SELECT quantity FROM items WHERE id = ?`, [item_id]);
            if (item[0].quantity < quantity) {
                return res.status(400).json({ success: false, message: "❌ Insufficient stock for transfer." });
            }

            // Bawasan ang stock sa source warehouse
            await promisePool.query(`UPDATE items SET quantity = quantity - ? WHERE id = ?`, [quantity, item_id]);

            // Kunin ang pangalan ng destination warehouse para makuha ang prefix
            const [wh] = await promisePool.query(`SELECT name FROM warehouses WHERE id = ?`, [to_warehouse_id]);
            let prefix = wh[0].name.substring(0, 3).toUpperCase(); // Kunin ang unang 3 letters (e.g. CDO, NDU)

            // Auto-generate ng bagong code (e.g. CDO-TF001)
            let counter = 1;
            let newCode;
            let isUnique = false;
            
            while (!isUnique) {
                const paddedCounter = String(counter).padStart(3, '0');
                newCode = `${prefix}-TF${paddedCounter}`;
                
                // Check kung existing na
                const [existing] = await promisePool.query(`SELECT id FROM items WHERE code = ? AND id != ?`, [newCode, item_id]);
                if (existing.length === 0) {
                    isUnique = true;
                } else {
                    counter++;
                }
            }

            // I-update ang warehouse_id at bagong CODE
            await promisePool.query(`UPDATE items SET warehouse_id = ?, code = ? WHERE id = ?`, [to_warehouse_id, newCode, item_id]);
        }

        res.status(201).json({ success: true, message: "Stock movement recorded!" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== MULTIPLE ITEM REQUEST =====
app.post("/api/requests/bulk", authenticateToken, authorizeRoles("Admin", "Personnel"), async (req, res) => {
    const connection = await promisePool.getConnection();
    try {
        const { items, purpose, project_site, requested_by, notes } = req.body;

        if (!items || items.length === 0) {
            return res.status(400).json({ success: false, message: "No items provided" });
        }

        await connection.beginTransaction();
        
        // Gumawa ng unique batch ID para sa lahat ng items sa request na 'to
        const batchId = `BATCH-${Date.now()}`;

        // I-loop lahat ng items at gawing isang record each sa requests table
        for (const item of items) {
            await connection.query(
                `INSERT INTO requests (item_id, quantity, purpose, project_site, requested_by, notes, batch_id) 
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [item.item_id, item.quantity, purpose || "", project_site || "", requested_by, notes || "", batchId]
            );
        }

        await connection.commit();
        res.status(201).json({ success: true, message: `✅ ${items.length} items requested successfully!` });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ success: false, message: error.message });
    } finally {
        connection.release();
    }
});

// ===== BATCH APPROVE (WITH STOCK VALIDATION) =====
app.put("/api/requests/batch/:batchId/approve", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    const connection = await promisePool.getConnection();
    try {
        const { batchId } = req.params;
        
        // 1. Kunin lahat ng items sa batch
        const [items] = await connection.query(
            `SELECT r.item_id, r.quantity, i.name, i.quantity AS current_stock 
             FROM requests r 
             JOIN items i ON r.item_id = i.id 
             WHERE r.batch_id = ?`, 
            [batchId]
        );

        if (items.length === 0) {
            return res.status(404).json({ success: false, message: "Batch not found." });
        }

        // 2. I-check kung sapat ang stock sa lahat ng items
        let insufficientItems = [];
        for (const item of items) {
            if (item.current_stock < item.quantity) {
                insufficientItems.push(`${item.name} (Available: ${item.current_stock}, Requested: ${item.quantity})`);
            }
        }

        // Kung may kulang, i-return ang error at WAG i-approve
        if (insufficientItems.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Cannot approve. Insufficient stock for:\n\n${insufficientItems.join('\n')}` 
            });
        }

        // 3. Kung sapat lahat, saka i-approve
        await connection.query(
            "UPDATE requests SET status = 'Approved', approved_by = ? WHERE batch_id = ?", 
            [req.user.username, batchId]
        );

        res.json({ success: true, message: "✅ Batch approved successfully!" });

    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    } finally {
        connection.release();
    }
});

// ===== BATCH REJECT =====
app.put("/api/requests/batch/:batchId/reject", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const { batchId } = req.params;
        const { reason } = req.body;
        await promisePool.query("UPDATE requests SET status = 'Rejected', approved_by = ?, notes = CONCAT(IFNULL(notes, ''), ' | REJECTED: ', ?) WHERE batch_id = ?", [req.user.username, reason || "", batchId]);
        res.json({ success: true, message: "Batch rejected." });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// ===== BATCH RELEASE =====
app.put("/api/requests/batch/:batchId/release", authenticateToken, authorizeRoles("Admin"), async (req, res) => {
    try {
        const { batchId } = req.params;
        const { released_to } = req.body;
        
        // Kunin lahat ng items sa batch
        const [items] = await promisePool.query("SELECT * FROM requests WHERE batch_id = ?", [batchId]);
        
        for (const item of items) {
            // Bawasan ang stock
            await promisePool.query("UPDATE items SET quantity = quantity - ? WHERE id = ?", [item.quantity, item.item_id]);
            // I-update ang request status
            await promisePool.query("UPDATE requests SET status = 'Released', released_by = ?, released_to = ? WHERE id = ?", [req.user.username, released_to, item.id]);
        }
        res.json({ success: true, message: "Batch released!" });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// ===== ACTIVITY LOGS =====
app.get("/api/activity-logs", authenticateToken, authorizeRoles("Admin", "Management"), async (req, res) => {
    try {
        const [rows] = await promisePool.query(
            "SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 500"
        );
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== START SERVER =====
async function startServer() {
    const connected = await testConnection();
    if (!connected) {
        console.error("❌ Cannot start server without database connection.");
        process.exit(1);
    }

    app.listen(PORT, () => {
        console.log("=================================");
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        console.log(`📦 API: http://localhost:${PORT}/api/items`);
        console.log(`🗄️  Database: connected`);
        console.log("=================================");
    });
}

startServer();