# Mini E-commerce Checkout

A small full-stack store: browse products, manage a cart, and place orders that are stored in PostgreSQL.

The focus is a **correct checkout**: prices are calculated on the server, stock can never be oversold (even under concurrent purchases), and every order is written in a single database transaction.

**Stack:** Node.js + Express · PostgreSQL + Knex · React + Vite · Docker Compose · Vitest · GitHub Actions

---

## Features

**Core**
- Product catalog
- Cart: add, remove, change quantities (kept in `localStorage`)
- Subtotal, shipping and total, calculated by the server
- Order creation; orders and order items are saved to the database

**Bonus**
- Inventory tracking; the UI and API prevent buying more than is in stock
- Safe concurrent purchases: an atomic stock update and a consistent lock order (no overselling, no deadlocks)
- Database transactions: an order is saved completely or not at all
- Server-side pricing: prices sent by the client are ignored
- Order statuses `pending → paid → shipped`, plus `cancelled`; cancelling returns the stock

**Extras**
- Idempotent checkout: retries and double submits never create duplicate orders
- Structured JSON logging with request IDs
- Input validation with clear error responses
- CI on every push: lint, tests (against a real Postgres), build, Docker images

---

## Quick start (Docker)

Requirements: **Docker** with **Docker Compose v2**.

```bash
git clone https://github.com/electrolizzys/webstore.git
cd webstore
docker compose up --build
```

Open **http://localhost:8081**.

This starts three containers:

| Service | Port | What it does |
|---|---|---|
| `web` | 8081 | React app served by nginx; proxies `/api` to the API |
| `api` | 3000 | Express API; runs migrations and seeds sample products on start |
| `db` | 5432 | PostgreSQL 17 (also creates the `webstore_test` database) |

Stop with `Ctrl+C` or `docker compose down`. To also delete the database, use `docker compose down -v`.

> If port 8081, 3000 or 5432 is already in use on your machine, change the left-hand number of the port in `docker-compose.yml`.

---

## Local development

Requirements: **Node.js 20+** and Docker (for PostgreSQL).

```bash
# 1. Start only the database
docker compose up -d db

# 2. API  →  http://localhost:3000
cd server
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev

# 3. Frontend  →  http://localhost:5173   (in a second terminal)
cd client
npm install
npm run dev
```

In development, Vite forwards `/api` requests to the API on port 3000.

### Useful scripts

| Folder | Command | Description |
|---|---|---|
| `server` | `npm run dev` | Start the API with auto-reload |
| `server` | `npm run db:migrate` | Apply migrations |
| `server` | `npm run db:seed` | Insert sample products (only if the catalog is empty) |
| `server` | `npm run db:reset` | Drop all tables, migrate and seed again |
| `server`, `client` | `npm test` | Run tests |
| `server`, `client` | `npm run lint` | Run ESLint |
| `client` | `npm run build` | Production build |

### Inspecting the database

```bash
docker compose exec db psql -U webstore -d webstore
```

---

## Tests

```bash
docker compose up -d db      # server tests need PostgreSQL

cd server && npm test
cd client && npm test
```

- **Server** tests run against a real PostgreSQL database (`webstore_test`), which is rebuilt from the migrations before each run and emptied before each test. Highlights:
  - 10 simultaneous orders for a product with stock 3 → exactly 3 succeed, 7 get `409`, stock ends at 0
  - Orders that lock the same products in opposite order complete without deadlocks
  - If one item is out of stock, the whole order is rolled back
  - 5 simultaneous cancellations restore the stock only once
  - All 16 status transitions are checked
  - 5 simultaneous checkouts with the same `Idempotency-Key` create exactly one order; reusing a key for a different cart returns `422`
- **Client** tests cover the cart logic and the cart/checkout page (with the API mocked), including reusing the idempotency key on retry and using a new one after the cart changes.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs lint and tests for both apps on every push, with a PostgreSQL service container, then builds the Docker images.

---

## API

All amounts are **integer cents** (`12999` = $129.99).

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (includes the database) |
| `GET` | `/api/products` | List products |
| `GET` | `/api/products/:id` | Get one product |
| `POST` | `/api/cart/quote` | Price a cart on the server; nothing is saved |
| `POST` | `/api/orders` | Place an order |
| `GET` | `/api/orders` | List the 50 most recent orders |
| `GET` | `/api/orders/:id` | Get an order with its items |
| `PATCH` | `/api/orders/:id/status` | Change an order's status |

**Place an order**

```http
POST /api/orders
Content-Type: application/json
Idempotency-Key: 6f1c2b7e-4c1a-4f0e-9d2b-1f6a8e3c5b90

{
  "items": [{ "productId": 1, "quantity": 2 }],
  "customer": { "name": "Jane Doe", "email": "jane@example.com" }
}
```

Returns `201` with the created order. Any price fields in the request are ignored.

`Idempotency-Key` is optional (8–100 letters, digits, `-` or `_`). Repeating a request with the same key returns the original order with `200` instead of creating a new one. Reusing a key for a *different* cart or customer returns `422`.

**Change status**

```http
PATCH /api/orders/1/status
Content-Type: application/json

{ "status": "paid" }
```

**Errors** always have the same shape:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Not enough stock for product 7",
    "details": { "productId": 7, "requested": 5, "available": 3 },
    "requestId": "3f2a9c1e-..."
  }
}
```

| Status | When |
|---|---|
| `400` | Invalid input (`VALIDATION_ERROR`, `INVALID_JSON`) |
| `404` | Unknown product, order or route |
| `409` | Not enough stock (`INSUFFICIENT_STOCK`) or a status change that isn't allowed (`INVALID_STATUS_TRANSITION`) |
| `422` | `Idempotency-Key` already used for a different order (`IDEMPOTENCY_KEY_REUSED`) |
| `500` | Unexpected error: a generic message plus the `requestId`; details go to the logs only |

---

## Project structure

```
├── docker-compose.yml
├── db/init/                 # creates the test database on first start
├── .github/workflows/ci.yml
├── server/
│   ├── migrations/          # products, orders, order_items
│   ├── seeds/               # sample products
│   ├── src/
│   │   ├── routes/          # HTTP layer: parse the request, send the response
│   │   ├── services/        # business logic: pricing, checkout, order statuses
│   │   ├── repositories/    # all database queries
│   │   ├── validation.js    # zod schemas
│   │   ├── logger.js        # pino logger
│   │   └── app.js           # Express app and central error handler
│   └── tests/
└── client/
    ├── public/images/       # product images
    └── src/
        ├── pages/           # Products, Cart (with checkout), Order, Orders
        ├── cart/            # cart reducer and context (persisted in localStorage)
        └── api.js           # all calls to the backend
```

### Database

| Table | Main columns |
|---|---|
| `products` | `name`, `description`, `price_cents`, `stock`, `image_url` |
| `orders` | `status`, `customer_name`, `customer_email`, `subtotal_cents`, `shipping_cents`, `total_cents` |
| `order_items` | `order_id`, `product_id`, `quantity`, `unit_price_cents`, `line_total_cents` |

Database constraints back up the application rules: stock and prices can't be negative, quantities must be positive, and status must be one of the four known values.

---

## Design decisions

**Money is stored as integer cents.** Floating-point numbers can't represent most decimal amounts exactly (`0.1 + 0.2 = 0.30000000000000004`). Integers make every calculation exact.

**The server is the source of truth for prices.** The cart only stores product IDs and quantities. The cart page displays totals from `POST /api/cart/quote`, and `POST /api/orders` reads prices from the database again inside the transaction. Each order item stores `unit_price_cents`, so later price changes don't affect past orders.

**The cart lives on the client.** Without user accounts, a server-side cart would need sessions and adds little. Keeping it in `localStorage` is simpler, and correctness doesn't suffer because the server re-validates everything at checkout.

**Overselling is prevented with an atomic update.** Checkout reserves stock with a single statement:

```sql
UPDATE products SET stock = stock - :qty WHERE id = :id AND stock >= :qty
```

PostgreSQL locks the row; a concurrent checkout waits, then re-checks `stock >= :qty` against the new value. If no row is updated, the order fails with `409` and the transaction is rolled back. A separate "read stock, then update" would allow two buyers to take the last unit.

**Deadlocks are avoided with a consistent lock order.** Products are always reserved in ascending ID order, so two checkouts can never each hold a lock the other is waiting for. Cancellation restores stock in the same order.

**Each order is one transaction.** Reserving stock and inserting the order and its items succeed or fail together.

**Status changes lock the order row** (`SELECT ... FOR UPDATE`). This serialises concurrent requests for the same order, so, for example, a double "cancel" can't return the stock twice. The allowed transitions live in one small table in `services/orderStatus.js`.

**Checkout is idempotent.** If a response gets lost (timeout, flaky network), the client can't know whether the order was created, and a blind retry could charge the customer twice. The client therefore sends an `Idempotency-Key` (a UUID per checkout attempt; it is reused for retries and changes when the cart or customer details change). The server stores the key with the order under a unique constraint, together with a SHA-256 hash of the normalised request:
- same key, same request → the existing order is returned (`200`);
- same key, different request → `422`, since that is a client bug;
- two identical requests at the same moment → the unique constraint lets only one transaction commit; the other rolls back (releasing its stock) and returns the committed order.

A failed request (e.g. `409`) saves nothing, so its key can simply be retried.

**Stock is reserved when the order is placed, not when it is paid.** Otherwise two customers could both pay for the last unit. The trade-off is that unpaid orders hold stock; cancelling releases it (see below).

**Logging.** Logs are JSON (pino) so they can be searched in tools like CloudWatch. Every request gets an ID (or reuses a valid incoming `X-Request-Id`), which is returned in a response header, included in error responses and attached to every log line of that request, including business events such as `order created`, `order status changed` and `order rejected: insufficient stock`. Customer emails and auth headers are redacted.

---

## Simplifications and next steps

This is an assignment, so some parts are intentionally left out:

- **Payments.** Orders start as `pending`. In production, a payment provider would confirm the payment (e.g. via a webhook) and move the order to `paid`. The **Mark paid** button on the Orders page simulates that step.
- **Authentication.** There are no user accounts, and the Orders page is an unprotected admin view. In production, status changes would require an admin role.
- **Reservation expiry.** Unpaid `pending` orders keep their stock reserved until cancelled. A scheduled job could cancel `pending` orders older than, say, 30 minutes.
- **Pagination and search** for products and orders.
- **Shipping** is a flat $5.00, free from $100.00 (constants in `server/src/services/pricing.js`).

---

## Use of AI tools

I used Claude Code (an AI coding assistant) during this assignment to discuss the design, generate parts of the code and tests, and debug the environment setup. I reviewed and tested all of the code, and I can explain every design decision above.
