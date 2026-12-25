const Database = require("better-sqlite3");

const db = new Database("store.db");

db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    price REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    address TEXT NOT NULL,
    total REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  );
`);

const addProduct = db.prepare(`
  INSERT OR IGNORE INTO products (id, name, price)
  VALUES (?, ?, ?)
`);

addProduct.run(1, "Canvas Tote Bag", 18);
addProduct.run(2, "Ceramic Coffee Mug", 14);
addProduct.run(3, "Desk Plant", 22);

console.log("Database ready: store.db");

module.exports = db;