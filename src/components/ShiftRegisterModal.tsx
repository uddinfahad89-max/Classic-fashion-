import React, { useMemo, useState } from 'react';
import {
  X,
  LockOpen,
  Lock,
  Printer,
  Wallet,
  Banknote,
  QrCode,
  CreditCard,
  RotateCcw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  History,
} from 'lucide-react';
import {
  BillInvoice,
  Language,
  ShiftRegisterSession,
  ThermalPrinterSettings,
  UserProfile,
} from '../types';
import { storageService } from '../services/storageService';
import { firebaseService } from '../services/firebaseService';
import { thermalPrinterService } from '../services/thermalPrinterService';
import { useBackHandler } from '../utils/useBackHandler';

interface ShiftRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  bills: BillInvoice[];
  settings: ThermalPrinterSettings;
  userProfile: UserProfile;
  language?: Language;
  onShiftUpdated?: (activeShift: ShiftRegisterSession | null) => void;
  onShowToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ShiftRegisterModal: React.FC<ShiftRegisterModalProps> = ({
  isOpen,
  onClose,
  bills,
  settings,
  userProfile,
  language = 'bn',
  onShiftUpdated,
  onShowToast,
}) => {
  const isBn = language === 'bn';
  const isHi = language === 'hi';
  const txt = (bn: string, en: string, hi: string) =>
    isHi ? hi : isBn ? bn : en;

  useBackHandler(
    'shiftRegisterModal',
    isOpen,
    () => {
      onClose();
      return true;
    },
    44
  );

  const [sessions, setSessions] = useState<ShiftRegisterSession[]>(() =>
    storageService.getShiftSessions()
  );
  const [openingCashInput, setOpeningCashInput] = useState('1000');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [isPrinting, setIsPrinting] = useState(false);

  const activeShift = useMemo(
    () => sessions.find((s) => s.status === 'open') || null,
    [sessions]
  );
  const pastShifts = useMemo(
    () => sessions.filter((s) => s.status === 'closed').slice(0, 12),
    [sessions]
  );

  const cashierName = storageService.getActiveCashierName(userProfile, settings);
  const operatorCode = userProfile.operatorCode || 'OP-01';
  const counterName = settings.counterNumber?.trim() || 'COUNTER 01';

  const hideCurrency =
    settings.hideCurrencySymbol ||
    settings.currencySymbol === '₹' ||
    !settings.currencySymbol;
  const sym = hideCurrency ? 'Rs ' : `${settings.currencySymbol} `;

  // Live metrics calculated since activeShift.openedAt (or today if no open shift)
  const liveMetrics = useMemo(() => {
    const startTs = activeShift
      ? activeShift.openedAt
      : new Date().setHours(0, 0, 0, 0);
    const shiftBills = bills.filter((b) => {
      if ((b.timestamp || 0) < startTs) return false;
      const isEst =
        b.paymentMethod === 'estimate' ||
        b.paymentStatus === 'ESTIMATE' ||
        Boolean(b.isEstimate);
      return !isEst;
    });

    let totalBills = 0;
    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    let dueSales = 0;
    let returnsTotal = 0;
    let grandTotal = 0;

    for (const b of shiftBills) {
      totalBills += 1;
      if (b.isReturn) {
        const refAmt = Math.max(0, Number(b.refundAmount) || Math.abs(b.grandTotal) || 0);
        returnsTotal += refAmt;
        continue;
      }

      const amt = Math.max(0, Number(b.grandTotal) || 0);
      grandTotal += amt;

      if (b.paymentMethod === 'split' && Array.isArray(b.paymentSplits) && b.paymentSplits.length > 0) {
        for (const sp of b.paymentSplits) {
          const spAmt = Math.max(0, Number(sp.amount) || 0);
          if (sp.method === 'cash') cashSales += spAmt;
          else if (sp.method === 'upi') upiSales += spAmt;
          else if (sp.method === 'card') cardSales += spAmt;
          else if (sp.method === 'due') dueSales += spAmt;
        }
        continue;
      }

      const dueAmt =
        b.paymentMethod === 'due'
          ? b.balance !== undefined
            ? Math.max(0, b.balance)
            : Math.max(0, amt - (b.paidAmount || 0))
          : Math.max(0, Number(b.balance) || 0);
      const paidAmt = Math.max(0, amt - dueAmt);
      dueSales += dueAmt;

      if (b.paymentMethod === 'upi') upiSales += paidAmt;
      else if (b.paymentMethod === 'card') cardSales += paidAmt;
      else cashSales += paidAmt;
    }

    const openingCash = activeShift ? activeShift.openingCash : 0;
    const expectedCashInDrawer = Math.max(
      0,
      Math.round((openingCash + cashSales - returnsTotal) * 100) / 100
    );

    return {
      totalBills,
      cashSales,
      upiSales,
      cardSales,
      dueSales,
      returnsTotal,
      grandTotal,
      openingCash,
      expectedCashInDrawer,
    };
  }, [bills, activeShift]);

  const parsedCounted = parseFloat(countedCashInput);
  const liveVariance = !isNaN(parsedCounted)
    ? Math.round((parsedCounted - liveMetrics.expectedCashInDrawer) * 100) / 100
    : null;

  if (!isOpen) return null;

  const formatDateTime = (ts: number) =>
    new Date(ts).toLocaleString(isBn ? 'bn-BD' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const floatAmt = Math.max(0, parseFloat(openingCashInput) || 0);
    const created = storageService.openShiftSession(
      floatAmt,
      cashierName,
      operatorCode,
      counterName
    );
    const nextList = storageService.getShiftSessions();
    setSessions(nextList);
    setCountedCashInput('');
    setCloseNotes('');
    firebaseService.syncShiftSession(created);
    onShiftUpdated?.(created);
    onShowToast?.(
      txt(
        `✓ শিফট শুরু হয়েছে (ক্যাশ ড্রয়ার: ${sym}${floatAmt})`,
        `✓ Shift opened with ${sym}${floatAmt} float`,
        `✓ शिफ्ट शुरू हो गई (${sym}${floatAmt})`
      ),
      'success'
    );
  };

  const handlePrintXReport = async () => {
    setIsPrinting(true);
    const now = new Date();
    const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${now.getFullYear()}`;
    const timeFormatted = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    await thermalPrinterService.printShiftHandoverSlip(
      {
        cashierName: activeShift?.cashierName || cashierName,
        operatorCode: activeShift?.operatorCode || operatorCode,
        counterName: activeShift?.counterName || counterName,
        date: dateFormatted,
        time: timeFormatted,
        totalBills: liveMetrics.totalBills,
        cashTotal: liveMetrics.cashSales,
        upiTotal: liveMetrics.upiSales,
        cardTotal: liveMetrics.cardSales,
        dueTotal: liveMetrics.dueSales,
        returnsTotal: liveMetrics.returnsTotal,
        openingCash: liveMetrics.openingCash,
        expectedCashInDrawer: liveMetrics.expectedCashInDrawer,
        reportType: 'X-REPORT (MID SHIFT)',
        grandTotal: liveMetrics.grandTotal,
      },
      settings
    );
    setIsPrinting(false);
  };

  const handleCloseShift = async () => {
    if (!activeShift) return;
    const counted = isNaN(parsedCounted)
      ? liveMetrics.expectedCashInDrawer
      : Math.max(0, parsedCounted);
    const closed = storageService.closeShiftSession(
      activeShift.id,
      counted,
      {
        totalBills: liveMetrics.totalBills,
        cashSales: liveMetrics.cashSales,
        upiSales: liveMetrics.upiSales,
        cardSales: liveMetrics.cardSales,
        dueSales: liveMetrics.dueSales,
        returnsTotal: liveMetrics.returnsTotal,
        expectedCashInDrawer: liveMetrics.expectedCashInDrawer,
      },
      closeNotes
    );

    if (closed) {
      setSessions(storageService.getShiftSessions());
      firebaseService.syncShiftSession(closed);
      onShiftUpdated?.(null);

      setIsPrinting(true);
      const now = new Date();
      const dateFormatted = `${String(now.getDate()).padStart(2, '0')}-${String(
        now.getMonth() + 1
      ).padStart(2, '0')}-${now.getFullYear()}`;
      const timeFormatted = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      await thermalPrinterService.printShiftHandoverSlip(
        {
          cashierName: closed.cashierName,
          operatorCode: closed.operatorCode,
          counterName: closed.counterName,
          date: dateFormatted,
          time: timeFormatted,
          totalBills: closed.totalBills || 0,
          cashTotal: closed.cashSales || 0,
          upiTotal: closed.upiSales || 0,
          cardTotal: closed.cardSales || 0,
          dueTotal: closed.dueSales || 0,
          returnsTotal: closed.returnsTotal || 0,
          openingCash: closed.openingCash,
          expectedCashInDrawer: closed.expectedCashInDrawer,
          actualCashCounted: closed.actualCashCounted,
          variance: closed.variance,
          reportType: 'Z-REPORT (SHIFT CLOSE)',
          grandTotal:
            (closed.cashSales || 0) +
            (closed.upiSales || 0) +
            (closed.cardSales || 0) +
            (closed.dueSales || 0),
        },
        settings
      );
      setIsPrinting(false);

      onShowToast?.(
        txt(
          '✓ শিফট ক্লোজ (Z-Report) সম্পন্ন ও প্রিন্ট হয়েছে!',
          '✓ Shift closed & Z-Report generated!',
          '✓ शिफ्ट बंद और Z-रिपोर्ट तैयार!'
        ),
        'success'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 bg-stone-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeShift
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
              }`}
            >
              {activeShift ? (
                <LockOpen className="w-4.5 h-4.5" />
              ) : (
                <Lock className="w-4.5 h-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {txt(
                  'কাউন্টার ক্যাশ রেজিস্টার ও শিফট (X / Z-Report)',
                  'Counter Cash Register & Shift (X / Z-Report)',
                  'काउंटर कैश रजिस्टर और शिफ्ट'
                )}
              </h3>
              <p className="text-[11px] text-stone-300 font-mono truncate">
                {counterName} • {cashierName} ({operatorCode})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 bg-stone-50/50">
          {!activeShift ? (
            <form
              onSubmit={handleOpenShift}
              className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-stone-900">
                    {txt(
                      'নতুন শিফট ও ক্যাশ ড্রয়ার শুরু করুন',
                      'Open Counter Shift & Cash Drawer',
                      'नई शिफ्ट और कैश ड्रॉअर शुरू करें'
                    )}
                  </h4>
                  <p className="text-xs text-stone-500">
                    {txt(
                      'শিফটের শুরুতে ড্রয়ারে থাকা খুচরা টাকা (Opening Float) লিখুন।',
                      'Enter starting cash float in the register drawer.',
                      'शिफ्ट की शुरुआत में ड्रॉअर में मौजूद नकद राशि लिखें।'
                    )}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-stone-100 border border-stone-200 text-[11px] font-bold text-stone-600 shrink-0">
                  {txt('বন্ধ আছে', 'CLOSED', 'बंद')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {txt('ওপেনিং ক্যাশ ড্রয়ার (Opening Float)', 'Opening Cash Float', 'ओपनिंग कैश')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    placeholder="1000"
                    className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-white text-sm font-mono tabular-nums font-bold text-stone-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LockOpen className="w-4 h-4 shrink-0" />
                  <span>{txt('শিফট চালু করুন', 'Open Register', 'शिफ्ट खोलें')}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-stone-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                      {txt('চলমান শিফট (OPEN)', 'SHIFT OPEN', 'शिफ्ट चालू')}
                    </span>
                    <span className="text-xs font-mono text-stone-500">
                      {formatDateTime(activeShift.openedAt)}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1">
                    {txt('ক্যাশিয়ার:', 'Cashier:', 'कैशियर:')}{' '}
                    <strong className="text-stone-900">{activeShift.cashierName}</strong> •{' '}
                    {activeShift.counterName}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isPrinting}
                  onClick={handlePrintXReport}
                  className="h-10 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>{txt('X-রিপোর্ট প্রিন্ট', 'Print X-Report', 'X-रिपोर्ट प्रिंट')}</span>
                </button>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5 text-stone-500" />
                    <span>{txt('ওপেনিং ক্যাশ', 'Opening Float', 'ओपनिंग कैश')}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-stone-900 mt-1">
                    {sym}
                    {liveMetrics.openingCash.toFixed(0)}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                    <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{txt('ক্যাশ বিক্রয়', 'Cash Sales', 'नकद बिक्री')}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-emerald-700 mt-1">
                    {sym}
                    {liveMetrics.cashSales.toFixed(0)}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-purple-600" />
                    <span>{txt('UPI / ডিজিটাল', 'UPI Sales', 'UPI बिक्री')}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-purple-700 mt-1">
                    {sym}
                    {liveMetrics.upiSales.toFixed(0)}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                    <span>{txt('কার্ড বিক্রয়', 'Card Sales', 'कार्ड बिक्री')}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-blue-700 mt-1">
                    {sym}
                    {liveMetrics.cardSales.toFixed(0)}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>{txt('বাকি (Due)', 'Credit / Due', 'उधार (Due)')}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-amber-700 mt-1">
                    {sym}
                    {liveMetrics.dueSales.toFixed(0)}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    <span>{txt('রিটার্ন / রিফান্ড', 'Returns / Refunds', 'रिटर्न / रिफंड')}</span>
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-rose-700 mt-1">
                    -{sym}
                    {liveMetrics.returnsTotal.toFixed(0)}
                  </div>
                </div>
              </div>

              {/* Expected Drawer Summary */}
              <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/70 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-xs font-bold text-blue-900 block">
                    {txt(
                      'ড্রয়ারে প্রত্যাশিত নগদ টাকা (Expected Cash in Drawer)',
                      'Expected Cash in Drawer (Float + Cash - Refunds)',
                      'ड्रॉअर में अपेक्षित नकद राशि'
                    )}
                  </span>
                  <span className="text-[11px] text-blue-700 font-mono tabular-nums">
                    {liveMetrics.totalBills} {txt('টি বিল', 'Bills', 'बिल')} •{' '}
                    {txt('মোট সেল:', 'Total Sales:', 'कुल बिक्री:')} {sym}
                    {liveMetrics.grandTotal.toFixed(0)}
                  </span>
                </div>
                <div className="text-xl font-mono tabular-nums font-black text-blue-950">
                  {sym}
                  {liveMetrics.expectedCashInDrawer.toFixed(2)}
                </div>
              </div>

              {/* Close Shift (Z-Report) Section */}
              <div className="pt-3 border-t border-stone-200 space-y-3">
                <h5 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  {txt('শিফট ক্লোজ ও ক্যাশ মিলিয়ে নেওয়া (Z-Report)', 'Close Shift & Drawer Reconciliation', 'शिफ्ट बंद करें (Z-रिपोर्ट)')}
                </h5>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {txt('হাতে গুনে পাওয়া ক্যাশ (Counted Cash)', 'Actual Counted Cash in Drawer', 'गिना गया नकद')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={countedCashInput}
                      onChange={(e) => setCountedCashInput(e.target.value)}
                      placeholder={liveMetrics.expectedCashInDrawer.toFixed(2)}
                      className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-white text-sm font-mono tabular-nums font-bold focus:outline-none focus:border-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      {txt('হ্যান্ডওভার নোট (ঐচ্ছিক)', 'Shift Notes (Optional)', 'नोट (वैकल्पिक)')}
                    </label>
                    <input
                      type="text"
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder={txt('যেমন: সব হিসাব ঠিক আছে', 'e.g. All tallies verified', 'जैसे: सभी हिसाब सही')}
                      className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-white text-xs font-medium focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </div>

                {liveVariance !== null && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between ${
                      Math.abs(liveVariance) < 1
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      {Math.abs(liveVariance) < 1 ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                      )}
                      <span>
                        {txt('পার্থক্য (Over / Short):', 'Drawer Variance (Over / Short):', 'अंतर (Over / Short):')}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-black">
                      {liveVariance >= 0 ? '+' : '-'}
                      {sym}
                      {Math.abs(liveVariance).toFixed(2)}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isPrinting}
                  onClick={handleCloseShift}
                  className="w-full h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {txt(
                      'শিফট ক্লোজ করুন ও Z-রিপোর্ট প্রিন্ট দিন',
                      'Close Shift & Print Z-Report',
                      'शिफ्ट बंद करें व Z-रिपोर्ट प्रिंट करें'
                    )}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Recent Closed Shifts */}
          {pastShifts.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex items-center gap-2 text-xs font-bold text-stone-700">
                <History className="w-4 h-4 text-stone-500" />
                <span>{txt('পূর্বের শিফট ইতিহাস (Z-Reports)', 'Closed Shift History (Z-Reports)', 'पिछली शिफ्ट इतिहास')}</span>
              </div>
              <div className="divide-y divide-stone-100 max-h-60 overflow-y-auto">
                {pastShifts.map((sh) => {
                  const variance = sh.variance || 0;
                  return (
                    <div
                      key={sh.id}
                      className="p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-stone-900 truncate">
                          {sh.counterName} • {sh.cashierName}
                        </div>
                        <div className="text-[11px] text-stone-500 font-mono">
                          {formatDateTime(sh.openedAt)} →{' '}
                          {sh.closedAt ? formatDateTime(sh.closedAt) : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <div className="font-bold text-stone-900">
                          {sym}
                          {(sh.actualCashCounted || 0).toFixed(0)}{' '}
                          <span className="text-[10px] text-stone-400">
                            ({sh.totalBills || 0} bills)
                          </span>
                        </div>
                        <div
                          className={`text-[11px] font-bold ${
                            Math.abs(variance) < 1 ? 'text-emerald-600' : 'text-amber-700'
                          }`}
                        >
                          {variance >= 0 ? '+' : '-'}
                          {sym}
                          {Math.abs(variance).toFixed(0)} diff
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
