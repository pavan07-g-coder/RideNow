import { useEffect, useId, useRef, useState } from 'react';
import { CreditCard, Landmark, ShieldCheck, Smartphone, Wallet, X, Loader2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const METHODS = [
  { id: 'upi', label: 'UPI / QR', icon: Smartphone, hint: 'GPay, PhonePe, Paytm, BHIM' },
  { id: 'card', label: 'Debit / Credit Card', icon: CreditCard, hint: 'Visa, Mastercard, RuPay' },
  { id: 'netbanking', label: 'Net Banking', icon: Landmark, hint: 'HDFC, ICICI, SBI, Axis' },
  { id: 'wallet', label: 'RideNow Wallet', icon: Wallet, hint: 'Instant zero-fee checkout' },
];

/**
 * Configurable payment checkout modal using native <dialog>.
 * Card numbers / CVV are never persisted in MongoDB; only gateway order & HMAC signature are verified.
 */
export default function PaymentModal({
  open,
  onClose,
  bookingType, // 'ride' | 'bus'
  bookingId, // for ride
  scheduleId, // for bus
  seats, // for bus
  promoCode = '',
  amount,
  title = 'Complete Payment',
  onSuccess,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const { addToast } = useToast();
  const [method, setMethod] = useState('upi');
  const [upiId, setUpiId] = useState('rider@okicici');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose?.();
  };

  const handlePay = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: orderData } = await api.post('/payments/create', {
        bookingType,
        bookingId,
        scheduleId,
        seats,
        promoCode,
        method,
      });

      const verificationPayload = {
        gatewayOrderId: orderData.gatewayOrderId,
        gatewayPaymentId: orderData.testVerification?.gatewayPaymentId,
        gatewaySignature: orderData.testVerification?.gatewaySignature,
      };

      if (bookingType === 'ride') {
        const { data: verified } = await api.post('/payments/verify', verificationPayload);
        addToast(`Payment of ₹${amount} verified!`, 'success');
        onSuccess?.(verified.payment);
      } else {
        // Bus confirmation verifies signature atomically with seat locking
        onSuccess?.(verificationPayload, method);
      }
      handleClose();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog ref={dialogRef} closedby="closerequest" aria-labelledby={titleId} onClose={handleClose}>
      <div className="p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-700/70 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              Test Payment Gateway Mode
            </span>
            <h1 id={titleId} className="mt-1.5 text-lg font-bold text-white">
              {title}
            </h1>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close payment modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handlePay} className="mt-4 space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-[#0B1220] px-4 py-3 border border-slate-700/70">
            <span className="text-sm text-slate-300">Payable Amount</span>
            <span className="text-2xl font-extrabold text-sky-400">₹{amount}</span>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Select Payment Method
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const active = method === m.id;
                return (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                      active
                        ? 'border-sky-400 bg-blue-600/15 text-white'
                        : 'border-slate-700/70 bg-slate-900/50 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={m.id}
                      checked={active}
                      onChange={() => setMethod(m.id)}
                      className="sr-only"
                    />
                    <Icon className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-semibold">{m.label}</div>
                      <div className="text-[11px] text-slate-400">{m.hint}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {method === 'upi' && (
            <div>
              <label htmlFor="upi-id" className="block text-xs font-medium text-slate-300 mb-1">
                UPI ID
              </label>
              <input
                id="upi-id"
                name="upiId"
                type="text"
                required
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
          )}

          {method === 'card' && (
            <div className="rounded-xl border border-slate-700/70 bg-[#0B1220] p-3 text-xs text-slate-300 space-y-2">
              <p className="text-sky-300 font-medium">
                Tokenized Test Card Checkout (Card details are never stored in MongoDB)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  defaultValue="4111 •••• •••• 1111"
                  aria-label="Test card number"
                  className="col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
                <input
                  type="text"
                  autoComplete="cc-exp"
                  defaultValue="12/29"
                  aria-label="Expiry date"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  defaultValue="123"
                  aria-label="Security code"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          )}

          {method === 'netbanking' && (
            <div>
              <label htmlFor="bank-select" className="block text-xs font-medium text-slate-300 mb-1">
                Select Bank
              </label>
              <select
                id="bank-select"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 py-2.5 text-sm text-white"
              >
                <option>HDFC Bank</option>
                <option>ICICI Bank</option>
                <option>State Bank of India</option>
                <option>Axis Bank</option>
              </select>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>HMAC server-verified checkout &amp; instant invoice generation</span>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Pay ₹{amount}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
