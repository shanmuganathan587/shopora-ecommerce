# Shopora — E-Commerce Web Application

Responsive full-stack store built with HTML, CSS, JavaScript, Node.js, Express and MySQL.

## Features
- Customer registration/login using bcrypt password hashing and JWT sessions.
- Admin/customer roles and protected admin endpoints.
- Product catalog, search and category filtering.
- Shopping cart with quantity controls.
- Checkout that creates a database order and updates inventory inside a MySQL transaction.
- Customer order history and admin order status updates.
- Admin product CRUD.
- Responsive layout for desktop and mobile.

## Local setup
1. Run `schema.sql` in MySQL Workbench.
2. Copy `.env.example` to `.env` in the project root and enter your MySQL password.
3. Generate a private JWT secret in terminal: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and put it in `.env`.
4. Run `npm install`.
5. Run `npm run seed` to add sample products and the demo admin.
6. Run `npm start`, then open `http://localhost:3000`.

## Demo admin
Email: `admin@shopora.local`
Password: `Admin@12345`

Change the admin password before any public deployment. Checkout is a demonstration flow only; it does not collect real payment details.

## API
`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/products`, `GET /api/categories`,
`POST /api/products` (admin), `PUT /api/products/:id` (admin), `DELETE /api/products/:id` (admin),
`POST /api/orders` (authenticated), `GET /api/orders` (authenticated),
`PATCH /api/orders/:id/status` (admin), `GET /api/health`.

Never commit `.env` or `node_modules` to GitHub.
