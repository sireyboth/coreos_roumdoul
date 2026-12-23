// Money as text, same results as the web app's formatSalary: "$1,250.00" and "1,650,000 ៛".
// Western digits in both languages (project rule). Written by hand because the phone's
// JavaScript engine doesn't format currencies the same way on every device.
export function formatMoney(amount: string | number | null | undefined, currency: string): string {
  if (amount === null || amount === undefined || amount === '') return '-';
  const value = Number(amount);
  const [whole, cents] = Math.abs(value).toFixed(currency === 'KHR' ? 0 : 2).split('.');
  const digits = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (cents ? `.${cents}` : '');
  const sign = value < 0 ? '-' : '';
  if (currency === 'KHR') return `${sign}${digits} ៛`;
  if (currency === 'USD') return `${sign}$${digits}`;
  return `${sign}${digits} ${currency}`;
}
