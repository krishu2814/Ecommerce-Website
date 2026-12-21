const { describe, it } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const NotificationService = require("../services/Notification-Service/src/service/notification-service");
const { SSEHub } = require("../services/Notification-Service/src/utils/sse-hub");
const GatewayController = require("../services/ApiGateway-Service/src/controller/gateway-controller");

describe("Real-Time Back-in-Stock Alerts (SSE + RabbitMQ)", () => {
  it("emits INVENTORY_RESTOCKED when InventoryService.increaseStock raises available stock from 0 to >0, and skips if already >0", async () => {
    const invSvcUrl = pathToFileURL(
      path.join(__dirname, "../services/Inventory-Service/src/service/inventory-service.js")
    ).href;
    const { default: InventoryService } = await import(invSvcUrl);

    const emitted = [];
    const prodId = "507f1f77bcf86cd799439011";
    let currentQty = 0;

    const svc = new InventoryService({
      inventoryRepository: {
        getInventoryByProductId: async () => ({
          _id: "inv_1",
          productId: prodId,
          quantity: currentQty,
          reservedQuantity: 0,
        }),
        increaseStock: async (id, qty) => {
          currentQty += qty;
          return {
            _id: "inv_1",
            productId: id,
            quantity: currentQty,
            reservedQuantity: 0,
          };
        },
      },
      publishFn: async (routingKey, payload) => {
        emitted.push({ routingKey, payload });
      },
    });

    // 0 -> 5 triggers INVENTORY_RESTOCKED
    await svc.increaseStock(prodId, 5, { correlationId: "corr_restock_1" });
    assert.strictEqual(emitted.length, 1);
    assert.strictEqual(emitted[0].routingKey, "INVENTORY_RESTOCKED");
    assert.strictEqual(emitted[0].payload.previousAvailable, 0);
    assert.strictEqual(emitted[0].payload.newAvailable, 5);
    assert.strictEqual(emitted[0].payload.source, "MANUAL_STOCK_INCREASE");

    // 5 -> 10 stays >0 so does NOT re-emit
    await svc.increaseStock(prodId, 5, { correlationId: "corr_restock_2" });
    assert.strictEqual(emitted.length, 1);
  });

  it("emits INVENTORY_RESTOCKED from non-damaged refund restock when stock was exhausted", async () => {
    const consumerUrl = pathToFileURL(
      path.join(__dirname, "../services/Inventory-Service/src/consumer/refund-processed-consumer.js")
    ).href;
    const { processRefundRestockEvent } = await import(consumerUrl);

    const emitted = [];
    const prodId = "507f1f77bcf86cd799439012";
    const result = await processRefundRestockEvent(
      {
        event: "REFUND_PROCESSED",
        orderId: "ord_1",
        returnId: "ret_1",
        reasonCategory: "WRONG_ITEM",
        items: [{ productId: prodId, quantity: 2 }],
        correlationId: "corr_ref_1",
      },
      {
        getInventoryByProductId: async () => ({
          productId: prodId,
          quantity: 1,
          reservedQuantity: 1, // 0 available
        }),
        restockIfUnprocessed: async () => ({
          productId: prodId,
          quantity: 3,
          reservedQuantity: 1, // 2 available
        }),
      },
      async (routingKey, payload) => emitted.push({ routingKey, payload })
    );

    assert.strictEqual(result.restocked, 2);
    assert.strictEqual(result.emittedRestockEvents, 1);
    assert.strictEqual(emitted[0].routingKey, "INVENTORY_RESTOCKED");
    assert.strictEqual(emitted[0].payload.source, "REFUND_RESTOCK");
  });

  it("SSEHub manages per-user streams, emits SSE frames, and cleans up disconnected clients", () => {
    const hub = new SSEHub();
    const writes = [];
    const listeners = {};
    const mockRes = {
      writableEnded: false,
      write: (chunk) => writes.push(chunk),
      on: (evt, fn) => { listeners[evt] = fn; },
    };
    const mockReq = { on: () => {} };

    hub.subscribe("user_42", mockRes, mockReq);
    assert.strictEqual(hub.getConnectionCount("user_42"), 1);

    const sent = hub.publish("user_42", "notification", { _id: "n1", subject: "Back in stock" });
    assert.strictEqual(sent, 1);
    assert.ok(writes.some((w) => w.startsWith("event: connected\n")));
    assert.ok(writes.some((w) => w.includes("event: notification\ndata:") && w.includes("Back in stock")));

    listeners.close();
    assert.strictEqual(hub.getConnectionCount("user_42"), 0);
  });

  it("NotificationService.handleInventoryRestocked dispatches BACK_IN_STOCK notification, SSE push, and marks subscription NOTIFIED", async () => {
    const createdNotifs = [];
    const markedIds = [];
    const ssePublished = [];

    const notifSvc = new NotificationService({
      notificationRepository: {
        createNotification: async (doc) => {
          const rec = { _id: "notif_99", ...doc, createdAt: new Date().toISOString() };
          createdNotifs.push(rec);
          return rec;
        },
        updateNotificationStatus: async (id, status) => ({
          ...createdNotifs.find((n) => n._id === id),
          status,
        }),
      },
      restockSubscriptionRepository: {
        getActiveByProductId: async (pid) =>
          pid === "prod_abc"
            ? [
                {
                  _id: "sub_1",
                  userId: "user_99",
                  recipientEmail: "buyer@example.com",
                  productId: "prod_abc",
                  productName: "GaN Fast Charger",
                },
              ]
            : [],
        markNotified: async (id) => {
          markedIds.push(id);
          return { _id: id, status: "NOTIFIED" };
        },
      },
      sseHub: {
        publish: (userId, eventName, payload) => {
          ssePublished.push({ userId, eventName, payload });
          return 1;
        },
      },
      transporterFactory: async () => ({
        sendMail: async () => ({ messageId: "mock_1" }),
      }),
    });

    const outcome = await notifSvc.handleInventoryRestocked({
      event: "INVENTORY_RESTOCKED",
      productId: "prod_abc",
      newAvailable: 12,
      source: "MANUAL_STOCK_INCREASE",
      correlationId: "corr_live_1",
    });

    assert.strictEqual(outcome.notifiedCount, 1);
    assert.strictEqual(createdNotifs.length, 1);
    assert.strictEqual(createdNotifs[0].type, "BACK_IN_STOCK");
    assert.deepStrictEqual(markedIds, ["sub_1"]);
    assert.strictEqual(ssePublished.filter((e) => e.eventName === "notification").length, 1);
    assert.strictEqual(ssePublished.filter((e) => e.eventName === "restock").length, 1);
  });

  it("GatewayController streams text/event-stream responses cleanly via pipe", async () => {
    const controller = new GatewayController();
    let pipedTo = null;
    const headersSet = {};
    let flushed = false;
    let closeCb = null;
    let destroyed = false;

    controller.urlService = {
      forwardRequest: async () => ({
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "x-correlation-id": "corr_sse_1",
        },
        data: {
          pipe: (target) => { pipedTo = target; },
          destroy: () => { destroyed = true; },
        },
      }),
    };

    const req = {
      url: "/notifications/stream",
      headers: { accept: "text/event-stream" },
      correlationId: "corr_sse_1",
      on: (evt, fn) => {
        if (evt === "close") closeCb = fn;
      },
    };
    const res = {
      statusCode: 0,
      status(code) { this.statusCode = code; return this; },
      setHeader(k, v) { headersSet[k] = v; },
      flushHeaders() { flushed = true; },
    };

    await controller.routeRequest(req, res, "http://notification-service:5015");
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(headersSet["Content-Type"], "text/event-stream; charset=utf-8");
    assert.strictEqual(flushed, true);
    assert.strictEqual(pipedTo, res);
    closeCb();
    assert.strictEqual(destroyed, true);
  });
});
