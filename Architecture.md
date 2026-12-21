# 🏗️ NexStore Microservices Architecture & Design Specification

An enterprise-grade, distributed e-commerce platform built with **Node.js, Express, MongoDB, RabbitMQ, Redis, and React (Vite)**, implementing **Domain-Driven Design (DDD)**, **Event-Driven Choreography**, **Distributed Saga Orchestration**, and a **Multi-Gateway Real Payment Engine (Stripe & Razorpay)**.

---

## 🏛️ High-Level System Topology

```mermaid
flowchart TB
    subgraph ClientLayer["Frontend & Client Layer"]
        ClientApp["React 19 + Vite Storefront (:3000)"]
        SupportStudio["Support & Policy Studio (#/support-studio)"]
        AISearch["AI Copilot Drawer (Shopping + Support Agents)"]
        CheckoutUI["Multi-Gateway Checkout (Stripe / Razorpay / COD)"]
        ClientApp --> SupportStudio
        ClientApp --> AISearch
        ClientApp --> CheckoutUI
    end

    subgraph GatewayLayer["API Gateway & Security Layer (:5014)"]
        Gateway["API Gateway Service"]
        RateLimiter["Redis Tiered Rate Limiter (15 - 100 req/min)"]
        JWTMiddleware["JWT Authentication & Claims Validation"]
        CorrTracker["Correlation ID (X-Correlation-ID)"]
        Gateway --> RateLimiter
        Gateway --> JWTMiddleware
        Gateway --> CorrTracker
    end

    ClientApp -->|HTTPS / REST| Gateway

    subgraph CoreServices["Domain Microservices"]
        AuthSvc["Auth Service (:5011)<br/>• JWT & bcrypt<br/>• User Profiles"]
        ProdSvc["Product Service (:5009)<br/>• Catalog & DummyJSON Bridge<br/>• Redis Cache"]
        CartSvc["Cart Service (:5010)<br/>• User Cart State<br/>• Auto-clear on Order"]
        OrderSvc["Order Service (:5012)<br/>• Order State Machine<br/>• Dynamic Coupons Engine"]
        PaySvc["Payment Service (:5013)<br/>• Multi-Gateway (Stripe / Razorpay / COD)<br/>• Idempotency & Webhooks"]
        InvSvc["Inventory Service (:5016)<br/>• 15-Min TTL Reservations<br/>• Atomic Deductions"]
        NotifSvc["Notification Service (:5015)<br/>• Async Email Dispatcher<br/>• DLQ Retry Handler"]
        RevSvc["Review Service (:5017)<br/>• Verified Buyer Reviews<br/>• Rating Aggregation"]
        RefSvc["Refund & RMA Service (:5019)<br/>• Automated 30-Day Returns<br/>• Instant PDF Shipping Labels"]
        AISvc["AI Service (:5018)<br/>• Multi-signal Semantic Reranking<br/>• Natural Language Parser"]
    end

    Gateway --> AuthSvc
    Gateway --> ProdSvc
    Gateway --> CartSvc
    Gateway --> OrderSvc
    Gateway --> PaySvc
    Gateway --> InvSvc
    Gateway --> NotifSvc
    Gateway --> RevSvc
    Gateway --> AISvc
    Gateway --> RefSvc

    subgraph Messaging["Event-Driven Message Broker (RabbitMQ)"]
        Exchange["Exchange: ecommerce_events (Topic / Direct)"]
        DLX["Dead Letter Exchange: ecommerce_dlx"]
        
        Q_Inv["order_inventory_queue"]
        Q_Order["order_payment_queue"]
        Q_Notif["notification_order_queue"]
        Q_Cart["cart_clear_queue"]
        
        Exchange --> Q_Inv
        Exchange --> Q_Order
        Exchange --> Q_Notif
        Exchange --> Q_Cart
        Exchange -.->|Failed Retries| DLX
    end

    OrderSvc -->|ORDER_CREATED| Exchange
    InvSvc -->|INVENTORY_RESERVED / FAILED| Exchange
    PaySvc -->|PAYMENT_SUCCESS / PAYMENT_FAILED| Exchange
    Exchange --> OrderSvc
    Exchange --> InvSvc
    Exchange --> CartSvc
    Exchange --> NotifSvc
```

---

## 💳 Multi-Gateway Payment Engine Architecture

The `Payment-Service` implements a **Strategy Pattern** across multiple industry-standard payment gateways with built-in idempotency protection and asynchronous webhook listeners:

```mermaid
flowchart LR
    subgraph Client["Checkout Client"]
        Select["User selects payment method"]
    end

    subgraph GatewayManager["Payment Gateway Manager & Strategy Factory"]
        Factory{"Gateway Factory"}
        Stripe["Stripe Gateway<br/>• PaymentIntents API<br/>• 3D-Secure 2.0<br/>• Webhook Signature Verification"]
        Razorpay["Razorpay Gateway<br/>• Orders API<br/>• UPI / QR / NetBanking<br/>• HMAC-SHA256 Verification"]
        COD["Cash on Delivery Gateway<br/>• Direct confirmation<br/>• Zero-online friction"]
    end

    subgraph Events["Event Bus"]
        RMQ_Success["PAYMENT_SUCCESS Event"]
        RMQ_Failed["PAYMENT_FAILED (Saga Rollback)"]
    end

    Select -->|Credit / Debit Card| Factory
    Select -->|UPI / NetBanking| Factory
    Select -->|Cash on Delivery| Factory

    Factory --> Stripe
    Factory --> Razorpay
    Factory --> COD

    Stripe -->|Succeeded| RMQ_Success
    Stripe -->|Declined / Error| RMQ_Failed
    Razorpay -->|HMAC Valid| RMQ_Success
    Razorpay -->|HMAC Invalid| RMQ_Failed
    COD -->|Confirmed| RMQ_Success
```

### Key Gateway Capabilities
1. **Stripe Integration**:
   - Creates `PaymentIntent` via `stripe.paymentIntents.create` with amount converted to smallest currency units.
   - Public webhook endpoint `/api/v1/payment/webhook/stripe` verifying `stripe.webhooks.constructEvent` with `STRIPE_WEBHOOK_SECRET`.
   - Sandbox/Mock fallback for seamless evaluation without active keys.
2. **Razorpay Integration**:
   - Creates order via `razorpay.orders.create` with smallest currency unit (paise).
   - Validates cryptographic HMAC-SHA256 signature (`order_id + '|' + payment_id`).
   - Webhook verification via `x-razorpay-signature`.
3. **Cash on Delivery (COD)**:
   - Instant transaction generation (`COD_<timestamp>_<orderId>`) with direct `PAYMENT_SUCCESS` broadcast.
4. **Idempotency Protection**:
   - `idempotencyKey` index on Payment records guarantees no duplicate charges during network retries.

---

## 🔄 Distributed Saga Choreography: Order Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant OrderSvc as Order Service (:5012)
    participant InvSvc as Inventory Service (:5016)
    participant PaySvc as Payment Service (:5013)
    participant RMQ as RabbitMQ (ecommerce_events)
    participant CartSvc as Cart Service (:5010)
    participant NotifSvc as Notification Service (:5015)

    Note over Customer,NotifSvc: Step 1: Order Placement & Inventory Reservation
    Customer->>OrderSvc: POST /api/v1/orders (Place Order)
    OrderSvc->>OrderSvc: Save Order (status: PENDING)
    OrderSvc->>RMQ: Publish ORDER_CREATED
    RMQ->>InvSvc: Consume ORDER_CREATED
    InvSvc->>InvSvc: Reserve items (15-min TTL window)
    InvSvc->>RMQ: Publish INVENTORY_RESERVED
    RMQ->>OrderSvc: Update order status -> READY_FOR_PAYMENT

    Note over Customer,NotifSvc: Step 2: Payment Execution (Stripe / Razorpay / COD)
    Customer->>PaySvc: POST /api/v1/payment/create-intent
    PaySvc-->>Customer: Return client_secret / order_id
    Customer->>PaySvc: POST /api/v1/payment/verify (or Webhook)

    alt Payment Succeeded (Happy Path)
        PaySvc->>PaySvc: Mark Payment SUCCESS
        PaySvc->>RMQ: Publish PAYMENT_SUCCESS
        par Saga Success Broadcast
            RMQ->>OrderSvc: Update orderStatus: CONFIRMED, paymentStatus: SUCCESS
            RMQ->>InvSvc: Finalize stock deduction (Deduct Available & Reserved)
            RMQ->>CartSvc: Clear user shopping cart
            RMQ->>NotifSvc: Send Order Confirmation & Invoice Email
        end
        OrderSvc-->>Customer: Order Confirmed
    else Payment Failed / Cancelled (Compensating Transaction)
        PaySvc->>PaySvc: Mark Payment FAILED
        PaySvc->>RMQ: Publish PAYMENT_FAILED
        par Saga Rollback Compensation
            RMQ->>OrderSvc: Update orderStatus: CANCELLED, paymentStatus: FAILED
            RMQ->>InvSvc: Release reserved stock back to available pool
            RMQ->>NotifSvc: Send Payment Declined Alert
        end
        OrderSvc-->>Customer: Order Cancelled / Rollback Complete
    end
```

---

## 📊 Microservices Port & Responsibility Matrix

| Microservice | Port | Database / Storage | Key Responsibilities |
| :--- | :---: | :---: | :--- |
| **API Gateway** | `5014` | Redis (Rate Limiter) | Request routing, JWT claims verification, Tiered rate limiting, Correlation ID propagation, Public webhook bypass |
| **Auth Service** | `5011` | MongoDB (`ecommerce_auth`) | User registration, bcrypt password hashing, JWT creation & token refresh |
| **Product Service** | `5009` | MongoDB + Redis | Product catalog, Category filtering, Live DummyJSON proxying & local caching |
| **Cart Service** | `5010` | MongoDB (`ecommerce_cart`) | Shopping cart management, quantity adjustments, auto-clearing upon `ORDER_CONFIRMED` |
| **Order Service** | `5012` | MongoDB (`ecommerce_order`) | Order state machine (`PENDING` ➔ `READY_FOR_PAYMENT` ➔ `CONFIRMED` ➔ `CANCELLED`), Coupon code discounts |
| **Payment Service** | `5013` | MongoDB (`ecommerce_payment`) | **Multi-Gateway Engine (Stripe, Razorpay, COD)**, Cryptographic Webhook signatures, Idempotency keys, Saga event emission |
| **Inventory Service** | `5016` | MongoDB (`ecommerce_inventory`) | Concurrency-safe stock management, 15-minute TTL reservation hold, Atomic stock commits & rollbacks |
| **Notification Service** | `5015` | MongoDB (`ecommerce_notification`) | Asynchronous event listener, Email dispatch, Dead Letter Queue (DLQ) retry mechanism |
| **Review & Rating Service** | `5017` | MongoDB (`ecommerce_review`) | Verified buyer reviews, 5-star ratings, aggregate product ratings |
| **Refund & RMA Service** | `5019` | MongoDB (`ecommerce_refund`) | Deterministic `RefundPolicyEngine` (`< ₹500`, `<= 7d` auto-refund), HITL review queue (`approve`/`reject`), fail-closed idempotent refunds, RBAC & internal-key auth, PDF shipping label metadata |
| **AI Service** | `5018` | MongoDB (`ecommerce_ai`) | `ShoppingAgent` (ReAct catalog tools), `SupportRefundAgent` (hybrid policy RAG + citation verifier + PII redactor + `AgentDecisionLog`), read-only `/tools/execute` allowlist |

---

## 🛡️ Policy-Grounded Support & Refund Agent Architecture

The platform extends `AI-Service` (`:5018`) and `Refund-Service` (`:5019`) with a production-safe autonomous refund architecture that enforces strict separation between **probabilistic LLM reasoning** and **deterministic backend policy enforcement**:

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Gateway as API Gateway (:5014)
    participant AISvc as AI-Service (:5018)
    participant RAG as PolicyRAG (v2026.1)
    participant RefSvc as Refund-Service (:5019)
    participant Core as Order / Payment / Product Services
    participant RMQ as RabbitMQ (ecommerce_events)
    actor Admin

    Customer->>Gateway: POST /api/v1/ai/support/chat (JWT)
    Gateway->>AISvc: Strip spoofed headers & forward JWT + X-Correlation-ID
    AISvc->>RAG: searchPolicy(query) [BM25 + char-ngram cosine + RRF]
    RAG-->>AISvc: Policy chunks (POL-RET-001..009)
    AISvc->>Core: Read-only checks (Order, Payment, Returns) via user JWT
    AISvc->>AISvc: verifyCitations() — strip unretrieved [POL-*] IDs
    AISvc->>RefSvc: POST /api/v1/agent-evaluate (no amount/currency/userId)
    RefSvc->>Core: Fetch authoritative Order, Payment, Product metadata
    RefSvc->>RefSvc: RefundPolicyEngine.evaluate() (pure deterministic rules)

    alt AUTO_APPROVED (all rules pass: INR, < ₹500, <= 7d, prepaid, clear reason)
        RefSvc->>RefSvc: Fail-closed idempotent PaymentGateway refund
        RefSvc->>RMQ: Publish REFUND_PROCESSED
        RMQ-->>Core: Update Order, Payment (REFUNDED) & Notification email
    else ESCALATED_TO_HUMAN (>= ₹500, > 7d, COD, outage, velocity cap, ambiguous)
        RefSvc->>RefSvc: Persist PENDING_HUMAN_REVIEW + AI summary + citations + rule trace
        RefSvc->>RMQ: Publish REFUND_ESCALATED
        Admin->>RefSvc: GET /review-queue → POST /:id/approve or /:id/reject
    else DENIED (wrong owner, cancelled, > 30d, finalSale / non-returnable)
        RefSvc->>RMQ: Publish REFUND_DENIED
    end

    AISvc->>AISvc: redactPII() & persist AgentDecisionLog
    AISvc-->>Customer: Decision + verified policy citations + rule trace
```

### Deterministic Guardrails Matrix (`refund-policy-engine.js`)

| Rule | Failure Severity | Policy Ref | Enforcement Detail |
| :--- | :---: | :---: | :--- |
| `OWNERSHIP_VERIFIED` | `DENY` | `POL-RET-001` | `order.userId === authenticatedUserId` |
| `ORDER_ELIGIBLE_STATUS` | `DENY` / `ESCALATE` | `POL-RET-001` | Requires `DELIVERED`; `CONFIRMED` escalates; `CANCELLED`/`PENDING` denies |
| `PAYMENT_SETTLED` / `COD` | `DENY` / `ESCALATE` | `POL-RET-001`, `POL-RET-006` | Prepaid `SUCCESS`/`PARTIALLY_REFUNDED` required; `COD` or outage escalates |
| `DELIVERY_TIMESTAMP_PRESENT` | `ESCALATE` | `POL-RET-001` | Requires server-recorded `deliveredAt` (never guesses from `createdAt`) |
| `WITHIN_AUTO_WINDOW` / `MAX` | `ESCALATE` / `DENY` | `POL-RET-001`, `POL-RET-005` | `<= 7d` auto, `8–30d` escalate, `> 30d` deny |
| `PRODUCT_RETURNABLE` | `DENY` / `ESCALATE` | `POL-RET-004` | Checks `isReturnable`, `finalSale`, non-returnable categories; outage escalates |
| `CURRENCY_MATCH` | `ESCALATE` | `POL-RET-002` | Ensures order currency matches threshold currency (`INR`) |
| `AMOUNT_WITHIN_AUTO_LIMIT` | `ESCALATE` | `POL-RET-001`, `POL-RET-002` | Authoritative prorated amount must be strictly `< ₹500` |
| `VELOCITY_LIMIT_OK` | `ESCALATE` | `POL-RET-008` | Fewer than 3 autonomous refunds per user in trailing 30 days |
| `UNAMBIGUOUS_ELIGIBLE_REASON` | `ESCALATE` | `POL-RET-003`, `POL-RET-009` | Clear defect/damage/wrong/missing claims only; prompt-injection/dispute language escalates |

### Automated Verification (`evals/run-support-eval.js`)
- Policy Engine Accuracy: `20/20` (`100.0%` guardrail block rate, `0` false auto-approvals)
- Hybrid Policy RAG Recall@3: `100.0% (9/9)` with deterministic hallucinated-citation stripping (`PASS`)
- End-to-End Agent Cases (coupon proration, prompt injection, IDOR, PII redaction): `4/4`
- Root Test Suite: `126/126` passing across 63 suites / 16 test files

---

## ⚡ Resilience & Reliability Patterns

1. **Correlation Tracking**:
   - Every HTTP request receives an `X-Correlation-ID` header (e.g. `web-1787742...`) at the API Gateway and is propagated across all inter-service REST calls and RabbitMQ event headers for end-to-end distributed tracing.
2. **Dead Letter Exchange (DLX)**:
   - Failed RabbitMQ messages are routed to `ecommerce_dlx` with exponential backoff before triggering dead-letter alerts.
3. **Idempotency Guarantee**:
   - Payments and Orders enforce unique composite indexes (`orderId`, `idempotencyKey`) preventing duplicate charges on retry bursts.
4. **Graceful Sandbox Simulation**:
   - The platform dynamically detects presence of live third-party keys (`STRIPE_SECRET_KEY`, `RAZORPAY_KEY_ID`); in their absence, verified mock engines simulate 100% of real API contracts without throwing runtime errors.
