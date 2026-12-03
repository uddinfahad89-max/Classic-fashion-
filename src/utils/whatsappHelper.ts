import { BillInvoice, ThermalPrinterSettings } from '../types';
import {
  buildDuePaymentPageUrl,
  generateDueQrCardPng,
  shareQrCardWithWhatsAppFallback,
} from './qrCode';

export interface SendWhatsAppBillParams {
  customerPhone?: string;
  customerName?: string;
  subtotal: number;
  discount?: number;
  finalPayable?: number;
  paidAmount?: number;
  balance?: number;
  previousBalance?: number;
  changeAmount?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  isEstimate?: boolean;
  isTailoring?: boolean;
  deliveryDate?: string;
  trialDate?: string;
  storeName?: string;
  storeAddress?: string;
  invoiceNo?: number | string;
  date?: string;
  currencySymbol?: string;
  customNote?: string;
  upiId?: string;
  includeDuePayLink?: boolean;
  items?: Array<{ name: string; qty: number; price: number; total: number; unit?: string }>;
}

export function formatWhatsAppPhoneDigits(rawPhone?: string): string {
  const raw = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (!raw) return '';
  if (raw.length === 10) return `91${raw}`;
  if (raw.length === 11 && raw.startsWith('0')) return `91${raw.slice(1)}`;
  if (raw.length === 13 && raw.startsWith('091')) return raw.slice(1);
  return raw;
}

/**
 * Builds a clean clickable HTTPS payment link + UPI ID block for WhatsApp messages
 * whenever there is a remaining due amount and store UPI ID is configured.
 */
export function buildDuePaymentWhatsAppSection(params: {
  upiId?: string;
  storeName?: string;
  amount: number;
  invoiceNo?: number | string;
  customerName?: string;
  currencySymbol?: string;
  note?: string;
}): { text: string; payUrl: string } {
  const cleanUpi = (params.upiId || '').trim();
  const amt = Math.max(0, Number(params.amount) || 0);
  if (!cleanUpi || amt <= 0) {
    return { text: '', payUrl: '' };
  }

  const effectiveStore = (params.storeName || '').trim() || 'Our Store';
  const sym = params.currencySymbol || 'Rs.';
  const payUrl = buildDuePaymentPageUrl({
    vpa: cleanUpi,
    payeeName: effectiveStore,
    amount: amt,
    invoiceNo: params.invoiceNo,
    customerName: params.customerName,
    currencySymbol: sym,
    note: params.note,
  });

  let text = `💳 *Pay Remaining Due (বাকি পরিশোধ):* ${sym}${amt.toFixed(0)}\n` +
             `📲 *UPI ID:* ${cleanUpi}\n`;
  if (payUrl) {
    text += `🔗 *Pay Now / QR Code:* ${payUrl}\n`;
  }
  text += `----------------------------------\n`;

  return { text, payUrl };
}

export function buildWhatsAppBillPayload({
  customerPhone = '',
  customerName = '',
  subtotal = 0,
  discount = 0,
  finalPayable,
  paidAmount,
  balance,
  previousBalance = 0,
  changeAmount = 0,
  isEstimate = false,
  isTailoring = false,
  deliveryDate,
  trialDate,
  storeName,
  storeAddress,
  invoiceNo,
  date,
  currencySymbol = 'Rs.',
  customNote,
  upiId,
  includeDuePayLink = true,
}: SendWhatsAppBillParams): {
  message: string;
  whatsappUrl: string;
  pendingDueAmount: number;
  payUrl: string;
} {
  const sub = Math.max(0, parseFloat(String(subtotal)) || 0);
  const disc = Math.max(0, parseFloat(String(discount)) || 0);
  const payable = finalPayable !== undefined ? finalPayable : Math.max(0, sub - disc);

  let discountPercent = 0;
  if (sub > 0 && disc > 0) {
    discountPercent = Math.round((disc / sub) * 100);
  }

  const effectiveStore = storeName?.trim() || 'ক্লাসিক ফ্যাশন';
  const effectiveLocation = storeAddress?.trim() ? storeAddress.trim() : 'Kotamoni Bazar';
  const sym = currencySymbol || 'Rs.';

  const paid = paidAmount !== undefined ? Math.max(0, parseFloat(String(paidAmount)) || 0) : undefined;
  const bal =
    balance !== undefined
      ? Math.max(0, parseFloat(String(balance)) || 0)
      : paid !== undefined
      ? Math.max(0, payable - paid)
      : undefined;
  const change = changeAmount !== undefined ? Math.max(0, parseFloat(String(changeAmount)) || 0) : 0;

  const safeCustomerName =
    (customerName || '')
      .replace(/\*/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'Customer';

  const note =
    customNote?.trim() ||
    `আপনার সাথে আবার দেখা হবে! ${effectiveStore} থেকে কেনাকাটা করার জন্য ধন্যবাদ। ভালো থাকবেন। 🙏`;

  let message =
    `Dear *${safeCustomerName}*,\n\n` +
    `Thank you for shopping at *${effectiveStore}* (${effectiveLocation})!\n` +
    `----------------------------------\n`;

  if (invoiceNo || date) {
    const invPart = invoiceNo ? `🧾 *Invoice:* #${invoiceNo}` : '';
    const datePart = date ? `📅 *Date:* ${date}` : '';
    const metaLine = [invPart, datePart].filter(Boolean).join('  |  ');
    if (metaLine) {
      message += `${metaLine}\n----------------------------------\n`;
    }
  }

  if (disc > 0) {
    message += `🏷️ *Discount:* -${sym}${disc.toFixed(0)} (*${discountPercent}% OFF*)\n`;
  }

  message +=
    `💵 *Total Bill:* ${sym}${payable.toFixed(0)}\n` +
    `----------------------------------\n`;

  let currentBillDue = 0;

  if (isEstimate) {
    message +=
      `📋 *Bill Type:* Estimate Quotation (এস্টিমেট)\n` +
      `----------------------------------\n`;
  } else if (paid !== undefined || bal !== undefined) {
    const effectivePaid = paid !== undefined ? paid : 0;
    const effectiveBal = bal !== undefined ? bal : Math.max(0, payable - effectivePaid);
    currentBillDue = effectiveBal;

    if (effectivePaid > 0 && effectiveBal > 0) {
      message +=
        `💳 *Paid / Advance (জমা/অগ্রিম):* ${sym}${effectivePaid.toFixed(0)}\n` +
        `⚠️ *Remaining Due (বাকি):* ${sym}${effectiveBal.toFixed(0)}\n`;
    } else if (effectiveBal <= 0 || effectivePaid >= payable) {
      message += `💳 *Paid Amount (পরিশোধ):* ${sym}${effectivePaid.toFixed(0)}\n`;
      if (change > 0) {
        message += `🔄 *Change Returned (ফেরত):* ${sym}${change.toFixed(0)}\n`;
      }
    } else {
      message +=
        `💳 *Paid Amount (জমা):* ${sym}0\n` +
        `⚠️ *Due Amount (বাকি):* ${sym}${effectiveBal.toFixed(0)}\n`;
    }

    if (isTailoring) {
      if (deliveryDate) {
        message += `🧵 *Delivery Date (ডেলিভারি):* ${deliveryDate}\n`;
      }
      if (trialDate) {
        message += `🪡 *Trial Date (ট্রায়াল):* ${trialDate}\n`;
      }
    }

    message += `----------------------------------\n`;
  }

  const prevBal = Math.max(0, parseFloat(String(previousBalance)) || 0);
  if (prevBal > 0) {
    const currDue = isEstimate ? payable : bal !== undefined ? bal : 0;
    const netTotalBal = prevBal + currDue;
    message +=
      `📌 *Previous Balance (পুরানা বাকি):* ${sym}${prevBal.toFixed(0)}\n` +
      `💰 *${isEstimate ? 'Net Payable (নতুন + পুরানা)' : 'Net Total Balance (সর্বমোট বাকি)'}:* ${sym}${netTotalBal.toFixed(0)}\n` +
      `----------------------------------\n`;
  }

  const pendingDueAmount = isEstimate
    ? 0
    : prevBal > 0
    ? prevBal + currentBillDue
    : currentBillDue;

  let payUrl = '';
  if (includeDuePayLink && pendingDueAmount > 0 && upiId && upiId.trim()) {
    const paySection = buildDuePaymentWhatsAppSection({
      upiId: upiId.trim(),
      storeName: effectiveStore,
      amount: pendingDueAmount,
      invoiceNo,
      customerName: safeCustomerName,
      currencySymbol: sym,
    });
    if (paySection.text) {
      message += paySection.text;
      payUrl = paySection.payUrl;
    }
  }

  message += `${note}`;

  const encodedMessage = encodeURIComponent(message);
  const formattedPhone = formatWhatsAppPhoneDigits(customerPhone);
  const whatsappUrl = formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodedMessage}`
    : `https://wa.me/?text=${encodedMessage}`;

  return { message, whatsappUrl, pendingDueAmount, payUrl };
}

function openExternalUrlSafe(url: string) {
  try {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    try {
      const a = document.createElement('a');
      a.href = url;
      a.click();
    } catch {}
  }
}

/**
 * Generates and triggers WhatsApp bill sharing with clear subtotal, discount, total, advance paid, due balance,
 * and optional UPI Payment Link & QR Code page when there is a remaining due.
 */
export function sendWhatsAppBill(params: SendWhatsAppBillParams): string {
  const { whatsappUrl } = buildWhatsAppBillPayload(params);
  openExternalUrlSafe(whatsappUrl);
  return whatsappUrl;
}

export function extractInvoiceWhatsAppParams(
  bill: BillInvoice,
  settings?: ThermalPrinterSettings,
  options?: { includeDuePayLink?: boolean }
): SendWhatsAppBillParams {
  const storeName = settings?.storeName || 'ক্লাসিক ফ্যাশন';
  const storeAddress = settings?.storeAddress || 'Kotamoni Bazar';
  const currencySymbol = settings?.currencySymbol || 'Rs.';
  const customNote = settings?.footerNote;

  const subtotal =
    bill.subtotal !== undefined && bill.subtotal > 0
      ? bill.subtotal
      : (bill.items || []).reduce((sum, item) => sum + item.total, 0);

  const discount = bill.discount || 0;
  const finalPayable = bill.grandTotal !== undefined ? bill.grandTotal : Math.max(0, subtotal - discount);

  const paidAmount =
    bill.paidAmount !== undefined
      ? bill.paidAmount
      : bill.paymentStatus === 'PAID'
      ? finalPayable
      : 0;

  const balance =
    bill.balance !== undefined
      ? bill.balance
      : bill.paymentStatus === 'PAID'
      ? 0
      : Math.max(0, finalPayable - paidAmount);

  const previousBalance =
    settings?.showPreviousBalanceOnBill !== false
      ? Math.max(0, Number(bill.previousBalance) || 0)
      : 0;

  const shouldIncludePayLink =
    options?.includeDuePayLink !== undefined
      ? options.includeDuePayLink
      : settings?.attachDuePaymentLinkAndQr !== false;

  return {
    customerPhone: bill.customerPhone || '',
    customerName: bill.customerName || '',
    subtotal,
    discount,
    finalPayable,
    paidAmount,
    balance,
    previousBalance,
    changeAmount: bill.changeAmount || 0,
    paymentMethod: bill.paymentMethod,
    paymentStatus: bill.paymentStatus,
    isEstimate: bill.isEstimate,
    isTailoring: bill.isTailoring,
    deliveryDate: bill.deliveryDate,
    trialDate: bill.trialDate,
    storeName,
    storeAddress,
    invoiceNo: bill.invoiceNo,
    date: bill.date,
    currencySymbol,
    customNote,
    upiId: settings?.upiId,
    includeDuePayLink: shouldIncludePayLink,
    items: bill.items,
  };
}

/**
 * Convenience helper to send WhatsApp bill directly from a BillInvoice object
 */
export function sendWhatsAppBillForInvoice(
  bill: BillInvoice,
  settings?: ThermalPrinterSettings,
  options?: { includeDuePayLink?: boolean }
): string {
  return sendWhatsAppBill(extractInvoiceWhatsAppParams(bill, settings, options));
}

/**
 * Generates a scannable QR Payment Card PNG for the pending due of an invoice and shares it
 * together with the WhatsApp bill text + clickable payment link.
 */
export async function shareInvoiceDueQrCard(
  bill: BillInvoice,
  settings?: ThermalPrinterSettings
): Promise<'shared' | 'downloaded_and_opened' | 'no_upi_or_due'> {
  const params = extractInvoiceWhatsAppParams(bill, settings, { includeDuePayLink: true });
  const payload = buildWhatsAppBillPayload(params);
  const cleanUpi = (settings?.upiId || '').trim();

  if (!cleanUpi || payload.pendingDueAmount <= 0) {
    return 'no_upi_or_due';
  }

  const card = await generateDueQrCardPng({
    storeName: params.storeName || 'Our Store',
    customerName: params.customerName,
    invoiceNo: params.invoiceNo,
    amount: payload.pendingDueAmount,
    vpa: cleanUpi,
    currencySymbol: params.currencySymbol,
  });

  if (!card) {
    openExternalUrlSafe(payload.whatsappUrl);
    return 'downloaded_and_opened';
  }

  return await shareQrCardWithWhatsAppFallback({
    card,
    title: `${params.storeName || 'Store'} - Payment QR (#${params.invoiceNo || ''})`,
    text: payload.message,
    whatsappUrl: payload.whatsappUrl,
  });
}
