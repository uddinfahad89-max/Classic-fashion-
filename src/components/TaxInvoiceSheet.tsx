import React, { useState, useEffect } from 'react';
import { BillInvoice, ThermalPrinterSettings, Language, DiscountPrintMode } from '../types';
import { numberToWords } from '../utils/numberToWords';
import { buildUpiUri, generateQrDataUrl } from '../utils/qrCode';

interface TaxInvoiceSheetProps {
  bill: BillInvoice;
  settings: ThermalPrinterSettings;
  isTotalOnlySlip?: boolean;
  language?: Language;
  printScale?: 'normal' | 'large' | 'xlarge';
  discountPrintMode?: DiscountPrintMode;
}

export const TaxInvoiceSheet: React.FC<TaxInvoiceSheetProps> = ({
  bill,
  settings,
  isTotalOnlySlip = false,
  language = 'en',
  printScale = 'large',
  discountPrintMode,
}) => {
  const isBn = language === 'bn';
  const isTotalOnly = Boolean(isTotalOnlySlip);
  const isBillEstimate =
    bill.paymentMethod === 'estimate' ||
    bill.paymentStatus === 'ESTIMATE' ||
    Boolean(bill.isEstimate);
  const isEstimate = isBillEstimate;
  const rawSym = (settings.currencySymbol || '').replace(/\?/g, '').trim();
  const isCurrencyHidden = settings.hideCurrencySymbol || !rawSym;
  const currencyPrefix = isCurrencyHidden ? '' : `${rawSym} `;
  const currencyName =
    settings.currencyName ||
    (rawSym.toLowerCase().includes('rs') || rawSym === '₹' ? 'Rupees' : 'Taka');
  const storeName = settings.storeName?.trim() || 'STORE / SHOP';
  const storeAddress = settings.storeAddress?.trim() || '';
  const storePhone = settings.storePhone?.trim() || '';
  const signatoryName = settings.signatoryName || '';

  // Discount Printing Preferences
  const effectiveDiscountMode: DiscountPrintMode =
    discountPrintMode ||
    bill.discountPrintMode ||
    'standard_discount';
  const isItemStrikeDiscount = effectiveDiscountMode === 'item_discount' && (bill.discount || 0) > 0;

  // Calculate totals & balances
  const totalQty = bill.items.reduce((sum, it) => sum + (it.qty || 1), 0);
  const discountAmount = bill.discount || 0;
  const discountPercent =
    bill.discountType === 'percent' && bill.discountValue
      ? bill.discountValue
      : bill.subtotal > 0
      ? Math.round((discountAmount / bill.subtotal) * 100 * 10) / 10
      : 0;

  const displayedGrandTotal = bill.grandTotal;

  const isFullDue =
    bill.paymentMethod === 'due' &&
    (bill.paymentStatus === 'DUE' ||
      (bill.paidAmount === displayedGrandTotal && (!bill.balance || bill.balance === 0)));

  const paidAmount = isFullDue
    ? 0
    : isBillEstimate
    ? 0
    : bill.paidAmount !== undefined
    ? bill.paidAmount
    : bill.paymentStatus === 'PAID'
    ? displayedGrandTotal
    : 0;
  const balance = isBillEstimate
    ? 0
    : isFullDue
    ? displayedGrandTotal
    : bill.balance !== undefined && bill.balance > 0
    ? bill.balance
    : Math.max(0, displayedGrandTotal - paidAmount);

  const prevBalance =
    settings.showPreviousBalanceOnBill !== false
      ? Math.max(0, Number(bill.previousBalance) || 0)
      : 0;
  const netTotalBalance =
    prevBalance > 0
      ? prevBalance + (isBillEstimate ? displayedGrandTotal : balance)
      : balance;

  // Amount in words
  const amountInWords = numberToWords(displayedGrandTotal, currencyName);

  // Date and Time parsing
  let formattedDate = bill.date;
  let formattedTime = bill.time || '';

  if (!formattedTime && bill.timestamp) {
    const d = new Date(bill.timestamp);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    formattedDate = `${day}-${month}-${year}`;
    formattedTime = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }

  // Dynamic UPI Payment QR Code (Vyapar app feature: auto-generate when customer has Due or pays via UPI)
  const [upiQrUrl, setUpiQrUrl] = useState<string>('');
  const hasDue = balance > 0;
  const showUpiQr = Boolean(
    !isBillEstimate &&
    settings.upiId &&
    settings.upiId.trim() &&
    (hasDue || bill.paymentMethod === 'due' || bill.paymentMethod === 'upi')
  );
  const upiPayAmount = hasDue ? balance : bill.grandTotal;

  useEffect(() => {
    if (!showUpiQr || !settings.upiId || !settings.upiId.trim()) {
      setUpiQrUrl('');
      return;
    }
    const cleanStore = (storeName || 'Store').replace(/[^A-Za-z0-9 ]/g, '').trim() || 'Store';
    const uri = buildUpiUri({
      vpa: settings.upiId.trim(),
      payeeName: cleanStore,
      amount: upiPayAmount,
      invoiceNo: bill.invoiceNo,
      note: hasDue ? `Due Bill #${bill.invoiceNo}` : `Bill #${bill.invoiceNo}`,
    });
    generateQrDataUrl(uri, 150).then((url) => {
      setUpiQrUrl(url);
    });
  }, [showUpiQr, settings.upiId, storeName, upiPayAmount, bill.invoiceNo, hasDue]);

  // ONLY SLIP (TOTAL ONLY SLIP): Minimalistic summary requested by user containing only:
  // Shop name, Total quantity, Paid/Unpaid, Discount, Total amount, and Due (বাকি নিলে)
  if (isTotalOnly) {
    return (
      <div
        id={`tax-invoice-${bill.id}`}
        className={`tax-invoice-sheet bg-white text-stone-900 w-full max-w-[480px] mx-auto p-5 sm:p-6 rounded-2xl shadow-sm border border-stone-200 print:border-none print:shadow-none print:p-2 font-sans bill-scale-${printScale}`}
      >
        {/* 1. Shop name */}
        <div className="text-center space-y-1 pb-3 border-b border-stone-200">
          <h1 className="text-2xl sm:text-3xl font-black tracking-wide text-stone-900 uppercase">
            {storeName}
          </h1>
          {storeAddress && (
            <p className="text-sm sm:text-base text-stone-700 font-medium">
              {storeAddress}
            </p>
          )}
          {storePhone && (
            <p className="text-sm sm:text-base text-stone-700 font-medium">
              Phone: {storePhone}
            </p>
          )}
          <div className="flex items-center justify-between text-sm sm:text-base font-semibold text-stone-700 pt-2 px-1">
            <span>Bill: #{bill.invoiceNo}</span>
            <span>Date: {formattedDate}</span>
          </div>
          {bill.customerName && (
            <div className="text-left text-sm sm:text-base pt-1 text-stone-800 px-1">
              <span className="text-stone-500 font-normal">Customer: </span>
              <strong className="text-stone-900 uppercase">{bill.customerName}</strong>
              {bill.customerPhone && <span className="text-stone-500"> ({bill.customerPhone})</span>}
            </div>
          )}
        </div>

        {/* 2. Total items & Paid / Unpaid Option */}
        <div className="my-4 p-3.5 sm:p-4 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-3">
          <div>
            <span className="text-xs text-stone-500 block font-medium">Total Quantity</span>
            <span className="text-lg sm:text-xl font-black text-stone-900 font-mono">
              {totalQty} <span className="text-xs font-semibold text-stone-500">items</span>
            </span>
          </div>

          <div className="text-right">
            <span className="text-xs text-stone-500 block font-medium">Status</span>
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black ${
                isBillEstimate
                  ? 'bg-blue-100 text-blue-800 border border-blue-300'
                  : bill.paymentMethod === 'cash' && balance <= 0
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : bill.paymentMethod === 'upi' && balance <= 0
                  ? 'bg-purple-100 text-purple-800 border border-purple-300'
                  : balance <= 0
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-rose-100 text-rose-800 border border-rose-300'
              }`}
            >
              {isBillEstimate
                ? (isBn ? '📋 ESTIMATE (এস্টিমেট)' : '📋 ESTIMATE')
                : bill.paymentMethod === 'cash' && balance <= 0
                ? (isBn ? '💵 CASH (পরিশোধিত)' : '💵 CASH (PAID)')
                : bill.paymentMethod === 'upi' && balance <= 0
                ? (isBn ? '📱 UPI (পরিশোধিত)' : '📱 UPI (PAID)')
                : balance <= 0
                ? (isBn ? '✓ PAID (পরিশোধিত)' : '✓ PAID')
                : (isBn ? '⚠️ UNPAID / DUE (বাকি)' : '⚠️ UNPAID / DUE')}
            </span>
          </div>
        </div>

        {/* 3. Discount, Total amount, and বাকি নিলে Due */}
        <div className="space-y-2.5 pt-2 pb-3 border-t border-stone-200 text-base sm:text-lg">
          {discountAmount > 0 && (
            <div className="flex justify-between items-center text-stone-700 font-medium px-1">
              <span>Discount</span>
              <span className="font-bold text-rose-600">
                -{currencyPrefix}{discountAmount.toFixed(1)}
              </span>
            </div>
          )}

          {/* Purple Total Amount Bar */}
          <div className="bg-[#8C8EE8] text-white print:bg-[#8C8EE8] print:text-white font-extrabold py-2.5 px-3.5 flex justify-between items-center rounded-xl text-lg sm:text-xl shadow-xs">
            <span>Total Amount</span>
            <span>
              {currencyPrefix}{bill.grandTotal.toFixed(1)}
            </span>
          </div>

          <div
            className={`flex justify-between items-center border px-3.5 py-2 rounded-xl font-bold text-sm sm:text-base ${
              isBillEstimate
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : bill.paymentMethod === 'cash'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : bill.paymentMethod === 'upi'
                ? 'bg-purple-50 border-purple-200 text-purple-900'
                : bill.paymentMethod === 'due'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-stone-50 border-stone-200 text-stone-900'
            }`}
          >
            <span>{isBn ? 'পেমেন্ট ধরন (Payment Mode)' : 'Payment Mode'}</span>
            <span className="font-black uppercase tracking-wide">
              {isBillEstimate
                ? (isBn ? 'এস্টিমেট (ESTIMATE)' : 'ESTIMATE')
                : bill.paymentMethod === 'cash'
                ? (isBn ? 'ক্যাশ (CASH)' : 'CASH')
                : bill.paymentMethod === 'upi'
                ? (isBn ? 'ইউপিআই (UPI)' : 'UPI')
                : bill.paymentMethod === 'due'
                ? (isBn ? 'ক্রেডিট / বাকি (CREDIT)' : 'CREDIT / DUE')
                : bill.paymentMethod === 'card'
                ? (isBn ? 'কার্ড (CARD)' : 'CARD')
                : (bill.paymentMethod || 'CASH').toUpperCase()}
            </span>
          </div>
            <>
              {paidAmount > 0 && balance > 0 && (
                <div className="flex justify-between items-center text-stone-700 font-medium text-sm sm:text-base px-1">
                  <span>{isBn ? 'Paid (পরিশোধ)' : 'Paid'}</span>
                  <span className="font-bold text-emerald-700">
                    {currencyPrefix}{paidAmount.toFixed(1)}
                  </span>
                </div>
              )}

              {balance > 0 && (
                <div className="flex justify-between items-center bg-rose-50 border border-rose-200 px-3.5 py-2 rounded-xl text-rose-900 font-bold">
                  <span>{isBn ? 'Due (বাকি)' : 'Due'}</span>
                  <span className="text-lg sm:text-xl font-black text-rose-700">
                    {currencyPrefix}{balance.toFixed(1)}
                  </span>
                </div>
              )}

              {prevBalance > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-dashed border-amber-300">
                  <div className="flex justify-between items-center text-amber-900 font-semibold text-sm sm:text-base px-1">
                    <span>{isBn ? 'পুরানা ব্যালেন্স (Prev. Balance)' : 'Previous Balance'}</span>
                    <span className="font-bold text-rose-600">
                      +{currencyPrefix}{prevBalance.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center bg-amber-50 border border-amber-300 px-3.5 py-2 rounded-xl text-amber-950 font-extrabold text-sm sm:text-base">
                    <span>
                      {isBillEstimate
                        ? (isBn ? 'মোট প্রদেয় (নতুন + পুরানা)' : 'Total + Prev. Balance')
                        : (isBn ? 'সর্বমোট বাকি (Net Balance)' : 'Net Total Balance')}
                    </span>
                    <span className="text-lg sm:text-xl font-black text-rose-700">
                      {currencyPrefix}{netTotalBalance.toFixed(1)}
                    </span>
                  </div>
                </div>
              )}
            </>

          {/* Dynamic UPI Payment QR Code for Due in Total Only Slip */}
          {showUpiQr && upiQrUrl && (
            <div className="my-2 p-3 bg-stone-50 border border-stone-200 rounded-xl text-center flex flex-col items-center shadow-2xs">
              <span className="text-xs font-black text-stone-900 uppercase tracking-wider mb-2">
                Scan & Pay
              </span>
              <img
                src={upiQrUrl}
                alt="UPI QR"
                className="w-28 h-28 object-contain bg-white p-1 rounded-lg border border-stone-200"
              />
            </div>
          )}
        </div>

        {/* Clean minimal footer */}
        <div className="text-center pt-3 border-t border-stone-100 text-xs text-stone-400 font-medium">
          Thank you! Visit again.
        </div>
      </div>
    );
  }

  return (
    <div
      id={`tax-invoice-${bill.id}`}
      className={`tax-invoice-sheet bg-white text-stone-900 w-full max-w-full sm:max-w-[760px] mx-auto p-3.5 sm:p-7 rounded-2xl shadow-xs border border-stone-200 print:border-none print:shadow-none print:p-2 print:max-w-full font-sans text-sm sm:text-base bill-scale-${printScale} box-border leading-relaxed`}
    >
      {/* 1. Header: Store Info */}
      <div className="text-left space-y-1">
        <h1 className="text-2xl sm:text-4xl print:text-4xl font-black tracking-wide text-stone-900 uppercase">
          {storeName}
        </h1>
        {storeAddress && (
          <p className="text-sm sm:text-lg print:text-lg text-stone-700 font-semibold leading-snug">
            {storeAddress}
          </p>
        )}
        {storePhone && (
          <p className="text-sm sm:text-lg print:text-lg text-stone-700 font-semibold">
            Phone no.: {storePhone}
          </p>
        )}
        {bill.isGstBill && settings.storeGstin && (
          <p className="text-sm sm:text-base print:text-base text-stone-900 font-black tracking-wider">
            GSTIN: <span className="font-mono">{settings.storeGstin}</span>
          </p>
        )}
      </div>

      <div className="border-t border-stone-300 my-2 sm:my-3"></div>

      {/* 2. Tax Invoice / Estimate / Tailoring Invoice / Total Slip Banner */}
      <div className="text-center my-2.5">
        <h2 className="text-2xl sm:text-3xl print:text-3xl font-black text-[#5046E5] print:text-black tracking-wide uppercase">
          {isTotalOnly
            ? (isBn ? 'টাকার হিসাব স্লিপ / TOTAL AMOUNT SLIP' : 'TOTAL AMOUNT SLIP')
            : bill.isReturn
            ? (isBn ? '↩️ রিটার্ন / এক্সচেঞ্জ স্লিপ' : '↩️ RETURN / EXCHANGE NOTE')
            : bill.isTailoring
            ? '✂️ Tailoring Invoice'
            : isBillEstimate
            ? (isBn ? 'এস্টিমেট বিল / ESTIMATE BILL' : 'ESTIMATE BILL')
            : bill.isGstBill
            ? (isBn ? '🏛️ ট্যাক্স ইনভয়েস (জিএসটি) / TAX INVOICE' : '🏛️ TAX INVOICE (GST BILL)')
            : bill.paymentMethod === 'split'
            ? (isBn ? 'স্প্লিট পেমেন্ট বিল / SPLIT BILL' : 'SPLIT PAYMENT BILL')
            : bill.paymentMethod === 'cash'
            ? (isBn ? 'ক্যাশ মেমো / CASH MEMO' : 'CASH MEMO')
            : bill.paymentMethod === 'upi'
            ? (isBn ? 'ইউপিআই বিল / UPI BILL' : 'UPI BILL')
            : bill.paymentMethod === 'due'
            ? (isBn ? 'বাকি বিল / CREDIT BILL' : 'CREDIT / DUE BILL')
            : bill.paymentMethod === 'card'
            ? (isBn ? 'কার্ড বিল / CARD BILL' : 'CARD BILL')
            : (isBn ? 'ক্যাশ মেমো / CASH MEMO' : 'CASH MEMO')}
        </h2>
        {bill.returnOfInvoiceNo && (
          <div className="mt-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-300">
              {isBn ? `মূল বিল #${bill.returnOfInvoiceNo} এর বিপরীতে` : `Ref Original Bill #${bill.returnOfInvoiceNo}`}
              {bill.returnReason ? ` • ${bill.returnReason}` : ''}
            </span>
          </div>
        )}
        {isItemStrikeDiscount && (
          <div className="mt-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300">
              🏷️ {isBn ? 'ডিসকাউন্ট বিল (DISCOUNT BILL)' : 'DISCOUNT BILL'}
            </span>
          </div>
        )}
      </div>

      {/* 3. Bill To & Invoice Details (2 Columns) */}
      <div className="flex justify-between items-start pt-1 pb-3 text-sm sm:text-base gap-2">
        {/* Left: Customer Info */}
        <div className="space-y-0.5 min-w-0">
          <div className="font-bold text-stone-500 text-xs sm:text-sm uppercase tracking-wider">
            {bill.isTailoring ? 'Customer' : 'Bill To'}
          </div>
          <div className="font-black text-stone-900 text-base sm:text-2xl tracking-wide uppercase truncate">
            {bill.customerName || 'Cash Customer'}
          </div>
          {bill.customerPhone && (
            <div className="text-stone-700 font-semibold text-sm sm:text-base">
              Ph: {bill.customerPhone}
            </div>
          )}
          {bill.isGstBill && bill.customerGst && (
            <div className="text-stone-800 font-bold text-xs sm:text-sm">
              GSTIN: <span className="font-mono font-black text-stone-900">{bill.customerGst}</span>
            </div>
          )}
          {bill.isTailoring && bill.measurements?.garmentType && (
            <div className="text-stone-700 font-semibold text-sm sm:text-base">
              Item: <span className="font-bold text-stone-900">{bill.measurements.garmentType}</span>
            </div>
          )}
        </div>

        {/* Right: Invoice Metadata (Concise) */}
        <div className="text-right space-y-0.5 font-semibold text-stone-800 text-sm sm:text-base shrink-0">
          <div className="font-bold text-stone-900">
            {bill.isTailoring ? 'Order Info' : isBillEstimate ? 'Estimate Details' : 'Invoice Details'}
          </div>
          <div>
            {isBillEstimate ? 'Estimate No:' : 'Invoice No:'}{' '}
            <span className="font-extrabold text-stone-900">#{bill.invoiceNo}</span>
          </div>
          <div>Date: {formattedDate}</div>
          {(bill.counterName || settings.counterNumber) && (
            <div className="text-xs sm:text-sm font-semibold text-stone-700">
              {isBn ? 'কাউন্টার:' : 'Counter:'}{' '}
              <span className="font-bold text-stone-900">{bill.counterName || settings.counterNumber}</span>
            </div>
          )}
          {bill.cashierName && (
            <div className="text-xs sm:text-sm font-semibold text-stone-700">
              {isBn ? 'ক্যাশিয়ার:' : 'Cashier:'} <span className="font-bold text-stone-900">{bill.cashierName}{bill.cashierId ? ` (${bill.cashierId})` : ''}</span>
            </div>
          )}
          <div className="pt-0.5">
            {bill.isReturn ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-rose-100 text-rose-800 border border-rose-300">
                {bill.refundAmount && bill.refundAmount > 0
                  ? (isBn ? `↩️ রিফান্ড: ${currencyPrefix}${bill.refundAmount.toFixed(1)}` : `↩️ REFUND: ${currencyPrefix}${bill.refundAmount.toFixed(1)}`)
                  : (isBn ? '🔄 এক্সচেঞ্জ সম্পন্ন' : '🔄 EXCHANGE')}
              </span>
            ) : isBillEstimate ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-blue-100 text-blue-800 border border-blue-300">
                {isBn ? '📋 ESTIMATE BILL (এস্টিমেট)' : '📋 ESTIMATE BILL'}
              </span>
            ) : bill.paymentMethod === 'split' ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-indigo-100 text-indigo-800 border border-indigo-300">
                {isBn ? '🔀 SPLIT PAYMENT (মিশ্র পেমেন্ট)' : '🔀 SPLIT PAYMENT'}
              </span>
            ) : bill.paymentMethod === 'cash' ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                {isBn ? `💵 CASH (ক্যাশ মেমো${balance <= 0 ? ' - পরিশোধিত' : ''})` : `💵 CASH${balance <= 0 ? ' (PAID)' : ''}`}
              </span>
            ) : bill.paymentMethod === 'upi' ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-purple-100 text-purple-800 border border-purple-300">
                {isBn ? `📱 UPI (ইউপিআই${balance <= 0 ? ' - পরিশোধিত' : ''})` : `📱 UPI${balance <= 0 ? ' (PAID)' : ''}`}
              </span>
            ) : bill.paymentMethod === 'due' ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-rose-100 text-rose-700 border border-rose-300">
                {isBn ? '⏳ CREDIT / DUE (বাকী / ক্রেডিট)' : '⏳ CREDIT / DUE'}
              </span>
            ) : bill.paymentMethod === 'card' ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-blue-100 text-blue-800 border border-blue-300">
                {isBn ? '💳 CARD (কার্ড)' : '💳 CARD'}
              </span>
            ) : balance > 0 ? (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-rose-100 text-rose-700 border border-rose-300">
                {paidAmount > 0
                  ? `PARTIAL DUE: ${currencyPrefix}${balance.toFixed(1)}`
                  : isBn
                  ? `DUE (বাকি): ${currencyPrefix}${balance.toFixed(1)}`
                  : `DUE: ${currencyPrefix}${balance.toFixed(1)}`}
              </span>
            ) : (
              <span className="inline-block px-3 py-1 rounded text-sm sm:text-base font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                {isBn ? '✓ PAID (পরিশোধিত)' : '✓ PAID'}
              </span>
            )}
          </div>
          {bill.isTailoring && bill.deliveryDate && (
            <div className="font-bold text-stone-900 bg-stone-100 px-2 py-0.5 rounded inline-block mt-0.5 text-sm sm:text-base">
              Delivery:{' '}
              {/^\d{4}-\d{2}-\d{2}$/.test(bill.deliveryDate)
                ? bill.deliveryDate.split('-').reverse().join('-')
                : bill.deliveryDate}
            </div>
          )}
          {bill.isTailoring && bill.trialDate && (
            <div>Trial: {bill.trialDate}</div>
          )}
          {bill.isTailoring && bill.tailoringStatus && (
            <div className="text-sm sm:text-base font-extrabold text-[#8C8EE8]">
              Status:{' '}
              {bill.tailoringStatus === 'ready'
                ? 'Ready'
                : bill.tailoringStatus === 'delivered'
                ? 'Delivered'
                : 'Stitching'}
            </div>
          )}
        </div>
      </div>

      {/* 3B. Tailoring Body Measurements & Stitching Notes Box (When Tailoring Mode is Active) */}
      {bill.isTailoring &&
        bill.measurements &&
        Object.values(bill.measurements).some((v) => Boolean(v && String(v).trim())) && (
          <div className="mb-3.5 p-3.5 rounded-lg border border-stone-300 bg-stone-50/70 text-sm space-y-2.5">
            <div className="font-extrabold text-stone-900 uppercase tracking-wide flex items-center justify-between border-b border-stone-200 pb-1.5 text-sm sm:text-base">
              <span>✂️ Measurements (Inch)</span>
              {bill.measurements.garmentType && (
                <span className="font-black text-[#8C8EE8]">{bill.measurements.garmentType}</span>
              )}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center">
              {[
                { label: 'Length', val: bill.measurements.length },
                { label: 'Chest', val: bill.measurements.chest },
                { label: 'Waist', val: bill.measurements.waist },
                { label: 'Shoulder', val: bill.measurements.shoulder },
                { label: 'Sleeve', val: bill.measurements.sleeve },
                { label: 'Neck', val: bill.measurements.neck },
                { label: 'Hip', val: bill.measurements.hip },
                { label: 'Bottom', val: bill.measurements.bottom },
              ]
                .filter((m) => Boolean(m.val && String(m.val).trim()))
                .map((m) => (
                  <div
                    key={m.label}
                    className="bg-white border border-stone-200 rounded-md px-1.5 py-1.5"
                  >
                    <div className="text-xs text-stone-600 font-bold">{m.label}</div>
                    <div className="font-mono font-black text-stone-900 text-sm sm:text-base">{m.val}</div>
                  </div>
                ))}
            </div>

            {bill.measurements.designNotes && (
              <div className="pt-1 text-stone-800 text-sm sm:text-base">
                <span className="font-bold text-stone-900">Note: </span>
                <span className="font-medium">{bill.measurements.designNotes}</span>
              </div>
            )}
          </div>
        )}

      {/* 4. Table of Items: Exactly matching photo (or Total Slip Overview) */}
      {isTotalOnly ? (
        <div className="my-4 p-5 rounded-2xl bg-stone-50 border-2 border-stone-300 space-y-3">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3 flex-wrap gap-2">
            <div>
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">
                {isBn ? 'পণ্য বিবরণী / Purchase Overview' : 'Purchase Overview'}
              </span>
              <span className="text-base sm:text-lg font-black text-stone-900">
                {isBn ? 'মোট ক্রয়কৃত পণ্য / আইটেম: ' : 'Total Items Purchased: '}
                <strong className="text-[#8C8EE8] font-mono text-xl">{totalQty}</strong> {isBn ? 'টি' : 'pcs'}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold text-stone-500 uppercase block">
                {isBn ? 'পেমেন্ট অবস্থা' : 'Payment Status'}
              </span>
              <span
                className={`inline-block px-3 py-1 rounded-full text-xs font-black ${
                  balance <= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                {balance <= 0 ? (isBn ? '✓ পরিশোধিত (PAID)' : '✓ PAID') : (isBn ? '⚠️ বকেয়া (DUE)' : '⚠️ DUE')}
              </span>
            </div>
          </div>
          <p className="text-xs text-stone-500 italic font-medium">
            {isBn
              ? '* এই হিসাব স্লিপে ব্যক্তিগত পণ্যের আইটেম তালিকা ও দর গোপন রাখা হয়েছে, শুধু চূড়ান্ত টাকার হিসাব দেওয়া হয়েছে।'
              : '* Individual item names and rates are hidden on this total slip; only final calculated amount is shown.'}
          </p>
        </div>
      ) : (
        <div className="mt-1 mb-2 overflow-x-auto w-full">
          <table className="w-full text-sm sm:text-base print:text-base text-left border-collapse table-auto">
            <thead>
              <tr className="bg-[#8C8EE8] text-white print:bg-[#8C8EE8] print:text-white">
                <th className="py-2.5 px-2 sm:py-3 sm:px-3 text-left font-black text-white w-7 sm:w-10">#</th>
                <th className="py-2.5 px-2 sm:py-3 sm:px-3 text-left font-black text-white min-w-[80px]">
                  {bill.isTailoring ? 'Item' : 'Item name'}
                </th>
                <th className="py-2.5 px-2 sm:py-3 sm:px-3 text-right font-black text-white w-12 sm:w-20">
                  {bill.isTailoring ? 'Qty' : 'Qty'}
                </th>
                <th className="py-2.5 px-2 sm:py-3 sm:px-3 text-right font-black text-white w-14 sm:w-24">
                  {bill.isTailoring ? 'Rate' : 'Rate'}
                </th>
                <th className="py-2.5 px-2 sm:py-3 sm:px-3 text-right font-black text-white w-16 sm:w-28">Amount</th>
              </tr>
            </thead>
            <tbody>
              {bill.items.map((item, idx) => {
                const rawBillDiscount = bill.discount || 0;
                const eligibleSubtotal = bill.items.reduce(
                  (sum, it) => sum + (it.noDiscount ? 0 : it.total),
                  0
                );
                const itemDiscountRatio =
                  !item.noDiscount && rawBillDiscount > 0 && eligibleSubtotal > 0
                    ? rawBillDiscount / eligibleSubtotal
                    : 0;
                const netUnitPrice = Math.round(item.price * (1 - itemDiscountRatio) * 100) / 100;
                const netItemTotal = Math.round(item.total * (1 - itemDiscountRatio) * 100) / 100;

                const displayUnitPrice = item.price;
                const displayItemTotal = item.total;
                const hasDiscount = isItemStrikeDiscount && !item.noDiscount && netUnitPrice !== item.price;

                return (
                  <tr key={item.id || idx} className="bg-white border-b border-stone-100">
                    <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-left text-stone-900 font-semibold">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-left font-bold text-stone-900 break-words">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{item.name}</span>
                        {item.noDiscount && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded font-normal text-stone-500 bg-stone-100 border border-stone-200">
                            (No Disc)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-right text-stone-900 font-semibold whitespace-nowrap">
                      {item.qty}
                      {item.unit ? ` ${item.unit}` : ''}
                    </td>
                    <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-right text-stone-900 font-semibold whitespace-nowrap">
                      {hasDiscount ? (
                        <div>
                          <div className="font-bold text-stone-900">
                            {netUnitPrice.toFixed(0)}
                          </div>
                          <div className="line-through text-stone-400 text-xs sm:text-xs leading-none mt-0.5">
                            {item.price.toFixed(0)}
                          </div>
                        </div>
                      ) : (
                        <div className="font-bold text-stone-900">
                          {displayUnitPrice.toFixed(0)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-right text-stone-900 font-bold whitespace-nowrap">
                      <div>
                        {currencyPrefix}{hasDiscount ? netItemTotal.toFixed(1) : displayItemTotal.toFixed(1)}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-b-2 border-stone-800 font-extrabold text-stone-900">
                <td className="py-2.5 px-2 sm:py-3 sm:px-3"></td>
                <td className="py-2.5 px-2 sm:py-3 sm:px-3 font-black text-stone-900 text-sm sm:text-xl">Total</td>
                <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-right font-black text-stone-900 text-sm sm:text-xl">
                  {totalQty}
                </td>
                <td className="py-2.5 px-2 sm:py-3 sm:px-3"></td>
                <td className="py-2.5 px-2 sm:py-3 sm:px-3 text-right font-black text-stone-900 text-sm sm:text-xl whitespace-nowrap">
                  {isItemStrikeDiscount ? (
                    `${currencyPrefix}${bill.grandTotal.toFixed(1)}`
                  ) : (
                    `${currencyPrefix}${bill.subtotal.toFixed(1)}`
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* 5. Summary & Financials Section: Exactly matching photo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6 pt-3 sm:pt-5 pb-3 sm:pb-6">
        {/* Left: Invoice Amount in Words */}
        <div className="space-y-1 pr-0 sm:pr-2">
          <div className="font-bold text-stone-900 text-sm sm:text-lg">Invoice Amount In Words</div>
          <p className="text-sm sm:text-lg font-medium text-stone-800 leading-normal">
            {amountInWords}
          </p>
        </div>

        {/* Right: Discount, Total, Received, Balance */}
        <div className="space-y-1.5 sm:space-y-2 text-sm sm:text-base text-stone-800">
          {(isTotalOnly || discountAmount > 0) && (
            <div className="flex justify-between items-center py-0.5">
              <span className="font-medium text-stone-800">
                {isTotalOnly ? (isBn ? 'মোট পণ্যের দাম (Subtotal)' : 'Subtotal') : 'Subtotal'}
              </span>
              <span className="font-semibold text-stone-900">
                {currencyPrefix}{bill.subtotal.toFixed(1)}
              </span>
            </div>
          )}

          {discountAmount > 0 && (
            <div className="flex justify-between items-center py-0.5">
              <span className="font-medium text-stone-800">
                Discount {discountPercent > 0 ? `(${discountPercent.toFixed(1)}%)` : ''}
              </span>
              <span className="font-semibold text-rose-600">
                -{currencyPrefix}{discountAmount.toFixed(1)}
              </span>
            </div>
          )}

          {/* GST Tax Breakdown (Rendered ONLY when bill is a GST Bill and tax > 0) */}
          {bill.isGstBill && (bill.totalTaxAmount || 0) > 0 && (
            <div className="my-1.5 p-2 rounded-lg bg-stone-50 border border-stone-300 text-xs sm:text-sm space-y-1">
              <div className="font-extrabold text-stone-900 flex justify-between border-b border-stone-200 pb-1">
                <span>Tax Breakdown</span>
                <span className="text-emerald-700 font-bold">GST {bill.gstRate || 0}% ({bill.isGstInclusive ? 'Incl.' : '+Excl.'})</span>
              </div>
              {bill.taxableAmount !== undefined && (
                <div className="flex justify-between text-stone-700">
                  <span>Taxable Value</span>
                  <span className="font-mono font-bold">{currencyPrefix}{bill.taxableAmount.toFixed(1)}</span>
                </div>
              )}
              {bill.taxType === 'inter' ? (
                <div className="flex justify-between text-stone-700">
                  <span>IGST ({bill.gstRate || 0}%)</span>
                  <span className="font-mono font-bold">{currencyPrefix}{(bill.igstAmount || bill.totalTaxAmount || 0).toFixed(1)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-stone-700">
                    <span>CGST ({((bill.gstRate || 0) / 2).toFixed(1)}%)</span>
                    <span className="font-mono font-bold">{currencyPrefix}{(bill.cgstAmount || 0).toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between text-stone-700">
                    <span>SGST ({((bill.gstRate || 0) / 2).toFixed(1)}%)</span>
                    <span className="font-mono font-bold">{currencyPrefix}{(bill.sgstAmount || 0).toFixed(1)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between font-bold text-stone-900 border-t border-stone-200 pt-1">
                <span>Total Tax (GST)</span>
                <span className="font-mono font-black text-emerald-800">{currencyPrefix}{(bill.totalTaxAmount || 0).toFixed(1)}</span>
              </div>
            </div>
          )}

          {bill.loyaltyDiscount && bill.loyaltyDiscount > 0 && (
            <div className="flex justify-between items-center py-0.5 text-amber-800">
              <span className="font-semibold">
                {isBn ? `লয়ালটি রিডিম (${bill.loyaltyPointsRedeemed || 0} পয়েন্ট)` : `Loyalty Redeemed (${bill.loyaltyPointsRedeemed || 0} pts)`}
              </span>
              <span className="font-mono font-bold">
                -{currencyPrefix}{bill.loyaltyDiscount.toFixed(1)}
              </span>
            </div>
          )}

          {/* Purple Total Highlight Bar */}
          <div className="bill-total-bar bg-[#8C8EE8] text-white print:bg-[#8C8EE8] print:text-white font-black py-2.5 sm:py-3 px-3 sm:px-4 flex justify-between items-center my-1 sm:my-1.5 text-base sm:text-2xl print:text-2xl rounded-lg">
            <span>{bill.isReturn && (bill.refundAmount || 0) > 0 ? (isBn ? 'রিফান্ড টাকা' : 'Net Refund') : 'Total'}</span>
            <span>
              {currencyPrefix}{(bill.isReturn && (bill.refundAmount || 0) > 0 ? bill.refundAmount || 0 : displayedGrandTotal).toFixed(1)}
            </span>
          </div>

          {/* Payment Mode Banner & Settlement Breakdown */}
          <div className="space-y-1 pt-0.5">
            <div
              className={`flex justify-between items-center py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-lg border font-bold ${
                isBillEstimate
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : bill.paymentMethod === 'split'
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                  : bill.paymentMethod === 'cash'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : bill.paymentMethod === 'upi'
                  ? 'bg-purple-50 border-purple-200 text-purple-900'
                  : bill.paymentMethod === 'due'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-stone-50 border-stone-200 text-stone-900'
              }`}
            >
              <span className="text-xs sm:text-base">{isBn ? 'পেমেন্ট ধরন (Payment Mode)' : 'Payment Mode'}</span>
              <span className="font-black uppercase tracking-wider text-xs sm:text-base">
                {isBillEstimate
                  ? (isBn ? 'এস্টিমেট (ESTIMATE)' : 'ESTIMATE')
                  : bill.paymentMethod === 'split'
                  ? (isBn ? 'স্প্লিট (SPLIT)' : 'SPLIT')
                  : bill.paymentMethod === 'cash'
                  ? (isBn ? 'ক্যাশ (CASH)' : 'CASH')
                  : bill.paymentMethod === 'upi'
                  ? (isBn ? 'ইউপিআই (UPI)' : 'UPI')
                  : bill.paymentMethod === 'due'
                  ? (isBn ? 'ক্রেডিট / বাকি (CREDIT)' : 'CREDIT / DUE')
                  : bill.paymentMethod === 'card'
                  ? (isBn ? 'কার্ড (CARD)' : 'CARD')
                  : (bill.paymentMethod || 'CASH').toUpperCase()}
              </span>
            </div>

            {bill.paymentSplits && bill.paymentSplits.length > 0 && (
              <div className="px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 space-y-0.5 text-xs sm:text-sm">
                {bill.paymentSplits.map((sp, sIdx) => (
                  <div key={sIdx} className="flex justify-between font-semibold text-stone-700">
                    <span className="uppercase">{sp.method}</span>
                    <span className="font-mono font-bold text-stone-900">{currencyPrefix}{sp.amount.toFixed(1)}</span>
                  </div>
                ))}
              </div>
            )}

            {((bill.loyaltyPointsEarned || 0) > 0 || (bill.loyaltyPointsRedeemed || 0) > 0) && (
              <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs font-bold text-amber-900">
                <span>{isBn ? '⭐ লয়ালটি পয়েন্ট:' : '⭐ Loyalty Points:'}</span>
                <span className="font-mono">
                  +{bill.loyaltyPointsEarned || 0} {isBn ? 'অর্জিত' : 'Earned'}
                  {bill.loyaltyPointsRedeemed ? ` • -${bill.loyaltyPointsRedeemed} ${isBn ? 'ব্যবহৃত' : 'Used'}` : ''}
                </span>
              </div>
            )}

            {paidAmount > 0 && (
              <div className="flex justify-between items-center py-0.5">
                <span className="font-medium text-stone-800">
                  {bill.isTailoring ? 'Advance' : (isBn ? 'Paid / Received (পরিশোধ)' : 'Paid / Received')}
                </span>
                <span className="font-semibold text-emerald-700">
                  {currencyPrefix}{paidAmount.toFixed(1)}
                </span>
              </div>
            )}

            {!isBillEstimate && balance > 0 && (
              <div className="flex justify-between items-center py-1">
                <span className="font-bold text-rose-700 text-base sm:text-lg">
                  {bill.isTailoring ? 'Balance Due' : (isBn ? 'Balance Due (বাকি)' : 'Balance Due')}
                </span>
                <span className="font-black text-rose-700 text-lg sm:text-xl">
                  {currencyPrefix}{balance.toFixed(1)}
                </span>
              </div>
            )}

            {prevBalance > 0 && (
              <div className="mt-1.5 pt-1.5 border-t border-dashed border-amber-300 space-y-1">
                <div className="flex justify-between items-center py-0.5 text-amber-950">
                  <span className="font-semibold">
                    {isBn ? 'পুরানা ব্যালেন্স (Previous Balance)' : 'Previous Balance'}
                  </span>
                  <span className="font-bold text-rose-600">
                    +{currencyPrefix}{prevBalance.toFixed(1)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1.5 px-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 font-black">
                  <span className="text-sm sm:text-base">
                    {isBillEstimate
                      ? (isBn ? 'সর্বমোট হিসাব (নতুন + পুরানা)' : 'Total Receivable (Curr + Prev)')
                      : (isBn ? 'সর্বমোট বাকি (Net Total Due)' : 'Net Total Balance')}
                  </span>
                  <span className="text-base sm:text-xl text-rose-700">
                    {currencyPrefix}{netTotalBalance.toFixed(1)}
                  </span>
                </div>
              </div>
            )}

            {isBillEstimate && (
              <div className="text-right text-xs sm:text-sm text-blue-700 font-bold italic pt-1">
                {isBn ? '* এস্টিমেট বিল / কোটেশন (Estimate Quotation — Not a Tax Invoice)' : '* Estimate Quotation (Not a Tax Invoice)'}
              </div>
            )}
          </div>
          {/* Bottom underline */}
          <div className="border-b border-stone-800 pt-0.5"></div>
        </div>
      </div>

      {/* 6. Footer: Terms, Dynamic UPI QR (Vyapar style) & Authorized Signatory */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end pt-5 border-t border-stone-200 gap-4">
        {/* Left: Notes / Terms (disclaimer removed) */}
        <div className="space-y-1 max-w-[280px]">
          {bill.isTailoring && (
            <p className="text-xs sm:text-sm text-stone-700 font-medium leading-normal">
              Please bring this tailoring slip at the time of trial & delivery.
            </p>
          )}
        </div>

        {/* Center: Dynamic UPI Payment QR Code for Due Balance */}
        {showUpiQr && upiQrUrl && (
          <div className="flex flex-col items-center justify-center p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-center self-center sm:self-auto shadow-2xs">
            <div className="text-xs font-black text-stone-900 uppercase tracking-wider mb-1.5 flex items-center gap-1">
              <span>Scan & Pay</span>
            </div>
            <img
              src={upiQrUrl}
              alt="UPI Payment QR Code"
              className="w-28 h-28 sm:w-32 sm:h-32 object-contain bg-white p-1 rounded-lg border border-stone-200"
            />
          </div>
        )}

        {/* Right: Authorized Signatory */}
        <div className="text-center space-y-1 w-44 self-end">
          <div className="text-stone-800 text-sm sm:text-base font-semibold">
            For: <span className="font-bold text-stone-900">{storeName}</span>
          </div>

          {/* Signature Line / Space for stamp & sign */}
          <div className="h-12 border-b border-dashed border-stone-400 flex items-end justify-center pb-1">
            {/* Blank space for physical signature or stamp */}
          </div>

          <div className="font-bold text-stone-900 text-sm sm:text-base pt-1">
            Authorized Signatory
          </div>
        </div>
      </div>

      {/* 7. Bottom Center: Receipt Footer Note (রসিদের নিচের কাস্টম বার্তা) */}
      {settings.footerNote && settings.footerNote.trim() && (
        <div className="mt-4 pt-3 border-t border-dashed border-stone-300 text-center">
          <p className="text-xs sm:text-sm font-bold text-stone-800 tracking-wide">
            *** {settings.footerNote.trim()} ***
          </p>
        </div>
      )}
    </div>
  );
};
