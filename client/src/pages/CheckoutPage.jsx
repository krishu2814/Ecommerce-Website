import React, { useState, useEffect, useId } from 'react';
import {
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Truck,
  Lock,
  Building2,
  Smartphone,
  QrCode,
  Zap,
  Check,
  RefreshCw,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { formatCurrency } from '../utils/currency';

const CheckoutPage = ({ onBack, onOrderComplete }) => {
  const { cartItems, subtotal, discountAmount, estimatedTax, shipping, finalTotal, coupon, applyCoupon, clearCart } = useCart();
  const { user, isAuthenticated } = useAuth();
  const { addToast } = useToast();

  const fullNameId = useId();
  const emailId = useId();
  const streetId = useId();
  const cityId = useId();
  const zipId = useId();
  const cardNameId = useId();
  const cardNumId = useId();
  const cardExpId = useId();
  const cardCvcId = useId();
  const upiIdInput = useId();
  const simFailId = useId();

  const [shippingAddress, setShippingAddress] = useState({
    fullName: user?.name || 'Priya Sharma',
    email: user?.email || 'priya.sharma@example.com',
    street: '142 Residency Road, Ashok Nagar',
    city: 'Bengaluru',
    state: 'KA',
    zipCode: '560025',
    phone: '+91 98450 11223',
  });

  const [paymentMethod, setPaymentMethod] = useState('card');
  const [selectedGateway, setSelectedGateway] = useState('STRIPE');

  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('424');
  const [cardName, setCardName] = useState(user?.name || 'Priya Sharma');

  const [upiId, setUpiId] = useState('priya.sharma@okhdfcbank');
  const [showQrCode, setShowQrCode] = useState(false);
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  const [gatewayConfig, setGatewayConfig] = useState(null);
  const [activeCoupons, setActiveCoupons] = useState([]);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [orderResult, setOrderResult] = useState(null);

  useEffect(() => {
    api
      .get('/payment/config')
      .then((res) => {
        if (res.data?.data) setGatewayConfig(res.data.data);
      })
      .catch(() => {
        setGatewayConfig({
          stripe: { enabled: true, mode: 'SANDBOX' },
          razorpay: { enabled: true, mode: 'SANDBOX' },
          cod: { enabled: true, mode: 'STANDARD' },
        });
      });

    if (isAuthenticated) {
      api
        .get('/coupons')
        .then((res) => {
          setActiveCoupons(Array.isArray(res.data?.data) ? res.data.data : []);
        })
        .catch(() => {});
    }
  }, [isAuthenticated]);

  const handleAutofillStripe = () => {
    setPaymentMethod('card');
    setSelectedGateway('STRIPE');
    setCardNumber('4242 4242 4242 4242');
    setCardExpiry('12/28');
    setCardCvc('424');
    setCardName(shippingAddress.fullName || 'Priya Sharma');
    addToast('Stripe sandbox test card applied.', 'info');
  };

  const handleAutofillUpi = (suffix) => {
    const username = (shippingAddress.fullName || 'customer').toLowerCase().replace(/\s+/g, '.');
    setUpiId(`${username}@${suffix}`);
  };

  const handleCardNumberChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
    setCardNumber(raw.replace(/(\d{4})(?=\d)/g, '$1 '));
  };

  const handleExpiryChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
    setCardExpiry(raw.length >= 3 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw);
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      addToast('Your cart is empty.', 'warning');
      return;
    }

    setProcessing(true);

    try {
      const orderPayload = {
        items: cartItems.map((i) => ({
          productId: i.productId,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
        })),
        shippingAddress,
        couponCode: coupon?.code || null,
        totalAmount: finalTotal,
        paymentMethod: paymentMethod.toUpperCase(),
        simulateFailure,
      };

      let orderId = null;
      try {
        const orderRes = await api.post('/orders', orderPayload);
        orderId = orderRes.data?.data?._id || orderRes.data?.data?.orderId || null;
      } catch (err) {
        setProcessing(false);
        addToast(err?.response?.data?.message || 'Failed to place order. Ensure items exist in Product-Service.', 'error');
        return;
      }

      if (!orderId) {
        setProcessing(false);
        addToast('Order service did not return a valid order ID.', 'error');
        return;
      }

      const mappedGateway = paymentMethod === 'card' ? 'STRIPE' : paymentMethod === 'cod' ? 'COD' : 'RAZORPAY';
      const idempotencyKey = `idemp_${orderId}_${Date.now()}`;

      if (simulateFailure) {
        try {
          await api.post('/payment', {
            orderId,
            amount: finalTotal,
            paymentMethod: paymentMethod.toUpperCase(),
            preferredGateway: mappedGateway,
            simulateFailure: true,
            idempotencyKey,
          });
        } catch {
          // Expected failure
        }

        setTimeout(() => {
          setProcessing(false);
          addToast(
            'Payment declined! Distributed Saga rolled back: Inventory released & Order marked CANCELLED.',
            'error',
            6000
          );
        }, 800);
        return;
      }

      let paymentResult = null;
      let transactionId = `TXN_${mappedGateway}_${Date.now()}`;

      try {
        const intentRes = await api.post('/payment/create-intent', {
          orderId,
          amount: finalTotal,
          paymentMethod: paymentMethod.toUpperCase(),
          preferredGateway: mappedGateway,
          idempotencyKey,
        });

        if (intentRes.data?.data?.sessionDetails) {
          const session = intentRes.data.data.sessionDetails;
          if (mappedGateway === 'COD') {
            transactionId = session.transactionId || `COD_${Date.now()}`;
            paymentResult = { success: true, transactionId, gateway: 'COD' };
          } else {
            const verifyRes = await api.post('/payment/verify', {
              orderId,
              gateway: mappedGateway,
              paymentIntentId: session.paymentIntentId,
              razorpayOrderId: session.orderId,
              razorpayPaymentId: `pay_${Date.now()}`,
              razorpaySignature: 'sig_verified_mock_sandbox',
            });
            paymentResult = verifyRes.data?.data || { success: true };
            transactionId = verifyRes.data?.data?.transactionId || session.paymentIntentId || transactionId;
          }
        } else {
          const directRes = await api.post('/payment', {
            orderId,
            amount: finalTotal,
            paymentMethod: paymentMethod.toUpperCase(),
            preferredGateway: mappedGateway,
            idempotencyKey,
          });
          paymentResult = directRes.data?.data;
          transactionId = paymentResult?.transactionId || transactionId;
        }
      } catch (pErr) {
        setProcessing(false);
        addToast(pErr?.response?.data?.message || 'Payment verification failed. Your cart is preserved.', 'error');
        return;
      }

      if (paymentResult && paymentResult.success === false) {
        setProcessing(false);
        addToast(paymentResult.reason || 'Payment was declined.', 'error');
        return;
      }

      setProcessing(false);
      setOrderResult({
        orderId,
        transactionId,
        gateway: mappedGateway,
        paymentMethod: paymentMethod.toUpperCase(),
        totalAmount: finalTotal,
        itemsCount: cartItems.length,
        date: new Date().toLocaleDateString('en-IN'),
      });
      clearCart();
      addToast('Order confirmed & inventory reserved!', 'success');
    } catch (error) {
      setProcessing(false);
      addToast(error.message || 'Checkout could not be processed.', 'error');
    }
  };

  if (orderResult) {
    return (
      <section className="surface-elevated" style={{ maxWidth: '620px', margin: '36px auto', padding: '36px', textAlign: 'center' }}>
        <div
          style={{
            width: '72px',
            height: '72px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--success-bg)',
            border: '2px solid var(--success)',
            color: 'var(--success)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
          }}
        >
          <CheckCircle2 size={38} aria-hidden="true" />
        </div>

        <h1 style={{ fontSize: '1.75rem', marginBottom: '8px' }}>Order Confirmed</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '22px' }}>
          Payment verified and RabbitMQ emitted <code className="mono">ORDER_CONFIRMED</code> with idempotent transaction tracking.
        </p>

        <div className="surface-card" style={{ padding: '18px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px', fontSize: '0.88rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>
            <span style={{ color: 'var(--text-muted)' }}>Order ID</span>
            <strong className="mono">{orderResult.orderId}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>
            <span style={{ color: 'var(--text-muted)' }}>Transaction Ref</span>
            <strong className="mono" style={{ color: 'var(--accent-primary)' }}>{orderResult.transactionId}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>
            <span style={{ color: 'var(--text-muted)' }}>Gateway</span>
            <strong>{orderResult.gateway}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Total Paid</span>
            <strong className="mono" style={{ color: 'var(--success)', fontSize: '1.05rem' }}>
              {formatCurrency(orderResult.totalAmount)}
            </strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => onOrderComplete('orders')} className="btn btn-primary">
            View My Orders
          </button>
          <button type="button" onClick={() => onOrderComplete('catalog')} className="btn btn-secondary">
            Continue Shopping
          </button>
        </div>
      </section>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <button type="button" onClick={onBack} className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Shop
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <h1 style={{ fontSize: '1.75rem' }}>Multi-Gateway Checkout</h1>
        <span className="badge badge-success">
          <ShieldCheck size={13} aria-hidden="true" />
          {gatewayConfig?.stripe?.enabled ? 'Stripe · Razorpay · COD Ready' : 'Payment-Service Online'}
        </span>
      </div>

      <form onSubmit={handleSubmitOrder} className="checkout-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Shipping */}
          <section className="surface-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h2 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Truck size={18} color="var(--accent-primary)" aria-hidden="true" /> 1. Delivery Details
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
              <div className="field-group">
                <label className="field-label" htmlFor={fullNameId}>Full Name</label>
                <input
                  id={fullNameId}
                  type="text"
                  required
                  autoComplete="name"
                  className="input-field"
                  value={shippingAddress.fullName}
                  onChange={(e) => setShippingAddress({ ...shippingAddress, fullName: e.target.value })}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor={emailId}>Email</label>
                <input
                  id={emailId}
                  type="email"
                  required
                  autoComplete="email"
                  spellCheck={false}
                  className="input-field"
                  value={shippingAddress.email}
                  onChange={(e) => setShippingAddress({ ...shippingAddress, email: e.target.value })}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={streetId}>Street Address</label>
              <input
                id={streetId}
                type="text"
                required
                autoComplete="street-address"
                className="input-field"
                value={shippingAddress.street}
                onChange={(e) => setShippingAddress({ ...shippingAddress, street: e.target.value })}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
              <div className="field-group">
                <label className="field-label" htmlFor={cityId}>City</label>
                <input
                  id={cityId}
                  type="text"
                  required
                  autoComplete="address-level2"
                  className="input-field"
                  value={shippingAddress.city}
                  onChange={(e) => setShippingAddress({ ...shippingAddress, city: e.target.value })}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor={zipId}>PIN / Postal Code</label>
                <input
                  id={zipId}
                  type="text"
                  required
                  autoComplete="postal-code"
                  inputMode="numeric"
                  className="input-field"
                  value={shippingAddress.zipCode}
                  onChange={(e) => setShippingAddress({ ...shippingAddress, zipCode: e.target.value })}
                />
              </div>
            </div>
          </section>

          {/* Payment */}
          <section className="surface-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h2 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Lock size={17} color="var(--accent-coral)" aria-hidden="true" /> 2. Payment Method
              </h2>
              {paymentMethod === 'card' && (
                <button type="button" onClick={handleAutofillStripe} className="btn btn-secondary btn-sm">
                  <Zap size={13} aria-hidden="true" /> Test Card
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
              {[
                { id: 'card', label: 'Stripe Card', icon: CreditCard, gateway: 'STRIPE' },
                { id: 'upi', label: 'Razorpay UPI', icon: Smartphone, gateway: 'RAZORPAY' },
                { id: 'netbanking', label: 'Net Banking', icon: Building2, gateway: 'RAZORPAY' },
                { id: 'cod', label: 'Cash on Delivery', icon: Truck, gateway: 'COD' },
              ].map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setPaymentMethod(m.id);
                      setSelectedGateway(m.gateway);
                    }}
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flexDirection: 'column', height: 'auto', padding: '12px 8px', gap: '6px' }}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span style={{ fontSize: '0.78rem' }}>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'card' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="field-group">
                  <label className="field-label" htmlFor={cardNameId}>Cardholder Name</label>
                  <input id={cardNameId} type="text" required autoComplete="cc-name" className="input-field" value={cardName} onChange={(e) => setCardName(e.target.value)} />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor={cardNumId}>Card Number</label>
                  <input id={cardNumId} type="text" required inputMode="numeric" autoComplete="cc-number" className="input-field mono" value={cardNumber} onChange={handleCardNumberChange} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="field-group">
                    <label className="field-label" htmlFor={cardExpId}>Expiry (MM/YY)</label>
                    <input id={cardExpId} type="text" required inputMode="numeric" autoComplete="cc-exp" className="input-field mono" value={cardExpiry} onChange={handleExpiryChange} />
                  </div>
                  <div className="field-group">
                    <label className="field-label" htmlFor={cardCvcId}>CVC</label>
                    <input id={cardCvcId} type="password" required inputMode="numeric" autoComplete="cc-csc" maxLength={4} className="input-field mono" value={cardCvc} onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, ''))} />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'upi' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="field-group">
                  <label className="field-label" htmlFor={upiIdInput}>UPI VPA ID</label>
                  <input id={upiIdInput} type="text" required spellCheck={false} className="input-field mono" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {['okhdfcbank', 'okaxis', 'paytm', 'ybl'].map((h) => (
                    <button key={h} type="button" onClick={() => handleAutofillUpi(h)} className="btn btn-secondary btn-sm mono" style={{ fontSize: '0.72rem' }}>
                      @{h}
                    </button>
                  ))}
                  <button type="button" onClick={() => setShowQrCode((p) => !p)} className="btn btn-ghost btn-sm">
                    <QrCode size={14} aria-hidden="true" /> {showQrCode ? 'Hide QR' : 'Show UPI QR'}
                  </button>
                </div>
                {showQrCode && (
                  <div style={{ textAlign: 'center', padding: '14px', background: '#ffffff', color: '#101218', borderRadius: 'var(--radius-md)', width: '190px' }}>
                    <QrCode size={110} color="#101218" aria-hidden="true" style={{ margin: '0 auto' }} />
                    <div className="mono" style={{ fontSize: '0.74rem', fontWeight: 700, marginTop: '6px' }}>
                      Pay {formatCurrency(finalTotal)}
                    </div>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'netbanking' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                {['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank'].map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={selectedBank === b}
                    onClick={() => setSelectedBank(b)}
                    className={`btn btn-sm ${selectedBank === b ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span>{b}</span>
                    {selectedBank === b && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}

            {paymentMethod === 'cod' && (
              <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--warning-bg)', fontSize: '0.84rem' }}>
                <strong>Cash on Delivery Note (POL-RET-006):</strong> Future refunds on COD orders route to Human Review rather than instant auto-payout so UPI/bank details can be verified safely.
              </div>
            )}

            {/* Saga Rollback Tester */}
            <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--danger-bg)', border: '1px solid color-mix(in oklab, var(--danger) 30%, transparent)' }}>
              <label htmlFor={simFailId} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, color: 'var(--danger)' }}>
                <input
                  id={simFailId}
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => setSimulateFailure(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                <span>Simulate Saga Payment Failure &amp; Inventory Rollback</span>
              </label>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '4px', marginLeft: '26px' }}>
                Triggers <code className="mono">PAYMENT_FAILED</code> compensation across Inventory-Service and Order-Service.
              </p>
            </div>
          </section>
        </div>

        {/* Right Summary */}
        <aside className="surface-elevated" style={{ padding: '22px', position: 'sticky', top: '86px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h2 style={{ fontSize: '1.1rem' }}>Order Summary</h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
            {cartItems.map((item) => (
              <div key={item.productId} style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {item.quantity} × {item.name}
                </span>
                <span className="mono" style={{ fontWeight: 700, flexShrink: 0 }}>
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="mono" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                <span>Promo ({coupon?.code})</span>
                <span>-{formatCurrency(discountAmount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Estimated GST (8%)</span>
              <span>{formatCurrency(estimatedTax)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Shipping</span>
              <span>{shipping === 0 ? 'FREE' : formatCurrency(shipping)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-medium)', paddingTop: '10px', marginTop: '4px', fontSize: '1.12rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              <span>Total Due</span>
              <span>{formatCurrency(finalTotal)}</span>
            </div>
          </div>

          {activeCoupons.length > 0 && !coupon && cartItems.length > 0 && (
            <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-tertiary)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Available Coupons (1-Click Apply)
              </span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {activeCoupons.slice(0, 4).map((c) => (
                  <button
                    key={c._id || c.code}
                    type="button"
                    onClick={() => applyCoupon(c.code)}
                    className="btn btn-secondary btn-sm mono"
                    style={{ fontSize: '0.7rem', borderRadius: 'var(--radius-full)' }}
                  >
                    {c.code} · {c.discountType === 'FLAT' ? `₹${c.discountValue}` : `${c.discountValue}%`} off
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Pre-Checkout Return & Policy Clarity */}
          <div style={{ padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', fontSize: '0.77rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--text-primary)' }}>
              <ShieldCheck size={14} color="var(--accent-primary)" aria-hidden="true" />
              <span>Return Policy Readiness</span>
            </div>
            <div>
              {paymentMethod === 'cod'
                ? 'COD orders route refunds to manual review so UPI/bank payout details can be verified (POL-RET-006).'
                : finalTotal < 500
                  ? 'Qualifies for 7-day instant autonomous refund if returned damaged/defective (POL-RET-001).'
                  : 'Items under ₹500 qualify for instant fast-track refund; claims ≥ ₹500 get 24h specialist review (POL-RET-002).'}
            </div>
            {discountAmount > 0 && subtotal > 0 && (
              <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--accent-primary)' }}>
                POL-RET-007 Proration Ratio: {Math.round(((subtotal - discountAmount) / subtotal) * 100)}% of sticker price
              </div>
            )}
          </div>

          <button type="submit" disabled={processing || cartItems.length === 0} className="btn btn-primary btn-lg" style={{ width: '100%' }}>
            {processing ? (
              <>
                <RefreshCw size={17} aria-hidden="true" /> Authorizing {selectedGateway}...
              </>
            ) : (
              <>
                <Lock size={16} aria-hidden="true" /> Pay {formatCurrency(finalTotal)} ({selectedGateway})
              </>
            )}
          </button>
        </aside>
      </form>
    </div>
  );
};

export default CheckoutPage;
