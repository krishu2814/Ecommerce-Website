const { describe, it } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

const ReturnService = require('../services/Refund-Service/src/service/return-service');
const refundAuth = require('../services/Refund-Service/src/middleware/authentication');
const { requireRole: refundRequireRole } = refundAuth;
const { handleRefundProcessed } = require('../services/Payment-Service/src/consumer/payment-consumer');
const ToolExecutor = require('../services/AI-Service/src/tools/tool-executor');
const AIController = require('../services/AI-Service/src/controller/ai-controller');
const OrderService = require('../services/Order-Service/src/service/order-service');
const OrderController = require('../services/Order-Service/src/controller/order-controller');
const PaymentController = require('../services/Payment-Service/src/controller/payment-controller');
const NotificationController = require('../services/Notification-Service/src/controller/notification-controller');
const { SECRET_TOKEN } = require('../services/Refund-Service/src/config/serverConfig');

describe('Phase 1 Security & Bugfix Verification Suite', () => {
  describe('Refund-Service: Authoritative pricing, fail-closed & duplicate guards', () => {
    it('fails closed when Order-Service cannot be reached instead of trusting payload price/status', async () => {
      const svc = new ReturnService({
        orderClient: {
          getOrder: async () => {
            throw new Error('Order Service is unavailable');
          },
        },
        returnRepository: {
          getReturnsByOrderId: async () => [],
          createReturn: async () => {
            throw new Error('Should never create return when order fetch fails');
          },
        },
        eventPublisher: async () => {},
      });

      await assert.rejects(
        () =>
          svc.createReturnRequest(
            'user_1',
            {
              orderId: 'ord_1',
              orderStatus: 'CONFIRMED',
              paymentStatus: 'SUCCESS',
              originalAmount: 1,
              items: [{ productId: 'p1', name: 'Spoofed', price: 1, quantity: 1 }],
              reason: 'damaged',
            },
            'Bearer tok'
          ),
        /Order Service is unavailable/
      );
    });

    it('derives refund amount from Order-Service price with coupon proration (ignores spoofed client price)', async () => {
      let createdDoc = null;
      const published = [];
      const svc = new ReturnService({
        orderClient: {
          getOrder: async () => ({
            _id: 'ord_coupon',
            userId: 'user_1',
            orderStatus: 'DELIVERED',
            paymentStatus: 'SUCCESS',
            currency: 'INR',
            originalAmount: 1000,
            totalAmount: 800, // 20% coupon discount
            items: [{ productId: 'p1', name: 'Cable', price: 500, quantity: 2 }],
          }),
        },
        returnRepository: {
          getReturnsByOrderId: async () => [],
          createReturn: async (payload) => {
            createdDoc = {
              _id: 'ret_new',
              ...payload,
              save: async function () {
                return this;
              },
            };
            return createdDoc;
          },
        },
        eventPublisher: async (key, payload) => published.push({ key, payload }),
      });

      const result = await svc.createReturnRequest(
        'user_1',
        {
          orderId: 'ord_coupon',
          items: [{ productId: 'p1', price: 99999, quantity: 1 }],
          reason: 'Defective item',
        },
        'Bearer tok'
      );

      // 1 * 500 * (800 / 1000) = 400 INR
      assert.strictEqual(result.originalAmount, 400);
      assert.strictEqual(result.items[0].price, 500);
      assert.strictEqual(result.currency, 'INR');
      assert.strictEqual(published[0].key, 'RETURN_REQUESTED');
      assert.strictEqual(published[0].payload.originalAmount, 400);
    });

    it('blocks duplicate returns exceeding ordered quantity', async () => {
      const svc = new ReturnService({
        orderClient: {
          getOrder: async () => ({
            _id: 'ord_dup',
            userId: 'user_1',
            orderStatus: 'DELIVERED',
            paymentStatus: 'SUCCESS',
            totalAmount: 300,
            items: [{ productId: 'p1', name: 'Mouse', price: 300, quantity: 1 }],
          }),
        },
        returnRepository: {
          getReturnsByOrderId: async () => [
            { status: 'RETURN_REQUESTED', originalAmount: 300, items: [{ productId: 'p1', quantity: 1 }] },
          ],
        },
        eventPublisher: async () => {},
      });

      await assert.rejects(
        () =>
          svc.createReturnRequest(
            'user_1',
            { orderId: 'ord_dup', items: [{ productId: 'p1', quantity: 1 }], reason: 'broken' },
            'Bearer tok'
          ),
        /exceeds remaining returnable quantity/
      );
    });

    it('enforces idempotency on processRefund via idempotencyKey', async () => {
      const existing = { _id: 'ret_done', status: 'REFUND_PROCESSED', refundTransactionId: 'REF_IDEM_1' };
      let gatewayCalls = 0;
      const svc = new ReturnService({
        returnRepository: {
          getReturnByIdempotencyKey: async (key) => (key === 'idem_abc' ? existing : null),
        },
        paymentGateway: {
          processRefund: async () => {
            gatewayCalls++;
          },
        },
        eventPublisher: async () => {},
      });

      const res = await svc.processRefund('ret_done', { idempotencyKey: 'idem_abc' });
      assert.strictEqual(res.refundTransactionId, 'REF_IDEM_1');
      assert.strictEqual(gatewayCalls, 0);
    });

    it('rejects spoofed x-user-id headers without valid internal key', () => {
      const req = { headers: { 'x-user-id': 'admin_1', 'x-user-role': 'admin' } };
      let statusCode = null;
      let nextCalled = false;
      const res = {
        status: (code) => {
          statusCode = code;
          return { json: () => {} };
        },
      };
      refundAuth(req, res, () => {
        nextCalled = true;
      });
      assert.strictEqual(statusCode, 401);
      assert.strictEqual(nextCalled, false);
    });

    it('accepts valid signed JWT and enforces requireRole("admin")', () => {
      const token = jwt.sign({ id: 'cust_1', role: 'customer', email: 'c@test.com' }, SECRET_TOKEN);
      const req = { headers: { authorization: `Bearer ${token}` } };
      let authNext = false;
      refundAuth(req, { status: () => ({ json: () => {} }) }, () => {
        authNext = true;
      });
      assert.strictEqual(authNext, true);
      assert.strictEqual(req.user.id, 'cust_1');

      let roleStatus = null;
      let roleNext = false;
      refundRequireRole('admin')(
        req,
        {
          status: (code) => {
            roleStatus = code;
            return { json: () => {} };
          },
        },
        () => {
          roleNext = true;
        }
      );
      assert.strictEqual(roleStatus, 403);
      assert.strictEqual(roleNext, false);
    });
  });

  describe('Order-Service, Payment-Service & Notification-Service ownership checks', () => {
    it('blocks non-owner customer from reading another user order via OrderController', async () => {
      const ctrl = new OrderController();
      ctrl.orderService = {
        getOrderById: async () => {
          const err = new Error('Unauthorized: You do not have permission to view this order');
          err.statusCode = 403;
          throw err;
        },
      };
      let passedErr = null;
      await ctrl.getOrderById(
        { params: { id: 'ord_99' }, user: { id: 'user_attacker', role: 'customer' } },
        {},
        (err) => {
          passedErr = err;
        }
      );
      assert.strictEqual(passedErr.statusCode, 403);
    });

    it('enforces order ownership inside OrderService.getOrderById', async () => {
      const svc = new OrderService();
      svc.orderRepository = {
        getOrderById: async () => ({ _id: 'ord_1', userId: 'owner_1', orderStatus: 'DELIVERED' }),
      };

      await assert.rejects(
        () => svc.getOrderById('ord_1', { userId: 'attacker_2', role: 'customer' }),
        /do not have permission/
      );

      const allowedOwner = await svc.getOrderById('ord_1', { userId: 'owner_1', role: 'customer' });
      assert.strictEqual(allowedOwner._id, 'ord_1');

      const allowedAdmin = await svc.getOrderById('ord_1', { userId: 'admin_1', role: 'admin' });
      assert.strictEqual(allowedAdmin._id, 'ord_1');
    });

    it('blocks non-owner customer from reading another user payment', async () => {
      const ctrl = new PaymentController();
      ctrl.paymentService = {
        getPaymentByOrderId: async () => ({ _id: 'pay_1', orderId: 'ord_1', userId: 'owner_1' }),
        getPaymentDetails: async () => ({ _id: 'pay_1', orderId: 'ord_1', userId: 'owner_1' }),
      };
      let err1 = null;
      await ctrl.getPaymentByOrderId(
        { params: { orderId: 'ord_1' }, user: { id: 'attacker_2', role: 'customer' } },
        {},
        (err) => (err1 = err)
      );
      assert.strictEqual(err1.statusCode, 403);

      let err2 = null;
      await ctrl.getPaymentDetails(
        { params: { id: 'pay_1' }, user: { id: 'attacker_2', role: 'customer' } },
        {},
        (err) => (err2 = err)
      );
      assert.strictEqual(err2.statusCode, 403);
    });

    it('blocks non-owner customer from reading another user notification', async () => {
      const ctrl = new NotificationController();
      ctrl.notificationService = {
        getNotificationById: async () => ({ _id: 'n_1', userId: 'owner_1' }),
      };
      let err = null;
      await ctrl.getNotificationById(
        { params: { id: 'n_1' }, user: { id: 'attacker_2', role: 'customer' } },
        {},
        (e) => (err = e)
      );
      assert.strictEqual(err.statusCode, 403);
    });
  });

  describe('Payment-Service: Idempotent REFUND_PROCESSED consumer', () => {
    it('updates payment status to REFUNDED on full refund and deduplicates redeliveries', async () => {
      let paymentState = {
        _id: 'pay_1',
        orderId: 'ord_1',
        amount: 450,
        refundedAmount: 0,
        status: 'SUCCESS',
        processedRefundIds: [],
      };
      const fakeRepo = {
        getPaymentByOrderId: async () => paymentState,
        updatePayment: async (_id, patch) => {
          paymentState = { ...paymentState, ...patch };
          return paymentState;
        },
      };

      await handleRefundProcessed(
        { returnId: 'ret_1', orderId: 'ord_1', refundAmount: 450, refundTransactionId: 'REF_1' },
        fakeRepo
      );
      assert.strictEqual(paymentState.status, 'REFUNDED');
      assert.strictEqual(paymentState.refundedAmount, 450);

      // Replay same event — must not double-count
      await handleRefundProcessed(
        { returnId: 'ret_1', orderId: 'ord_1', refundAmount: 450, refundTransactionId: 'REF_1' },
        fakeRepo
      );
      assert.strictEqual(paymentState.refundedAmount, 450);
    });
  });

  describe('AI-Service: Auth guards on tools', () => {
    it('requires auth token in ToolExecutor.getPaymentDetails', async () => {
      const executor = new ToolExecutor();
      const res = await executor.getPaymentDetails({ paymentId: 'pay_1' }, {});
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.status, 'UNAUTHORIZED');
    });

    it('rejects non-allowlisted tools on POST /tools/execute', async () => {
      const ctrl = new AIController();
      let err = null;
      await ctrl.executeTool(
        { body: { toolName: 'processRefund', args: {} }, headers: {}, user: { id: 'u1' } },
        {},
        (e) => (err = e)
      );
      assert.strictEqual(err.statusCode, 403);
    });
  });
});
