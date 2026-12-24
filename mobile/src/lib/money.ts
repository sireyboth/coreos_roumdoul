import type { MyPayslipLine, MyPayslipRow, PayLineKind } from '@/lib/api';
import type { Tone } from '@/lib/brand';
import type { Lang, TFunction, TKey } from '@/lib/i18n';
import { dateRange, dayNumber, daysOfMonth, fullDate, localDay, monthLabel, monthOf } from '@/lib/time';

/** Shown in place of an amount until the person asks to see it. */
export const HIDDEN_MONEY = '••••';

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

/** The parts of a payslip, in the order they are read. Used by its sheet and by the shared picture. */
export type PaySection = { titleKey: TKey; tone: Tone; sign: string; kinds: PayLineKind[] };
export const PAY_SECTIONS: PaySection[] = [
  { titleKey: 'pay.earned', tone: 'green', sign: '', kinds: ['earning'] },
  { titleKey: 'pay.takenOff', tone: 'red', sign: '- ', kinds: ['deduction', 'statutory', 'net_deduction'] },
  // Not part of your pay: e.g. the company's own NSSF share.
  { titleKey: 'pay.byCompany', tone: 'gray', sign: '', kinds: ['employer'] },
];

/** A section's minus sign for this line: none for zero, "- $0.00" reads as a mistake. */
export const signOf = (section: PaySection, line: MyPayslipLine) => (Number(line.amount) === 0 ? '' : section.sign);

/** "November 2026" for a whole month, else the dates: "1 Nov – 15 Nov 2026" (paid twice a month). */
export function periodTitle({ period_start, period_end }: Pick<MyPayslipRow, 'period_start' | 'period_end'>, lang: Lang): string {
  const month = monthOf(period_end);
  const wholeMonth = monthOf(period_start) === month && dayNumber(period_start) === 1 && dayNumber(period_end) === daysOfMonth(month).length;
  return wholeMonth ? monthLabel(month, lang) : dateRange(period_start, period_end, lang);
}

/** "Paid 30 November 2026", or that it is approved and the money is still to come. */
export function payStatus({ status, paid_at }: Pick<MyPayslipRow, 'status' | 'paid_at'>, t: TFunction, lang: Lang): string {
  if (status !== 'paid') return t('pay.approved');
  return paid_at ? t('pay.paid', { date: fullDate(localDay(paid_at), lang) }) : t('pay.paidNoDate');
}
