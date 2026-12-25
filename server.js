const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const db = require("./db");

const app = express();

app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: "simple-store-demo-secret",
    resave: false,
    saveUninitialized: false,
  })
);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return replacements[character];
  });
}

function getProducts() {
  return db.prepare("SELECT * FROM products ORDER BY id").all();
}

function getCartItems(req) {
  const cart = req.session.cart || {};

  return Object.entries(cart)
    .map(([id, quantity]) => {
      const product = db
        .prepare("SELECT * FROM products WHERE id = ?")
        .get(Number(id));

      if (!product) return null;

      return { product, quantity };
    })
    .filter(Boolean);
}

function getCartCount(req) {
  const cart = req.session.cart || {};
  return Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
}

function page(title, content, req) {
  const accountLinks = req.session.userId
    ? `
      <span>Hello, ${escapeHtml(req.session.userName)}</span>
      <form method="POST" action="/logout" style="display:inline">
        <button type="submit">Log out</button>
      </form>
    `
    : `
      <a href="/register">Register</a> |
      <a href="/login">Log in</a>
    `;

  return `
    <!doctype html>
    <html>
      <head>
        <title>${escapeHtml(title)} | Simple Store</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
      </head>
      <body style="font-family: Arial, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 16px;">
        <nav>
          <a href="/">Simple Store</a> |
          <a href="/cart">Cart (${getCartCount(req)})</a> |
          ${accountLinks}
        </nav>
        <hr>
        ${content}
      </body>
    </html>
  `;
}

app.get("/", (req, res) => {
  const productCards = getProducts()
    .map(
      product => `
        <article>
          <h2>${escapeHtml(product.name)}</h2>
          <p>$${Number(product.price).toFixed(2)}</p>
          <a href="/products/${product.id}">View details</a>
          <form method="POST" action="/cart/add/${product.id}">
            <button type="submit">Add to cart</button>
          </form>
        </article>
      `
    )
    .join("");

  res.send(
    page(
      "Home",
      `<h1>Simple Store</h1>
       <p>Welcome! Here are our products:</p>
       ${productCards || "<p>No products found.</p>"}`,
      req
    )
  );
});

app.get("/products/:id", (req, res) => {
  const product = db
    .prepare("SELECT * FROM products WHERE id = ?")
    .get(Number(req.params.id));

  if (!product) {
    return res.status(404).send(page("Not found", "<h1>Product not found</h1>", req));
  }

  res.send(
    page(
      product.name,
      `<h1>${escapeHtml(product.name)}</h1>
       <p>Price: $${Number(product.price).toFixed(2)}</p>
       <form method="POST" action="/cart/add/${product.id}">
         <button type="submit">Add to cart</button>
       </form>
       <p><a href="/">Back to products</a></p>`,
      req
    )
  );
});

app.post("/cart/add/:id", (req, res) => {
  const productId = Number(req.params.id);
  const product = db
    .prepare("SELECT id FROM products WHERE id = ?")
    .get(productId);

  if (!product) {
    return res.status(404).send(page("Not found", "<h1>Product not found</h1>", req));
  }

  if (!req.session.cart) req.session.cart = {};
  req.session.cart[productId] = (req.session.cart[productId] || 0) + 1;

  res.redirect("/cart");
});

app.get("/cart", (req, res) => {
  const items = getCartItems(req);

  const total = items.reduce(
    (sum, item) => sum + Number(item.product.price) * item.quantity,
    0
  );

  const cartRows = items
    .map(
      item => `
        <li>
          ${escapeHtml(item.product.name)} × ${item.quantity}
          — $${(Number(item.product.price) * item.quantity).toFixed(2)}
          <form method="POST" action="/cart/remove/${item.product.id}" style="display:inline">
            <button type="submit">Remove</button>
          </form>
        </li>
      `
    )
    .join("");

  const checkoutLink = items.length
    ? '<p><a href="/checkout">Go to checkout</a></p>'
    : "";

  res.send(
    page(
      "Your cart",
      `<h1>Your cart</h1>
       ${cartRows || "<p>Your cart is empty.</p>"}
       <p><strong>Total: $${total.toFixed(2)}</strong></p>
       ${checkoutLink}
       <p><a href="/">Continue shopping</a></p>`,
      req
    )
  );
});

app.post("/cart/remove/:id", (req, res) => {
  if (req.session.cart) delete req.session.cart[req.params.id];
  res.redirect("/cart");
});

app.get("/checkout", (req, res) => {
  if (getCartItems(req).length === 0) {
    return res.send(page("Checkout", '<p>Your cart is empty. <a href="/">Shop now</a></p>', req));
  }

  res.send(
    page(
      "Checkout",
      `<h1>Checkout</h1>
       <form method="POST" action="/checkout">
         <label>Your name: <input name="name" required></label>
         <br><br>
         <label>Delivery address: <textarea name="address" required></textarea></label>
         <br><br>
         <button type="submit">Place order</button>
       </form>`,
      req
    )
  );
});

app.post("/checkout", (req, res) => {
  const items = getCartItems(req);

  if (items.length === 0) return res.redirect("/");

  const name = String(req.body.name || "").trim();
  const address = String(req.body.address || "").trim();

  if (!name || !address) {
    return res.status(400).send(page("Checkout", "<p>Please enter your name and address.</p>", req));
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.product.price) * item.quantity,
    0
  );

  const saveOrder = db.transaction(() => {
    const orderResult = db
      .prepare(`
        INSERT INTO orders (customer_name, address, total)
        VALUES (?, ?, ?)
      `)
      .run(name, address, total);

    const orderId = Number(orderResult.lastInsertRowid);

    const saveItem = db.prepare(`
      INSERT INTO order_items (order_id, product_name, price, quantity)
      VALUES (?, ?, ?, ?)
    `);

    for (const item of items) {
      saveItem.run(
        orderId,
        item.product.name,
        item.product.price,
        item.quantity
      );
    }

    return orderId;
  });

  const orderId = saveOrder();
  req.session.cart = {};

  res.send(
    page(
      "Order placed",
      `<h1>Thank you, ${escapeHtml(name)}!</h1>
       <p>Your order #${orderId} has been placed.</p>
       <p>Total: $${total.toFixed(2)}</p>
       <p><a href="/">Back to store</a></p>`,
      req
    )
  );
});

app.get("/register", (req, res) => {
  res.send(
    page(
      "Register",
      `<h1>Create an account</h1>
       <form method="POST" action="/register">
         <label>Name: <input name="name" required></label><br><br>
         <label>Email: <input name="email" type="email" required></label><br><br>
         <label>Password: <input name="password" type="password" minlength="8" required></label><br><br>
         <button type="submit">Register</button>
       </form>`,
      req
    )
  );
});

app.post("/register", (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!name || !email || password.length < 8) {
    return res.status(400).send(
      page("Register", "<p>Enter your name and email, and use a password with at least 8 characters.</p>", req)
    );
  }

  const existingUser = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email);

  if (existingUser) {
    return res.status(400).send(
      page("Register", '<p>Email already registered. <a href="/login">Log in</a></p>', req)
    );
  }

  const passwordHash = bcrypt.hashSync(password, 10);

  const result = db
    .prepare(`
      INSERT INTO users (name, email, password_hash)
      VALUES (?, ?, ?)
    `)
    .run(name, email, passwordHash);

  req.session.userId = Number(result.lastInsertRowid);
  req.session.userName = name;

  res.redirect("/");
});

app.get("/login", (req, res) => {
  res.send(
    page(
      "Log in",
      `<h1>Log in</h1>
       <form method="POST" action="/login">
         <label>Email: <input name="email" type="email" required></label><br><br>
         <label>Password: <input name="password" type="password" required></label><br><br>
         <button type="submit">Log in</button>
       </form>`,
      req
    )
  );
});

app.post("/login", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const user = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).send(
      page("Log in", 'Email or password is incorrect. <a href="/login">Try again</a>', req)
    );
  }

  req.session.userId = user.id;
  req.session.userName = user.name;

  res.redirect("/");
});

app.post("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

app.listen(3000, () => {
  console.log("Store is running at http://localhost:3000");
});