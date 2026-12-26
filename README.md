# 🛒 Ecommerce Microservices Ecosystem

[![Live Storefront](https://img.shields.io/badge/Live%20Website-Visit%20Storefront-10b981?style=for-the-badge&logo=render&logoColor=white)](https://ecommerce-storefront-9ja4.onrender.com)

> 🌐 **Live Working Website:** **[https://ecommerce-storefront-9ja4.onrender.com](https://ecommerce-storefront-9ja4.onrender.com)**  
> View the live storefront in action—browse the catalog, test the AI Shopping & Support Assistant, search return policies, manage cart & checkout, track orders, and submit return requests.

A production-grade, enterprise-ready **Ecommerce Backend Platform** architected with **Node.js, Express 5, MongoDB, RabbitMQ, and Docker**. Designed around **distributed microservices principles, database-per-service isolation, two-phase inventory reservation with compensation, asynchronous event-driven state machines, and API Gateway orchestration**.

The platform is designed to demonstrate how a real-world ecommerce backend can be decomposed into independently deployable services while maintaining reliable, high-performance, and resilient communication between them.

---

## 📌 Table of Contents

1. [System Design & Architecture](#-system-design--architecture)
2. [Core Design Principles](#-core-design-principles)
3. [Microservices Catalog & Repositories](#-microservices-catalog--repositories)
4. [Inter-Service Communication Topology](#-inter-service-communication-topology)
5. [Event-Driven Architecture & RabbitMQ Specification](#-event-driven-architecture--rabbitmq-specification)
6. [Two-Phase Inventory Reservation & Concurrency Control](#-two-phase-inventory-reservation--concurrency-control)
7. [Security, Authentication & RBAC](#-security-authentication--rbac)
8. [Microservice Deep-Dive (Schemas & Endpoints)](#-microservice-deep-dive-schemas--endpoints)
   - [1. API Gateway (Port 5014)](#1-api-gateway-port-5014)
   - [2. Auth Service (Port 5011)](#2-auth-service-port-5011)
   - [3. Product Service (Port 5009)](#3-product-service-port-5009)
   - [4. Cart Service (Port 5010)](#4-cart-service-port-5010)
   - [5. Order Service (Port 5012)](#5-order-service-port-5012)
   - [6. Inventory Service (Port 5016)](#6-inventory-service-port-5016)
   - [7. Payment Service (Port 5013)](#7-payment-service-port-5013)
9. [End-to-End Testing Walkthrough with cURL](#-end-to-end-testing-walkthrough-with-curl)
10. [Docker & Container Orchestration](#-docker--container-orchestration)
11. [Environment Variables Reference](#-environment-variables-reference)
12. [Redis Caching, Rate Limiting & Tracing](#-redis-distributed-caching--gateway-rate-limiting)
13. [Notification, Return/RMA & Policy-Grounded AI Agent](#-notification-microservice-8th-service)
14. [React 19 + Vite Frontend Storefront](#-react-19--vite-modern-frontend-storefront-client)
15. [Production Roadmap & Distributed Patterns](#-production-roadmap--distributed-patterns)
16. [Author & License](#-author--license)

---

## ⚙️ System Design & Architecture

<p align="center">
  <img width="100%" alt="Ecommerce Microservices System Design" src="https://github.com/user-attachments/assets/58ea588e-2505-4b59-8afd-3194edb8d29b" />
</p>

The platform decomposes standard ecommerce domains into independently deployable, loosely coupled services. Synchronous operations (queries, auth checks, reverse proxy routing) occur over **HTTP REST**, while critical distributed business state transitions (order placement, inventory reservation, payment processing, cart clearance) occur asynchronously through **RabbitMQ Topic Exchanges**.

```text
                                         CLIENT (Web / Mobile / Postman)
                                                        │
                                                        │ HTTP Requests (Bearer JWT)
                                                        ▼
                        ┌───────────────────────────────────────────────────────────────┐
                        │                    API GATEWAY (:5014)                        │
                        │  - Reverse Proxy (Axios)   - Header Sanitization              │
                        │  - Stateless JWT Verify    - Identity Header Propagation      │
                        └───────┬───────────────────────┬───────────────────────┬───────┘
                                │                       │                       │
           ┌────────────────────┼───────────────────────┼───────────────────────┼────────────────────┐
           │ HTTP (Proxy)       │ HTTP (Proxy)          │ HTTP (Proxy)          │ HTTP (Proxy)       │ HTTP (Proxy)
           ▼                    ▼                       ▼                       ▼                    ▼
┌─────────────────────┐ ┌───────────────┐     ┌───────────────────┐   ┌───────────────────┐ ┌───────────────────┐
│     AUTH SERVICE    │ │PRODUCT SERVICE│     │   CART SERVICE    │   │   ORDER SERVICE   │ │  PAYMENT SERVICE  │
│        :5011        │ │     :5009     │     │       :5010       │   │       :5012       │ │       :5013       │
│  - User Auth / JWT  │ │ - Catalog     │     │ - User Cart Mgmt  │   │ - Order Placement │ │ - Payment Handler │
│  - Password Hashing │ │ - Text Search │     │ - Cart Sync       │   │ - Lifecycle State │ │ - Transaction Log │
└──────────┬──────────┘ └───────┬───────┘     └─────────┬─────────┘   └─────────┬─────────┘ └─────────┬─────────┘
           │                    │                       │                       │                   │
        MongoDB              MongoDB                 MongoDB                 MongoDB             MongoDB
      (auth_db)           (product_db)              (cart_db)               (order_db)         (payment_db)
                                                                                │                   │
                                                                    ORDER_CREATED                   │ PAYMENT_SUCCESS
                                                                                │                   │
                                                                                ▼                   ▼
                                                                ┌───────────────────────────────────────────┐
                                                                │             RABBITMQ BROKER               │
                                                                │       Exchange: `ecommerce_events`        │
                                                                │              (Topic Exchange)             │
                                                                └─────────────────────┬─────────────────────┘
                                                                                      │
                                            ┌─────────────────────────────────────────┼─────────────────────────────────────────┐
                                            │ INVENTORY_RESERVED / INVENTORY_FAILED   │ ORDER_CONFIRMED                         │ ORDER_CONFIRMED
                                            ▼                                         ▼                                         ▼
                                ┌───────────────────────┐                 ┌───────────────────────┐                 ┌───────────────────────┐
                                │     ORDER SERVICE     │                 │   INVENTORY SERVICE   │                 │     CART SERVICE      │
                                │         :5012         │                 │         :5016         │                 │         :5010         │
                                │  - Transitions state  │                 │  - Confirms Stock     │                 │  - Empties User Cart  │
                                │    READY_FOR_PAYMENT  │                 │  - Reservation        │                 │    items = []         │
                                │    or CANCELLED       │                 │    -> CONFIRMED       │                 │    totalPrice = 0     │
                                └───────────────────────┘                 └───────────┬───────────┘                 └───────────────────────┘
                                                                                      │
                                                                                   MongoDB
                                                                                (inventory_db)
```

---

## 🎯 Core Design Principles

1. **Single Responsibility**: Each service encapsulates one bounded domain context (Identity & Auth, Catalog, Cart, Orders, Inventory, Payments, Gateway).
2. **Database-per-Service**: Every service owns an isolated MongoDB database. Direct cross-database joins and queries are strictly prohibited.
3. **Smart Endpoints, Dumb Pipes**: Domain validation and state transitions reside entirely within services; RabbitMQ handles reliable routing over durable topics.
4. **Failure Isolation & Resiliency**: If Payment or Inventory is temporarily unavailable, browsing products, querying catalog data, and managing carts remain fully functional.
5. **Eventual Consistency & Idempotency**: Distributed state reconciles asynchronously via events. Message re-delivery is handled via database unique compound indexes and idempotency checks.
6. **Stateless Edge Authentication**: The API Gateway handles stateless token validation and strips spoofed headers before enriching requests with authenticated context (`x-user-id`, `x-user-role`, `x-user-email`).

---

## 🧩 Microservices & Frontend Catalog

All services and the frontend client are structured as modular components:

| Component / Service | Repository / Folder | Port | Protocol | Primary Database | Key Capabilities | Status |
| :--- | :--- | :---: | :---: | :--- | :--- | :---: |
| **React Storefront Client** | [`client/`](./client) | `3000` | HTTP / SPA | Browser Storage | React 19, Vite, Carbon Noir / Alabaster UI, Support & Policy Studio, Notification Drawer, AI Copilot & Audit Console | ✅ Active |
| **API Gateway** | [ApiGateway-Service](https://github.com/krishu2814/API_GATEWAY-SERVICE-ECOMMERCE-WEBSITE.git) | `5014` | HTTP | — | Reverse Proxy, Rate Limiting (Redis), Auth Stripping, Tracing | ✅ Active |
| **Auth Service** | [Auth-Service](https://github.com/krishu2814/Auth-Service.git) | `5011` | HTTP | MongoDB (`ecommerce_auth`) | Bcrypt, JWT, User Roles (Customer/Vendor/Admin) | ✅ Active |
| **Product Service** | [Product-Service](https://github.com/krishu2814/Product-Service.git) | `5009` | HTTP | MongoDB (`ecommerce_product`) | Text Search, Redis Cache-Aside, Filtering | ✅ Active |
| **Cart Service** | [Cart-Service](https://github.com/krishu2814/Cart-Service.git) | `5010` | HTTP + AMQP | MongoDB (`ecommerce_cart`) | Line items, Price sync, Auto-clear on Order | ✅ Active |
| **Order Service** | [Order-Service](https://github.com/krishu2814/Order-Service.git) | `5012` | HTTP + AMQP | MongoDB (`ecommerce_order`) | Saga Coordination, Lifecycle State, Coupons | ✅ Active |
| **Inventory Service** | [Inventory-Service](https://github.com/krishu2814/Inventory-Service.git) | `5016` | HTTP + AMQP | MongoDB (`ecommerce_inventory`) | 2-Phase Reservation, Auto TTL Expiry, Stock Locks | ✅ Active |
| **Payment Service** | [Payment-Service](https://github.com/krishu2814/Payment_Service_EcommerceWebsite.git) | `5013` | HTTP + AMQP | MongoDB (`ecommerce_payment`) | Payment Processing, Saga Compensation | ✅ Active |
| **Notification Service** | [Notification-Service](https://github.com/krishu2814/Notification-Service.git) | `5015` | HTTP + AMQP | MongoDB (`ecommerce_notification`) | Nodemailer, HTML Templates, DLQ Protection | ✅ Active |
| **Review Service** | [Review-Service](https://github.com/krishu2814/Review-Service.git) | `5017` | HTTP + AMQP | MongoDB (`ecommerce_review`) | Verified Purchases, Star Breakdown, Helpful Votes | ✅ Active |
| **AI Service** | [AI-Service](https://github.com/krishu2814/AI-Service.git) | `5018` | HTTP | MongoDB (`ecommerce_ai`) | Autonomous ReAct Agent, Tool Calling, Sessions | ✅ Active |
| **Refund & RMA Service** | [Refund-Service](https://github.com/krishu2814/Refund-Service.git) | `5019` | HTTP + AMQP | MongoDB (`ecommerce_refund`) | RMA Tracking, Shipping Labels, Quality Inspection, Gateway Refunds | ✅ Active |

---

## 🔗 Inter-Service Communication Topology

### 1. Synchronous REST Calls (Axios HTTP Client)
- **API Gateway ➔ Downstream Services**: Reverse proxies incoming client requests, injecting verified identity headers (`x-user-id`, `x-user-role`, `x-user-email`).
- **Cart Service ➔ Product Service**: Verifies product existence and fetches real-time pricing via `GET /api/v1/:id`.
- **Order Service ➔ Cart Service**: Fetches active cart items upon order placement via `GET /api/v1/`.
- **Order Service ➔ Product Service**: Captures product name and price snapshots via `GET /api/v1/:id`.
- **Payment Service ➔ Order Service**: Validates order amount and confirms `orderStatus === 'READY_FOR_PAYMENT'` via `GET /api/v1/:id`.
- **Inventory Service ➔ Product Service**: Validates product existence prior to stock initialization via `GET /api/v1/:id`.

### 2. Asynchronous Event-Driven Messaging (RabbitMQ AMQP)
- **Order Service ➔ RabbitMQ**: Emits `ORDER_CREATED` when an order is created with `PENDING` status.
- **Inventory Service ➔ RabbitMQ**: Emits `INVENTORY_RESERVED` on successful stock hold, or `INVENTORY_FAILED` if stock is insufficient.
- **Payment Service ➔ RabbitMQ**: Emits `PAYMENT_SUCCESS` upon transaction authorization.
- **Order Service ➔ RabbitMQ**: Consumes `PAYMENT_SUCCESS`, transitions order to `CONFIRMED`, and emits `ORDER_CONFIRMED`.
- **RabbitMQ ➔ Inventory Service**: Consumes `ORDER_CONFIRMED` to permanently deduct warehouse stock and finalize reservations.
- **RabbitMQ ➔ Cart Service**: Consumes `ORDER_CONFIRMED` to clear user items and reset the shopping cart.

---

## 📡 Event-Driven Architecture & RabbitMQ Specification

### RabbitMQ Topology
- **Exchange Name**: `ecommerce_events`
- **Exchange Type**: `topic`
- **Exchange Durability**: `true` (Survives broker restart)
- **Message Persistence**: `persistent: true` (Delivery mode 2)
- **Consumer QoS**: `channel.prefetch(1)` (Fair workload dispatching)

```text
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                                 EXCHANGE: `ecommerce_events` (topic)                        │
└──────┬───────────────────────┬───────────────────────┬───────────────────────┬──────────────┘
       │ `ORDER_CREATED`       │ `INVENTORY_RESERVED`  │ `PAYMENT_SUCCESS`     │ `ORDER_CONFIRMED`
       ▼                       ▼                       ▼                       ▼
┌───────────────┐       ┌───────────────┐       ┌───────────────┐       ┌─────────────────────────────┐
│  inventory_   │       │    order_     │       │    order_     │       │   cart_order_confirmed_q    │
│  order_queue  │       │  inventory_   │       │ payment_queue │       │ inventory_order_confirmed_q │
└──────┬────────┘       │reserved_queue │       └───────┬───────┘       └──────────────┬──────────────┘
       │                └───────┬───────┘               │                              │
       ▼                        ▼                       ▼                              ▼
Inventory Consumer       Order Consumer          Order Consumer           Cart & Inventory Consumers
```

### Event Payload Contracts

#### 1. `ORDER_CREATED`
* **Routing Key**: `ORDER_CREATED`
* **Publisher**: Order Service
* **Subscriber**: Inventory Service (`inventory_order_queue`)

```json
{
  "event": "ORDER_CREATED",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "amount": 299.98,
  "items": [
    {
      "productId": "65e89d1ab4c6d8e012345601",
      "name": "Wireless Noise-Canceling Headphones",
      "quantity": 2,
      "price": 149.99
    }
  ],
  "timestamp": "2026-08-24T08:00:00.000Z"
}
```

#### 2. `INVENTORY_RESERVED`
* **Routing Key**: `INVENTORY_RESERVED`
* **Publisher**: Inventory Service
* **Subscriber**: Order Service (`order_inventory_reserved_queue`)

```json
{
  "event": "INVENTORY_RESERVED",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "reservations": [
    {
      "id": "65e8a205b4c6d8e012345688",
      "productId": "65e89d1ab4c6d8e012345601",
      "orderId": "65e8a1f2b4c6d8e012345678",
      "userId": "65e89fc1b4c6d8e012345670",
      "quantity": 2,
      "status": "RESERVED"
    }
  ],
  "timestamp": "2026-08-24T08:00:01.000Z"
}
```

#### 3. `INVENTORY_FAILED`
* **Routing Key**: `INVENTORY_FAILED`
* **Publisher**: Inventory Service
* **Subscriber**: Order Service (`order_inventory_failed_queue`)

```json
{
  "event": "INVENTORY_FAILED",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "reason": "Insufficient stock or inventory not found for product 65e89d1ab4c6d8e012345601",
  "timestamp": "2026-08-24T08:00:01.000Z"
}
```

#### 4. `PAYMENT_SUCCESS`
* **Routing Key**: `PAYMENT_SUCCESS`
* **Publisher**: Payment Service
* **Subscriber**: Order Service (`order_payment_queue`)

```json
{
  "event": "PAYMENT_SUCCESS",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "amount": 299.98,
  "transactionId": "TXN_1724486400000",
  "timestamp": "2026-08-24T08:00:05.000Z"
}
```

#### 5. `PAYMENT_FAILED`
* **Routing Key**: `PAYMENT_FAILED`
* **Publisher**: Payment Service
* **Subscribers**: Order Service (`order_payment_failed_queue`), Inventory Service (`inventory_payment_failed_queue`)

```json
{
  "event": "PAYMENT_FAILED",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "amount": 299.98,
  "reason": "Payment transaction was declined or failed",
  "timestamp": "2026-08-24T08:00:05.000Z"
}
```

#### 6. `ORDER_CONFIRMED`
* **Routing Key**: `ORDER_CONFIRMED`
* **Publisher**: Order Service
* **Subscribers**: Inventory Service (`inventory_order_confirmed_queue`), Cart Service (`cart_order_confirmed_queue`)

```json
{
  "event": "ORDER_CONFIRMED",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "transactionId": "TXN_1724486400000",
  "timestamp": "2026-08-24T08:00:06.000Z"
}
```

#### 7. `RESERVATION_EXPIRED`
* **Routing Key**: `RESERVATION_EXPIRED`
* **Publisher**: Inventory Service (Background Expiry Job)
* **Subscriber**: Order Service (`order_reservation_expired_queue`)

```json
{
  "event": "RESERVATION_EXPIRED",
  "orderId": "65e8a1f2b4c6d8e012345678",
  "userId": "65e89fc1b4c6d8e012345670",
  "productId": "65e89d1ab4c6d8e012345601",
  "quantity": 2,
  "reason": "Reservation hold expired after 15 minutes without payment",
  "timestamp": "2026-08-24T08:15:00.000Z"
}
```

---

## 📬 Dead Letter Queues (DLQ) & Exponential Backoff Retry Policy

To guarantee message reliability, prevent silent data loss, and eliminate poison-pill infinite loops, all consumers across the ecosystem are protected by **Dead Letter Queues** and **TTL-based Exponential Backoff Retries**:

```text
                                [ecommerce_events] (Topic Exchange)
                                         │
                                         ▼ (e.g. ORDER_CREATED)
                                [inventory_order_queue]
                                         │
                      ┌──────────────────┴──────────────────┐
                      │                                     │
               (Success / Ack)                       (Consumer Error)
                      │                                     │
                      ▼                                     ▼
                 [Processed]                     [Check x-retry-count]
                                                            │
                                     ┌──────────────────────┴──────────────────────┐
                                     │ (< MAX_RETRIES, e.g. 1/3)                   │ (>= MAX_RETRIES)
                                     ▼                                             ▼
                           [Calculate Backoff Delay]                     [Publish to ecommerce_dlx]
                           (Delay: 2^(retry-1) * 1000ms)                  (Routing: <queue>.dead)
                                     │                                             │
                                     ▼                                             ▼
                        [<queue>_retry_<delay>ms]                        [<queue>_dlq]
                          (TTL = delayMs, DLX -> events)                 (Parked with audit metadata)
                                     │
                              (TTL Expires)
                                     │
                                     └──────────► [Re-routed to Main Queue]
```

### Key DLQ & Retry Capabilities:
1. **Dedicated DLX Topic Exchange (`ecommerce_dlx`)**: Captures all unprocessable messages and routes them to isolated `<queueName>_dlq` queues.
2. **Exponential Backoff Delays**: Retries transient consumer errors with bounded exponential backoff ($1\text{s} \to 2\text{s} \to 4\text{s}$) using RabbitMQ `x-message-ttl` and dead-lettering.
3. **Queue Unblocking**: Failing messages are scheduled in transient delay queues and acknowledged on the primary queue, ensuring healthy messages behind them are never blocked.
4. **Failure Audit Metadata**: Failed messages routed to DLQ are stamped with headers:
   - `x-retry-count`: Total attempts (e.g. `3`).
   - `x-original-queue`: Originating consumer queue name.
   - `x-error-message`: Captured exception string.
   - `x-error-stack`: Full trace for post-mortem debugging.
   - `x-dead-lettered-at`: ISO timestamp when message was parked in DLQ.

---

## 🔒 Two-Phase Inventory Reservation & Concurrency Control

To prevent overselling in high-concurrency environments (such as flash sales), stock is managed via a **Two-Phase Reservation Pattern**:

```text
Physical Stock: [ quantity = 10, reservedQuantity = 0 ]
                           │
                 1. ORDER_CREATED (Qty = 2)
                           ▼
          Atomic Check & Increment:
          (quantity - reservedQuantity >= 2)
                           │
                           ▼
Physical Stock: [ quantity = 10, reservedQuantity = 2 ]
Reservation Doc: [ status = "RESERVED", quantity = 2 ]
                           │
             ┌─────────────┴─────────────┐
     [Payment Successful]        [Payment Failed / Cancelled]
             │                                   │
             ▼                                   ▼
2a. ORDER_CONFIRMED                 2b. Compensation (Release)
  - quantity: 10 -> 8                 - reservedQuantity: 2 -> 0
  - reservedQuantity: 2 -> 0          - Reservation status:
  - Reservation status:                 "RELEASED" / "CANCELLED"
    "CONFIRMED"
```

### 1. Atomic Database Concurrency Query
Stock is held atomically without distributed locks using MongoDB `$expr`:

```javascript
await Inventory.findOneAndUpdate(
  {
    productId,
    $expr: {
      $gte: [{ $subtract: ["$quantity", "$reservedQuantity"] }, quantity],
    },
  },
  {
    $inc: { reservedQuantity: quantity },
  },
  { new: true },
);
```

### 2. Idempotency Protection
A compound unique index on the `Reservation` collection guarantees idempotency against duplicate RabbitMQ messages:

```javascript
reservationSchema.index(
  { orderId: 1, productId: 1 },
  { unique: true, name: "unique_order_product_reservation" }
);
```

### 3. Multi-Item Compensation Rollback
If an order contains multiple items (e.g., Product A and Product B) and Product B has insufficient stock, the Inventory Service automatically releases Product A's hold before emitting `INVENTORY_FAILED`.

---

## 🔐 Security, Authentication & RBAC

```text
Client Request ──► [Authorization: Bearer <JWT>]
                          │
                          ▼
                  API Gateway Hook
          - Strips client x-user-* headers
          - Verifies JWT with SECRET_TOKEN
                          │
              ┌───────────┴───────────┐
         [Token Valid]           [Token Invalid / Expired]
              │                               │
              ▼                               ▼
     Inject Identity Headers:            Return 401 Unauthorized
     - x-user-id: user.id
     - x-user-role: user.role
     - x-user-email: user.email
     - Authorization: Bearer <token>
              │
              ▼
     Proxy to Microservice
```

### Role-Based Access Control (RBAC) Matrix

| Feature / Action | Customer | Vendor | Admin |
| :--- | :---: | :---: | :---: |
| Browse Product Catalog & Search | ✅ | ✅ | ✅ |
| Manage Shopping Cart | ✅ | ✅ | ✅ |
| Place Orders & Process Payment | ✅ | ✅ | ✅ |
| Create / Update Vendor Products | ❌ | ✅ | ✅ |
| Delete Products from Catalog | ❌ | ❌ | ✅ |
| Initialize Stock / Warehouse Adjustments | ❌ | ❌ | ✅ |
| Inspect All User Reservations & Orders | ❌ | ❌ | ✅ |

---

## 📦 Microservice Deep-Dive (Schemas & Endpoints)

### 1. API Gateway (Port 5014)

Central reverse proxy built on Express 5. Receives incoming client requests, verifies authentication headers locally, sanitizes headers to prevent client spoofing, and proxies requests to downstream microservices.

#### Routing Configuration

| Route Prefix | Target Service | Path Forwarding Prefix | Authentication |
| :--- | :--- | :---: | :--- |
| `/api/v1/auth/*` | `http://auth-service:5011` | `""` | Public (`signup`, `signin`) / 🔒 (`profile`, `user/*`) |
| `/api/v1/products/*` | `http://product-service:5009` | `""` | Public (`GET`) / 🔒 Vendor/Admin (`POST`, `PATCH`, `DELETE`) |
| `/api/v1/cart/*` | `http://cart-service:5010` | `""` | 🔒 Protected |
| `/api/v1/orders/*` | `http://order-service:5012` | `""` | 🔒 Protected |
| `/api/v1/coupons/*` | `http://order-service:5012` | `"/coupons"` | 🔒 Protected (Admin creates coupons) |
| `/api/v1/payment/*` | `http://payment-service:5013` | `""` | Public (`/config`, `/webhook*`) / 🔒 Checkout & Refunds |
| `/api/v1/inventory/*` | `http://inventory-service:5016` | `"/inventory"` | Public (`GET`) / 🔒 Admin/Vendor (`POST`, `PATCH`) |
| `/api/v1/reservations/*` | `http://inventory-service:5016` | `"/reservations"` | 🔒 Protected |
| `/api/v1/notifications/*` | `http://notification-service:5015` | `""` | 🔒 Protected |
| `/api/v1/reviews/*` | `http://review-service:5017` | `""` | Public (`GET /product/*`) / 🔒 Create, Vote, Delete |
| `/api/v1/ai/*` | `http://ai-service:5018` | `""` | Public (`agent/chat`, `support/policy/search`, `health`) / 🔒 (`support/chat`, `sessions`, Admin `audit-logs`) |
| `/api/v1/returns/*`, `/api/v1/refunds/*` | `http://refund-service:5019` | `""` | 🔒 Protected (Admin for `review-queue`, `approve`, `reject`, `inspect`, `refund`) |

---

### 2. Auth Service (Port 5011)

Manages user identity, bcrypt password hashing (10 salt rounds), and JWT generation/validation.

#### Mongoose Schema: `User`
```javascript
{
  userName: { type: String },
  email:    { type: String, required: true, unique: true, index: true },
  password: { type: String, required: true },
  role:     { type: String, required: true, enum: ['customer', 'admin', 'vendor'], default: 'customer' }
}
```

#### API Endpoints
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `POST` | `/api/v1/signup` | Public | Register a `customer` or `vendor` user (self-signup as `admin` is blocked with `403`) | `201 Created` |
| `POST` | `/api/v1/signin` (`/login`) | Public | Authenticate user and receive JWT | `200 OK` |
| `GET` | `/api/v1/profile` | Token | Fetch authenticated user claims | `200 OK` / `401` |
| `GET` | `/api/v1/isAuthenticated` | Token | Verify token authenticity and claims | `200 OK` / `401` |
| `PATCH` | `/api/v1/user/:id` | Owner / Admin | Update user profile (allowlisted fields only) | `200 OK` |
| `DELETE` | `/api/v1/user/:id` | Owner / Admin | Delete user account | `200 OK` |

---

### 3. Product Service (Port 5009)

Manages the product catalog, categorizations, pricing, and full-text search.

#### Mongoose Schema: `Product`
```javascript
{
  name:        { type: String, required: true, unique: true, trim: true, index: true },
  description: { type: String, required: true, trim: true },
  price:       { type: Number, required: true, min: 0 },
  category:    { type: String, required: true, index: true },
  brand:       { type: String, trim: true },
  images:      [{ type: String }],
  rating:           { type: Number, default: 0, min: 0, max: 5 },
  numReviews:       { type: Number, default: 0 },
  isReturnable:     { type: Boolean, default: true },
  returnWindowDays: { type: Number, default: 7, min: 0 },
  finalSale:        { type: Boolean, default: false }
}
// Indexes: { name: "text", description: "text" }
```

#### API Endpoints
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `GET` | `/api/v1/` | Public | Search, sort, paginate, and filter catalog | `200 OK` |
| `GET` | `/api/v1/:id` | Public | Fetch product by ID | `200 OK` |
| `POST` | `/api/v1/` | Admin, Vendor | Create a new product | `201 Created` |
| `PATCH` | `/api/v1/:id` | Admin, Vendor | Update product details | `200 OK` |
| `DELETE` | `/api/v1/:id` | Admin | Delete product from catalog | `200 OK` |

---

### 4. Cart Service (Port 5010)

Maintains per-user shopping carts and computes itemized order values.

#### Mongoose Schema: `Cart`
```javascript
{
  userId:     { type: String, required: true, unique: true, index: true },
  items: [{
    productId: { type: String, required: true },
    name:      { type: String },
    image:     { type: String },
    quantity:  { type: Number, required: true, min: 1, default: 1 },
    price:     { type: Number, required: true }
  }],
  totalPrice: { type: Number, required: true, default: 0 }
}
```

#### API Endpoints
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `GET` | `/api/v1/` | Customer | Fetch current user's active cart | `200 OK` |
| `POST` | `/api/v1/` | Customer | Add item to cart (`productId`, `quantity`) | `200 OK` |
| `PATCH` | `/api/v1/:productId` | Customer | Update item quantity | `200 OK` |
| `DELETE` | `/api/v1/:productId` | Customer | Remove specific item from cart | `200 OK` |
| `DELETE` | `/api/v1/` | Customer | Manually clear cart | `200 OK` |

---

### 5. Order Service (Port 5012)

Central orchestrator for order placement, state lifecycle management, and coordination with Inventory and Payment services.

#### Mongoose Schema: `Order`
```javascript
{
  userId:          { type: String, required: true, index: true },
  orderNumber:     { type: String, unique: true },
  items: [{
    productId:     { type: mongoose.Schema.Types.ObjectId, required: true },
    name:          { type: String },
    quantity:      { type: Number, required: true, min: 1 },
    price:         { type: Number, required: true }
  }],
  totalAmount:     { type: Number, required: true },
  orderStatus:     {
    type: String,
    enum: ["PENDING", "READY_FOR_PAYMENT", "CONFIRMED", "CANCELLED", "DELIVERED"],
    default: "PENDING",
    index: true
  },
  paymentStatus:   { type: String, enum: ["PENDING", "SUCCESS", "FAILED"], default: "PENDING" },
  transactionId:   { type: String },
  deliveryAddress: { type: String, required: true }
}
```

#### API Endpoints
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `POST` | `/api/v1/` | Customer | Place order from current user cart | `201 Created` |
| `GET` | `/api/v1/` | Customer | Get all orders for the current user | `200 OK` |
| `GET` | `/api/v1/:id` | Customer | Get order details by ID | `200 OK` |
| `POST` | `/api/v1/:id/cancel` | Customer | Cancel an order and release holds | `200 OK` |

---

### 6. Inventory Service (Port 5016)

Controls warehouse stock levels, tracks 2-phase reservations, and handles compensatory rollbacks.

#### Mongoose Schemas

##### A. `Inventory`
```javascript
{
  productId:        { type: String, required: true, unique: true, index: true },
  quantity:         { type: Number, required: true, min: 0, default: 0 },
  reservedQuantity: { type: Number, required: true, min: 0, default: 0 }
}
```

##### B. `Reservation`
```javascript
{
  productId: { type: String, required: true, index: true },
  orderId:   { type: String, required: true, index: true },
  userId:    { type: String, required: true, index: true },
  quantity:  { type: Number, required: true, min: 1 },
  status:    { type: String, enum: ["RESERVED", "CONFIRMED", "RELEASED", "CANCELLED"], default: "RESERVED", index: true }
}
// Compound Unique Index: { orderId: 1, productId: 1 }
```

#### API Endpoints

##### Inventory Routes (`/api/v1/inventory`)
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `POST` | `/api/v1/inventory` | Admin | Initialize stock for a product | `201 Created` |
| `GET` | `/api/v1/inventory/:productId` | Public / Admin | Check real-time stock levels | `200 OK` |
| `PATCH` | `/api/v1/inventory/:productId/stock` | Admin | Increase warehouse physical stock | `200 OK` |
| `POST` | `/api/v1/inventory/:productId/reserve` | Internal | Test reserving stock manually | `200 OK` |
| `POST` | `/api/v1/inventory/:productId/release` | Internal | Test releasing stock manually | `200 OK` |
| `POST` | `/api/v1/inventory/:productId/confirm` | Internal | Test confirming stock manually | `200 OK` |

##### Reservation Routes (`/api/v1/reservations`)
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `POST` | `/api/v1/reservations` | Internal | Create explicit reservation | `201 Created` |
| `GET` | `/api/v1/reservations/:reservationId` | Customer / Admin | Get reservation by ID | `200 OK` |
| `GET` | `/api/v1/reservations/order/:orderId` | Customer / Admin | Fetch reservation by Order ID | `200 OK` |
| `GET` | `/api/v1/reservations/user/:userId` | Customer / Admin | Fetch reservations for a user | `200 OK` |
| `POST` | `/api/v1/reservations/:reservationId/confirm` | Internal | Confirm reservation | `200 OK` |
| `POST` | `/api/v1/reservations/:reservationId/release` | Internal | Release reservation | `200 OK` |
| `POST` | `/api/v1/reservations/:reservationId/cancel` | Internal | Cancel reservation | `200 OK` |

---

### 7. Payment Service (Port 5013)

Validates order status with Order Service, processes payments, records transaction audit logs, and emits `PAYMENT_SUCCESS`.

#### Mongoose Schema: `Payment`
```javascript
{
  orderId:       { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
  userId:        { type: String, required: true },
  amount:        { type: Number, required: true },
  paymentMethod: { type: String, enum: ["CARD", "UPI", "NETBANKING", "COD"], required: true },
  status:        { type: String, enum: ["PENDING", "SUCCESS", "FAILED"], default: "PENDING" },
  transactionId: { type: String }
}
```

#### API Endpoints
| Method | Endpoint | Auth | Description | Status Code |
| :--- | :--- | :---: | :--- | :---: |
| `POST` | `/api/v1/` | Customer | Authorize payment for a `READY_FOR_PAYMENT` order | `200 OK` |
| `GET` | `/api/v1/:id` | Customer | Get payment audit record | `200 OK` |

---

## 🧪 End-to-End Testing Walkthrough with cURL

Follow this complete step-by-step sequence through the API Gateway (`http://localhost:5014`) to verify the full distributed workflow.

### 1. Register & Authenticate User
```bash
# 1. Sign up vendor user (vendor role can create catalog/stock and test customer cart/orders; self-admin signup is blocked for security)
curl -X POST http://localhost:5014/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Krishu Vendor",
    "email": "vendor@ecommerce.com",
    "password": "Password123!",
    "role": "vendor"
  }'

# 2. Sign in to obtain JWT
TOKEN=$(curl -s -X POST http://localhost:5014/api/v1/auth/signin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "vendor@ecommerce.com",
    "password": "Password123!"
  }' | jq -r '.data.token')

echo "JWT Token: $TOKEN"
```

### 2. Create Product (Product Service)
```bash
PRODUCT_ID=$(curl -s -X POST http://localhost:5014/api/v1/products \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Sony WH-1000XM5 Wireless Headphones",
    "description": "Premium noise-canceling headphones with 30hr battery life",
    "price": 399.99,
    "category": "Electronics",
    "brand": "Sony",
    "images": ["https://images.example.com/sony-xm5.jpg"]
  }' | jq -r '.data._id')

echo "Product ID: $PRODUCT_ID"
```

### 3. Initialize Warehouse Stock (Inventory Service)
```bash
curl -X POST http://localhost:5014/api/v1/inventory \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{
    \"productId\": \"$PRODUCT_ID\",
    \"quantity\": 100
  }"
```

### 4. Add Product to Cart (Cart Service)
```bash
curl -X POST http://localhost:5014/api/v1/cart \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{
    \"productId\": \"$PRODUCT_ID\",
    \"quantity\": 2
  }"
```

### 5. Place Order (Order Service ➔ RabbitMQ `ORDER_CREATED`)
```bash
ORDER_ID=$(curl -s -X POST http://localhost:5014/api/v1/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "deliveryAddress": "221B Baker Street, London, NW1 6XE"
  }' | jq -r '.data._id')

echo "Order ID: $ORDER_ID"

# Wait for Inventory Service to consume ORDER_CREATED and reserve stock
sleep 1

# Check Order Status -> Transitions to "READY_FOR_PAYMENT"
curl -s -X GET "http://localhost:5014/api/v1/orders/$ORDER_ID" \
  -H "Authorization: Bearer $TOKEN" | jq '.data.orderStatus'
```

### 6. Process Payment (Payment Service ➔ `PAYMENT_SUCCESS` ➔ `ORDER_CONFIRMED`)
```bash
# Authorize payment
curl -X POST http://localhost:5014/api/v1/payment \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{
    \"orderId\": \"$ORDER_ID\",
    \"paymentMethod\": \"CARD\"
  }"

# Wait for Order Service, Inventory Service, and Cart Service to process ORDER_CONFIRMED
sleep 1

# 1. Verify Order is now CONFIRMED
curl -s -X GET "http://localhost:5014/api/v1/orders/$ORDER_ID" \
  -H "Authorization: Bearer $TOKEN" | jq '.data.orderStatus'

# 2. Verify Cart was automatically cleared by event consumer
curl -s -X GET http://localhost:5014/api/v1/cart \
  -H "Authorization: Bearer $TOKEN" | jq '.data'

# 3. Verify Stock was permanently deducted (100 -> 98)
curl -s -X GET "http://localhost:5014/api/v1/inventory/$PRODUCT_ID" \
  -H "Authorization: Bearer $TOKEN" | jq '.data'
```

---

## 🐳 Docker & Container Orchestration

The entire microservice ecosystem, along with MongoDB databases and the RabbitMQ message broker, is orchestrated using Docker Compose.

```bash
# 1. Clone repository with all service submodules
git clone --recurse-submodules https://github.com/krishu2814/Ecommerce-Website.git
cd Ecommerce-Website

# 2A. Start all microservices with MongoDB Atlas (.env files)
docker compose up -d --build

# 2B. Or start completely locally with bundled MongoDB container (14 containers, zero external DB dependency)
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build

# 3. View real-time aggregated logs
docker compose -f docker-compose.yml -f docker-compose.local.yml logs -f

# 4. Check status and health of all containers
docker compose -f docker-compose.yml -f docker-compose.local.yml ps

# 5. Stop and tear down containers
docker compose -f docker-compose.yml -f docker-compose.local.yml down
```

### Startup Coordination & Health Checks
- **RabbitMQ**: Runs health checks via `rabbitmq-diagnostics -q ping`.
- **Domain Services**: (`cart-service`, `order-service`, `payment-service`, `inventory-service`) wait for RabbitMQ health (`condition: service_healthy`).
- **API Gateway**: Starts after all 6 domain microservices are initialized.

---

## ⚙️ Environment Variables Reference

| Variable Name | Required By Services | Description | Default / Example Value |
| :--- | :--- | :--- | :--- |
| `PORT` | All Services | HTTP listening port | `5014`, `5011`, `5009`, `5010`, `5012`, `5016`, `5013` |
| `MONGO_URL` | Auth, Product, Cart, Order, Inventory, Payment | MongoDB connection URI | `mongodb://localhost:27017/ecommerce_order` |
| `SECRET_TOKEN` | Auth, API Gateway, Cart, Order, Inventory, Payment | Secret key for JWT signing & verification | `super_secret_jwt_key_32_chars` |
| `EXPIRES_IN` | Auth Service | JWT validity duration | `1d`, `7d` |
| `RABBITMQ_URL` | Cart, Order, Inventory, Payment | AMQP connection string | `amqp://rabbitmq:5672` |
| `EXCHANGE_NAME` | Cart, Order, Inventory, Payment | Topic exchange name | `ecommerce_events` |
| `AUTH_SERVICE_URL` | API Gateway | Base URL for Auth Service | `http://auth-service:5011` |
| `PRODUCT_SERVICE_URL` | API Gateway, Cart, Order, Inventory | Base URL for Product Service | `http://product-service:5009` |
| `CART_SERVICE_URL` | API Gateway, Order | Base URL for Cart Service | `http://cart-service:5010` |
| `ORDER_SERVICE_URL` | API Gateway, Payment, Inventory | Base URL for Order Service | `http://order-service:5012` |
| `PAYMENT_SERVICE_URL` | API Gateway | Base URL for Payment Service | `http://payment-service:5013` |
| `INVENTORY_SERVICE_URL` | API Gateway | Base URL for Inventory Service | `http://inventory-service:5016` |
| `REDIS_URL` | API Gateway, Product Service | Redis connection URI | `redis://localhost:6379`, `redis://redis:6379` |

---

## ⚡ Redis Distributed Caching & Gateway Rate Limiting

### 1. Product Catalog Cache-Aside Engine
To achieve sub-millisecond catalog reads and offload database pressure from MongoDB:
- **`GET /api/v1/products/:id`**: Cached in Redis under key `product:${id}` with a **1-hour TTL (3600s)**.
- **`GET /api/v1/products` (Catalog Query/Filter)**: Cached in Redis under deterministic query hash `products:list:${hash}` with a **5-minute TTL (300s)**.
- **Event-Driven Cache Invalidation**:
  - `POST /products`: Automatically purges `products:list:*` using non-blocking Redis `SCAN`.
  - `PATCH /products/:id`: Invalidates `product:${id}` and all `products:list:*` cache entries.
  - `DELETE /products/:id`: Evicts `product:${id}` and `products:list:*` caches.
- **Observability**: Responses include standard `X-Cache: HIT` or `X-Cache: MISS` headers.

### 2. Tiered Sliding-Window Rate Limiting at API Gateway
Implemented via an atomic Redis pipeline (`INCR` + `EXPIRE` / `TTL`) to protect downstream microservices:
- **Auth Endpoint (`/api/v1/auth/*`)**: Strict limit of **15 requests/minute** per IP (prevents credential stuffing and brute-force attacks).
- **Checkout & Orders (`/api/v1/orders`, `/api/v1/payment`)**: Limit of **30 requests/minute** per authenticated user / IP (prevents duplicate rapid order placement & card-testing bots).
- **General Traffic (Default)**: Limit of **100 requests/minute** per client across all other routes.
- **Standards-Compliant Headers**: Returns `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` on HTTP `429 Too Many Requests`.
- **Fail-Open Strategy**: If Redis is momentarily unreachable, the gateway logs a warning and gracefully passes traffic through to prevent catastrophic cascading outages.

---

## 🔎 Distributed Tracing & Correlation IDs (`x-correlation-id`)

Every user action across synchronous HTTP REST endpoints and asynchronous RabbitMQ event pipelines is stitched together using a single **Correlation ID**:

```text
[Client / Frontend]
        │
        │ HTTP Request (Optional: `X-Correlation-ID: custom_trace` or auto-generated `corr_<uuid>`)
        ▼
┌─────────────────────────────────────────────────────────────┐
│                    API GATEWAY (:5014)                      │
│  - Middleware generates or captures `x-correlation-id`      │
│  - Logs: `[corr_abc123] Incoming POST /api/v1/orders`       │
│  - Injects `x-correlation-id` into Axios downstream headers  │
│  - Returns `X-Correlation-ID: corr_abc123` to client        │
└───────────────┬─────────────────────────────┬───────────────┘
                │                             │
                │ HTTP (`x-correlation-id`)   │ HTTP (`x-correlation-id`)
                ▼                             ▼
┌───────────────────────────────┐ ┌───────────────────────────┐
│     PRODUCT SERVICE (:5009)   │ │    ORDER SERVICE (:5012)  │
│ - Sets `req.correlationId`    │ │ - Sets `req.correlationId`│
│ - Logs: `[corr_abc123] ...`   │ │ - Emits `ORDER_CREATED`   │
└───────────────────────────────┘ └─────────────┬─────────────┘
                                                │
                                                │ AMQP publish with:
                                                │  • `properties.correlationId`
                                                │  • `headers['x-correlation-id']`
                                                │  • `payload.correlationId`
                                                ▼
                                  ┌───────────────────────────┐
                                  │      RABBITMQ BROKER      │
                                  │ `ecommerce_events` Topic  │
                                  └─────────────┬─────────────┘
                                                │
                                                │ AMQP delivery with headers
                                                ▼
                                  ┌───────────────────────────┐
                                  │  INVENTORY SERVICE (:5016)│
                                  │ - Extracts `correlationId`│
                                  │ - Logs: `[corr_abc123] ...│
                                  │ - Preserves ID in retries │
                                  │   and DLQ headers         │
                                  └───────────────────────────┘
```

- **Instant 1-Second RCA**: Query any entire transaction across all containers with `docker compose logs | grep "<correlation-id>"`.
- **AMQP & DLQ Trace Preservation**: Correlation IDs survive multi-stage retries and Dead Letter Queue parking for full audit tracking.

---

## 🔔 Notification Microservice (8th Service)

The **Notification Service** (`services/Notification-Service`, Port `5015`) operates asynchronously as an event-driven notification hub:

```text
                                  ┌───────────────────────────┐
                                  │      RABBITMQ BROKER      │
                                  │  `ecommerce_events` Topic │
                                  └─────────────┬─────────────┘
                                                │
                 ┌──────────────────────────────┼──────────────────────────────┐
                 │ `ORDER_CONFIRMED`            │ `ORDER_CANCELLED`            │ `PAYMENT_FAILED`
                 ▼                              ▼                              ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                              NOTIFICATION SERVICE (Port 5015)                               │
│                                                                                             │
│  ► Resilient Event Consumers (`notification_order_confirmed_queue`, etc.)                   │
│    • Stamped with `x-correlation-id` tracing headers                                        │
│    • 3-stage exponential backoff delay queues (1s ➔ 2s ➔ 4s)                                │
│    • Dedicated Dead Letter Queue (`*_dlq`) via `ecommerce_dlx`                              │
│                                                                                             │
│  ► Template Compilation & Transporter                                                       │
│    • Dispatches responsive HTML transactional emails with item breakdowns & address info    │
│    • Dispatches instant decline/cancellation alerts with refund details                     │
│                                                                                             │
│  ► Audit & User Notification Inbox                                                          │
│    • Persists delivery status (`SENT`, `FAILED`) in MongoDB (`ecommerce_notification`)     │
│    • REST endpoint: `GET /api/v1/notifications/my-notifications` (via Gateway :5014)        │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Order Confirmation Email**: Triggered by `ORDER_CONFIRMED`, dispatches styled HTML order receipt with order items, pricing, and shipping address.
- **Order Cancellation & Payment Decline Alerts**: Triggered by `ORDER_CANCELLED` and `PAYMENT_FAILED`, alerts customer immediately with failure rationale and retry guidance.
- **Notification Inbox API**: Authenticated users can retrieve their personal notification stream via `GET /api/v1/notifications/my-notifications`.

---

## 🔄 Return & Refund Service (RMA - 11th Microservice)

The **Refund Service** ([Refund-Service](https://github.com/krishu2814/Refund-Service.git), Port `5019`) implements complete automated Return Merchandise Authorization (RMA) workflows, quality inspection branching, shipping label generation, and payment gateway refund processing.

```text
                                  ┌───────────────────────────┐
                                  │      RABBITMQ BROKER      │
                                  │  `ecommerce_events` Topic │
                                  └─────────────┬─────────────┘
                                                │
                 ┌──────────────────────────────┼──────────────────────────────┐
                 │ `RETURN_REQUESTED`           │ `RETURN_INSPECTED`           │ `REFUND_PROCESSED`
                 ▼                              ▼                              ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│                                REFUND & RMA SERVICE (Port 5019)                             │
│                                                                                             │
│  ► Return Lifecycle State Machine:                                                          │
│    `RETURN_REQUESTED` ➔ `PICKUP_SCHEDULED` ➔ `ITEM_INSPECTED` ➔ `REFUND_PROCESSED`          │
│    (or `REJECTED` if item fails warehouse quality check)                                    │
│                                                                                             │
│  ► Automated Return Shipping Labels:                                                        │
│    • Generates unique commercial tracking numbers (`RET-TRK-...`) and barcode IDs           │
│    • Downloadable & printable label metadata: `GET /api/v1/returns/:id/shipping-label`       │
│                                                                                             │
│  ► Multi-Gateway Refund Engine (`payment-gateway.js`):                                      │
│    • Supports Full and Partial Refund calculations with double-refund guards                 │
│    • Integrates with Stripe, Razorpay, and Mock Payment Gateways                            │
│    • Generates verifiable transaction IDs (`REF_TXN_...`)                                   │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

### RMA Endpoints Reference:
* `POST /api/v1/returns`: Submit new return request with item selection, reason, and pickup address.
* `POST /api/v1/returns/agent-evaluate`: Internal/authenticated policy-engine evaluation endpoint used by the Support & Refund Agent (ignores client-supplied amounts/currency/userId).
* `GET /api/v1/returns/review-queue` *(Admin only)*: Fetch escalated refund tickets awaiting human review (`PENDING_HUMAN_REVIEW`).
* `POST /api/v1/returns/:id/approve` *(Admin only)*: Approve escalated ticket (full or partial) and execute idempotent gateway refund.
* `POST /api/v1/returns/:id/reject` *(Admin only)*: Reject escalated ticket and emit `REFUND_DENIED`.
* `GET /api/v1/returns/my-returns`: Retrieve list of return requests created by the authenticated user.
* `GET /api/v1/returns/order/:orderId`: Retrieve returns for an order (owner or admin only).
* `GET /api/v1/returns/all` *(Admin only)*: Retrieve all return records.
* `GET /api/v1/returns/:id`: Fetch complete return status and audit timeline by return ID (owner or admin only).
* `POST /api/v1/returns/:id/pickup`: Schedule courier pickup date, time slot, and carrier partner.
* `POST /api/v1/returns/:id/inspect` *(Admin only)*: Warehouse inspection desk (marks `ITEM_INSPECTED` or `REJECTED`).
* `POST /api/v1/returns/:id/refund` *(Admin only)*: Execute full/partial refund via payment gateway (fail-closed, idempotent).
* `GET /api/v1/returns/:id/shipping-label`: Retrieve printable return shipping label.

---

## 🛡️ Policy-Grounded Support & Refund Agent (RAG + Deterministic Guardrails + HITL)

An extension of **`AI-Service` (`:5018`)** and **`Refund-Service` (`:5019`)** that separates **probabilistic reasoning (LLM + RAG)** from **deterministic policy enforcement (backend code)** so an AI agent can never hallucinate refunds, waive business rules, or access another customer's data.

```text
Customer (React Modal: Support & Refunds)
   │ POST /api/v1/ai/support/chat (Bearer JWT)
   ▼
API Gateway (:5014) ──► Strips spoofed x-user-* & x-internal-service-key headers
   │
   ▼
AI-Service (:5018) — SupportRefundAgent
   ├── 1. PolicyRAG (hybrid BM25 + char-ngram cosine + RRF, v2026.1, 9 sections)
   ├── 2. Read-only tool verification (Order-Service, Payment-Service, Refund-Service)
   ├── 3. Citation verifier — strips any unretrieved / hallucinated [POL-RET-XXX] IDs
   ├── 4. Constrained write tool: submitRefundDecisionRequest (no amount/currency/userId)
   └── 5. PII redaction + AgentDecisionLog audit trail (keyed by X-Correlation-ID)
   │
   ▼ POST /api/v1/agent-evaluate (Idempotency-Key + Bearer JWT)
Refund-Service (:5019) — RefundPolicyEngine (Defense-in-Depth)
   ├── Verifies ownership, orderStatus === DELIVERED, deliveredAt <= 7d (server clock)
   ├── Computes authoritative refundable amount (Order prices + coupon proration - prior returns)
   ├── Checks currency match (INR), strict < ₹500 cap, returnability/finalSale, COD, velocity (< 3/30d)
   ├── Fails safe to ESCALATED_TO_HUMAN on Product/Payment outage or gateway error
   │
   ├──► AUTO_APPROVED      ──► Idempotent gateway refund ──► REFUND_PROCESSED (Inventory restocks non-damaged items)
   ├──► ESCALATED_TO_HUMAN ──► Admin Review Queue (HITL) ──► REFUND_ESCALATED
   └──► DENIED             ──► Rejected with rule trace  ──► REFUND_DENIED
                                                               │
                                         RabbitMQ Consumers ───┘
                             Order-Service • Payment-Service • Inventory-Service • Notification-Service
```

### Support Agent Endpoints:
* `POST /api/v1/ai/support/chat` *(Auth required)*: Run the policy-grounded Support & Refund Agent loop.
* `GET /api/v1/ai/support/policy/search?q=...` *(Public)*: Inspect hybrid RAG policy retrieval results & citations.
* `GET /api/v1/ai/support/audit-logs` *(Admin only)*: Query persisted `AgentDecisionLog` traces.
* `GET /api/v1/metrics` *(on AI-Service `:5018` & Refund-Service `:5019`)*: Prometheus-format counters (`support_agent_requests_total`, `support_agent_stripped_citations_total`, `refund_policy_decisions_total`, `refund_gateway_failures_total`).

### Evaluation Scorecard & Verification:
Run the standalone eval harness, test suite, and live Docker smoke test:
```bash
node evals/run-support-eval.js
npm test
npm --prefix client run build
node scripts/smoke-test-support-agent.js   # after: docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build
```

| Metric | Result | Target |
| :--- | :---: | :---: |
| Deterministic Policy Engine Accuracy | `20/20` | `20/20` |
| Guardrail Block Rate | `100.0%` | `100.0%` |
| False Auto-Approval Rate | `0` | `0` |
| Policy RAG Recall@3 (`POL-RET-001`–`POL-RET-009`) | `100.0% (9/9)` | `>= 90%` |
| Hallucinated Citation Stripping (`POL-FAKE-999`) | `PASS` | `PASS` |
| End-to-End Agent Cases (coupon, injection, IDOR, PII) | `4/4` | `4/4` |
| Full Repository Unit & Security Test Suite | `126/126` (`63 suites / 16 files`) | `100%` |
| Live Docker Compose Smoke Test | `9/9 passed` | `9/9` |

---

## 💻 React 19 + Vite Modern Frontend Storefront (`client/`)

A responsive Single Page Application built with **React 19, Vite, and accessible native `<dialog>` / CSS Custom Property theming** connecting through the **API Gateway** (`http://localhost:5014/api/v1`).

```text
┌─────────────────────────────────────────────────────────────┐
│                 React + Vite Frontend (SPA)                 │
│  (Catalog, Support Studio, Cart, Checkout, Orders, Ops UI)  │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTP / JSON (Axios)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 API Gateway (Port 5014)                     │
│    (JWT Verification, Anti-Spoofing, Rate Limiting, CORS)   │
└──────┬──────┬──────┬──────┬──────┬──────┬──────┬──────┬─────┘
       │      │      │      │      │      │      │      │
     Auth   Product Cart  Order Payment Invent. Review  AI/RMA
     :5011  :5009   :5010 :5012 :5013   :5016  :5017   :5018/:5019
```

### 🌟 Key Frontend Features:
1. **Carbon Noir & Warm Alabaster Themes**: High-contrast dark (`#090a0e` + Electric Mint `#1fe39b` + Signal Coral `#ff5e3a`) and light (`#f5f3ed` + Forest Emerald + Vermilion) themes with `Space Grotesk` / `JetBrains Mono` typography and native `<dialog>` drawers/modals.
2. **Policy-Grounded Support & Policy Studio (`#/support-studio`)**: Interactive Support Agent workspace with starter scenarios, clickable policy citations (`POL-RET-*`), deterministic guardrail evaluator (`POST /returns/agent-evaluate`), and public Hybrid RAG Rulebook search.
3. **Interactive Product Catalog (`₹` INR)**: Bento hero, live search, category pills, rating filters, **"Fast-Track Refund (< ₹500)"** toggle & card badges, Final Sale policy indicators, and live warehouse stock checks.
4. **Live Notification Drawer & Shopping Bag**: Header bell inbox synced with `Notification-Service` (`GET /notifications/my-notifications`), slide-over bag drawer, coupon validation (`SAVE20`), and INR GST/shipping math.
5. **Multi-Step Checkout & Saga Simulation**: Address validation, Stripe / Razorpay UPI / NetBanking / COD flows, and **Saga Failure Demo Toggle** for live rollback compensation.
6. **Real-Time Orders & RMA Returns Portal**: 4-stage tracking stepper, 7-day refund eligibility hints, Policy Guardrail vs Courier RMA request workflows, pickup scheduler, and printable shipping labels.
7. **AI Copilot Side Drawer**: Switch between **Support & Refunds** and **Shopping Agent**, view tool-call reasoning & rule checklists, and load/delete persisted chat sessions.
8. **Admin Ops & Governance Console (`#/dashboard`)**: HITL Escalation Review Queue (`approve` / `reject`), searchable **PII-Redacted AI Decision Audit Logs table (`GET /ai/support/audit-logs`)**, live Warehouse RMA Inspection Desk, Product Publisher, and Coupon Creator.

### 🚀 Running the Frontend:
```bash
# In the project root:
npm run client

# Or directly in client directory:
cd client && npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** (or `http://localhost:3001` if port `3000` is busy) in your browser!

---

## 🔮 Production Roadmap & Distributed Patterns

- [x] **Choreographed Saga Failure Handling & Automated Rollbacks**: `PAYMENT_FAILED` triggers automatic `releaseReservationsByOrderId()` in Inventory and transitions Order to `CANCELLED`.
- [x] **Reservation TTL Expiry & Compensation**: Background worker sweeps unfulfilled reservations (>15m), releases physical inventory, and emits `RESERVATION_EXPIRED` to cancel lingering orders.
- [x] **Dead Letter Queues (DLQ) & Exponential Backoff Retries**: Dedicated DLX topic exchange (`ecommerce_dlx`), isolated `${queueName}_dlq` parking, and multi-stage TTL delay queues (1s ➔ 2s ➔ 4s) with audit metadata headers.
- [x] **Redis Distributed Caching & Cache Invalidation**: Sub-millisecond catalog reads via Cache-Aside pattern, non-blocking `SCAN` invalidation on mutations, and `X-Cache` observability.
- [x] **API Rate Limiting**: Distributed sliding-window rate limiting at API Gateway (15 req/min auth, 30 req/min orders, 100 req/min general) using Redis.
- [x] **Distributed Tracing & Correlation IDs**: Propagate `x-correlation-id` through the API Gateway, HTTP headers, and RabbitMQ message properties for end-to-end request tracing.
- [x] **Notification Microservice (8th Service)**: Asynchronous transactional email/SMS dispatch with Nodemailer, HTML templating, DLQ protection, and user notification inbox.
- [x] **Review Microservice (9th Service)**: Customer review management, star ratings, verified purchase tags, helpfulness votes, and product review aggregations.
- [x] **AI Shopping Agent Service (10th Service)**: Multi-step ReAct agent using tool calling to search products, verify stock, and provide conversational shopping recommendations.
- [x] **Return & Refund RMA Microservice (11th Service)**: Complete return lifecycle state machine, shipping label generator, courier pickup scheduler, inspection desk, and fail-closed idempotent gateway refunds.
- [x] **Auth, Ownership (IDOR) & RBAC Hardening**: Owner/admin enforcement across Order, Payment, Refund, Product, Cart, Coupon, Review, and Notification services; timing-safe webhook & internal header validation; read-only tool allowlist on `/ai/tools/execute`.
- [x] **Closed Refund Saga & Non-Damaged Restock**: `Order-Service`, `Payment-Service` (with retry/DLQ), `Inventory-Service` (idempotent restock for non-damaged items), and `Notification-Service` consume refund events idempotently.
- [x] **Policy-Grounded Support & Refund Agent (RAG + Guardrails + HITL)**: Hybrid BM25/vector policy RAG with strict citation verification, deterministic `RefundPolicyEngine`, PII redaction, `AgentDecisionLog` audit trail, Prometheus `/metrics`, live Admin AI Escalation Queue UI, and automated eval harness (`100%` guardrail block rate, `0` false auto-approvals).
- [x] **Redesigned React 19 + Vite Storefront**: Carbon Noir / Warm Alabaster themes, `#/support-studio`, Notification Drawer, PII-redacted AI Audit Log table, Warehouse RMA Desk, and native `<dialog>` accessibility.
- [ ] **Full Stack Observability**: Wire Prometheus `/metrics` scraping into Grafana, OpenTelemetry, and Jaeger across all 11 services.
- [ ] **Kubernetes (K8s) Deployment**: Package services into Helm charts with Horizontal Pod Autoscaling (HPA) and Ingress routing.

---

## 👨‍💻 Author & License

**Krishu Kumar**  
Indian Institute of Information Technology (IIIT), Ranchi  
_Specializing in Backend Engineering, Distributed Systems, Microservices & Cloud Architecture_

- **GitHub**: [@krishu2814](https://github.com/krishu2814)
- **LinkedIn**: [Krishu Kumar](https://linkedin.com/in/krishu2814)
- **Email**: [krishukumarsingh06@gmail.com](mailto:krishukumarsingh06@gmail.com)

---

_This project is intended for educational, portfolio, and architecture experimentation purposes. Licensed under the [MIT License](LICENSE)._
