const mysql = require('mysql2');
require('dotenv').config(); // <--- Idinagdag para mabasa ang .env file

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: false }
});

const promisePool = pool.promise();

async function fixTypes() {
    try {
        console.log("Updating item types and departments...");

        // 1. I-update ang Type base sa Category
        await promisePool.query(`
            UPDATE items 
            SET item_type = CASE 
                WHEN category LIKE '%Tools%' THEN 'Tools'
                WHEN category LIKE '%Machinery%' THEN 'Equipment'
                WHEN category LIKE '%Vehicle%' THEN 'Equipment'
                WHEN category LIKE '%Materials%' THEN 'Consumables'
                WHEN category LIKE '%PPE%' THEN 'Consumables'
                WHEN category LIKE '%Furniture%' THEN 'Equipment'
                ELSE 'Equipment'
            END
        `);

        // 2. I-update ang Classification base sa Category
        await promisePool.query(`
            UPDATE items 
            SET department = CASE 
                WHEN category LIKE '%Office%' THEN 'Office'
                ELSE 'Construction'
            END
        `);

        console.log("✅ Types and Classifications updated!");
        
        // Check results
        const [types] = await promisePool.query("SELECT item_type, COUNT(*) as count FROM items GROUP BY item_type");
        console.log("Item Types:", types);
        
        const [depts] = await promisePool.query("SELECT department, COUNT(*) as count FROM items GROUP BY department");
        console.log("Classifications:", depts);

        process.exit();
    } catch (err) {
        console.error("❌ Error:", err.message);
        process.exit();
    }
}

fixTypes();