export const formatCurrency = (amount, currency = 'INR') => {
  const numeric = Number(amount || 0);
  const code = String(currency || 'INR').toUpperCase();

  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: code === 'INR' && Number.isInteger(numeric) ? 0 : 2,
      minimumFractionDigits: code === 'INR' && Number.isInteger(numeric) ? 0 : 2,
    }).format(numeric);
  } catch {
    const symbol = code === 'INR' ? '₹' : code === 'USD' ? '$' : `${code} `;
    return `${symbol}${numeric.toFixed(2)}`;
  }
};

export const formatDate = (value, withTime = false) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return withTime
    ? d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

export const daysSince = (isoDate) => {
  if (!isoDate) return null;
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
};
