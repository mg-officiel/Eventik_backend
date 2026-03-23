import { db } from "./config/db.js";

async function run() {
    try {
        await db.query(`
            ALTER TABLE evenements 
            ADD COLUMN nombre_staff INT DEFAULT 0 AFTER entree_unique;
        `);
        console.log("Column nombre_staff added successfully!");
    } catch (err) {
        if (err.code === 'ER_DUP_COLUMN_NAME') {
            console.log("Column nombre_staff already exists.");
        } else {
            console.error("Error updating table evenements:", err);
        }
    } finally {
        process.exit();
    }
}

run();
