const { describe, it } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

const PaymentController = require('../services/Payment-Service/src/controller/payment-controller');
const StripeGateway = require('../services/Payment-Service/src/gateways/stripe-gateway');
const RazorpayGateway = require('../services/Payment-Service/src/gateways/razorpay-gateway');
const attachUser = require('../services/Product-Service/src/utils/User-Role');
const RoleAuthorization = require('../services/Product-Service/src/middleware/Role-Authorize');
const CouponService = require('../services/Order-Service/src/service/coupon-service');
const CartService = require('../services/Cart-Service/src/service/cart-service');

describe('Webhook, Product Auth & Coupon/Cart Hardening Suite', () => {
  it('forwards rawBody buffer from PaymentController.handleWebhook', async () => {
    const ctrl = new PaymentController();
    let capturedRaw = null;
    ctrl.paymentService = {
      handleWebhook: async (_gw, raw) => {
        capturedRaw = raw;
        return { received: true };
      },
    };
    const rawBuf = Buffer.from('{"type":"payment_intent.succeeded"}', 'utf8');
    let statusCode = null;
    await ctrl.handleWebhook(
      {
        params: { gateway: 'stripe' },
        headers: { 'stripe-signature': 't=1,v1=abc' },
        rawBody: rawBuf,
        body: { type: 'payment_intent.succeeded' },
      },
      {
        status: (c) => {
          statusCode = c;
          return { json: () => {} };
        },
      },
      () => {}
    );
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(Buffer.isBuffer(capturedRaw), true);
    assert.strictEqual(capturedRaw, rawBuf);
  });

  it('fails closed on Stripe webhook when configured without webhookSecret', () => {
    const gw = new StripeGateway();
    gw.isConfigured = true;
    gw.webhookSecret = '';
    assert.throws(
      () => gw.verifyWebhookSignature(Buffer.from('{}'), 'sig'),
      /webhook secret is not configured/
    );
  });

  it('verifies Razorpay Buffer webhook timing-safely and fails closed when unconfigured secret', () => {
    const gw = new RazorpayGateway();
    gw.isConfigured = true;
    gw.keySecret = 'rzp_secret_123';
    gw.webhookSecret = '';
    assert.throws(
      () => gw.verifyWebhookSignature(Buffer.from('{}'), 'sig'),
      /webhook secret is not configured/
    );

    gw.webhookSecret = 'whsec_test_secret';
    const rawPayload = Buffer.from('{"event":"payment.captured"}', 'utf8');
    const validSig = crypto
      .createHmac('sha256', gw.webhookSecret)
      .update(rawPayload)
      .digest('hex');

    const parsed = gw.verifyWebhookSignature(rawPayload, validSig);
    assert.strictEqual(parsed.event, 'payment.captured');

    assert.throws(
      () => gw.verifyWebhookSignature(rawPayload, '0'.repeat(validSig.length)),
      /signature verification failed/
    );

    const sigCheckFail = gw.verifyPaymentSignature({
      razorpayOrderId: 'order_1',
      razorpayPaymentId: 'pay_1',
      razorpaySignature: '0'.repeat(64),
    });
    assert.strictEqual(sigCheckFail.isValid, false);
  });

  it('rejects forged x-user-role headers in Product-Service attachUser + RoleAuthorization', () => {
    const req = { headers: { 'x-user-id': 'hacker', 'x-user-role': 'admin' } };
    attachUser(req, {}, () => {});
    assert.strictEqual(req.user, null);

    let statusCode = null;
    let nextCalled = false;
    RoleAuthorization('admin')(
      req,
      {
        status: (c) => {
          statusCode = c;
          return { json: () => {} };
        },
      },
      () => {
        nextCalled = true;
      }
    );
    assert.strictEqual(statusCode, 401);
    assert.strictEqual(nextCalled, false);
  });

  it('validates coupon percentage and numeric bounds in CouponService', async () => {
    const svc = new CouponService();
    svc.couponRepository = { getCouponByCode: async () => null };

    await assert.rejects(
      () =>
        svc.createCoupon({
          code: 'BAD200',
          discountType: 'PERCENTAGE',
          discountValue: 200,
          validUntil: new Date(Date.now() + 86400000),
        }),
      /cannot exceed 100/
    );

    await assert.rejects(
      () =>
        svc.createCoupon({
          code: 'NEG10',
          discountType: 'FLAT',
          discountValue: -10,
          validUntil: new Date(Date.now() + 86400000),
        }),
      /positive number/
    );
  });

  it('rejects forged client item price in CartService when ALLOW_CLIENT_ITEM_FALLBACK is false', async () => {
    const svc = new CartService();
    svc.getProductDetails = async () => null;
    await assert.rejects(
      () =>
        svc.addToCart('user_1', { productId: 'fake_p1', name: 'TV', price: 0.01, quantity: 1 }, 'tok'),
      /Product does not exist/
    );
  });
});
