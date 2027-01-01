import React, { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Download,
  Printer,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Receipt,
  TrendingUp,
  Search,
  ShoppingBag,
  FileText,
  CreditCard,
} from 'lucide-react';
import {
  BillInvoice,
  CashEntry,
  Language,
  PurchaseTrip,
  ThermalPrinterSettings,
  UserProfile,
} from '../types';
import { useBackHandler } from '../utils/useBackHandler';
import { exportMonthlyReportToExcel } from '../utils/barcodeUtils';

interface MonthlyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  bills: BillInvoice[];
  entries: CashEntry[];
  purchaseTrips?: PurchaseTrip[];
  settings: ThermalPrinterSettings;
  language?: Language;
  userProfile?: UserProfile;
  initialMonth?: string; // YYYY-MM
}

type MonthlyTabView = 'daily' | 'bills' | 'cashbook';

const getCurrentMonthCode = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const shiftMonthCode = (monthCode: string, delta: number): string => {
  const [yStr, mStr] = monthCode.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const formatMonthLabel = (monthCode: string, isBn: boolean): string => {
  const [yStr, mStr] = monthCode.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || new Date().getMonth() + 1) - 1;
  const d = new Date(y, m, 1);
  return d.toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });
};

export const MonthlyReportModal: React.FC<MonthlyReportModalProps> = ({
  isOpen,
  onClose,
  bills,
  entries,
  purchaseTrips = [],
  settings,
  language = 'bn',
  initialMonth,
}) => {
  const isBn = language === 'bn';

  useBackHandler(
    'monthlyReportModal',
    isOpen,
    () => {
      onClose();
      return true;
    },
    46
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(() => initialMonth || getCurrentMonthCode());
  const [activeView, setActiveView] = useState<MonthlyTabView>('daily');
  const [showAllDaysOfMonth, setShowAllDaysOfMonth] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPrintingReport, setIsPrintingReport] = useState(false);
  const [showFooterBreakdown, setShowFooterBreakdown] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('monthly_report_show_footer_totals_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('monthly_report_show_footer_totals_v1', showFooterBreakdown ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [showFooterBreakdown]);

  useEffect(() => {
    if (isOpen && initialMonth) {
      setSelectedMonth(initialMonth);
    }
  }, [isOpen, initialMonth]);

  const hideCurrency =
    settings.hideCurrencySymbol ||
    settings.currencySymbol === '₹' ||
    !settings.currencySymbol;
  const sym = hideCurrency ? 'Rs ' : `${settings.currencySymbol} `;

  const formatMoney = (amount: number): string => {
    const abs = Math.round(Math.abs(amount)).toLocaleString('en-IN');
    return `${amount < 0 ? '-' : ''}${sym}${abs}`;
  };

  const parsedYM = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthIndex = (Number(mStr) || new Date().getMonth() + 1) - 1;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    return { year, monthIndex, daysInMonth };
  }, [selectedMonth]);

  const monthLabel = useMemo(
    () => formatMonthLabel(selectedMonth, isBn),
    [selectedMonth, isBn]
  );

  const isInSelectedMonth = (timestamp: number): boolean => {
    const d = new Date(timestamp);
    return d.getFullYear() === parsedYM.year && d.getMonth() === parsedYM.monthIndex;
  };

  // All bills in selected month
  const monthlyBills = useMemo(() => {
    return bills
      .filter((b) => isInSelectedMonth(b.timestamp))
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [bills, parsedYM]);

  // All manual cash entries in selected month (excluding POS mirror rows to avoid double counting)
  const monthlyEntries = useMemo(() => {
    return entries
      .filter(
        (e) =>
          !e.note?.startsWith('POS ') &&
          !e.note?.startsWith('Advance/Part ') &&
          !e.note?.startsWith('Advance on Sale #') &&
          isInSelectedMonth(e.timestamp)
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [entries, parsedYM]);

  // All wholesale purchase trips in selected month
  const monthlyPurchases = useMemo(() => {
    return purchaseTrips.filter((trip) => {
      if (trip.timestamp && isInSelectedMonth(trip.timestamp)) {
        return true;
      }
      return false;
    });
  }, [purchaseTrips, parsedYM]);

  // Monthly financial summary (matches Daybook + Sale Report numbers)
  const summary = useMemo(() => {
    let salesCount = 0;
    let totalBilledSales = 0;
    let paidBilledSales = 0;
    let dueSales = 0;
    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    let estimateCount = 0;
    let estimateTotal = 0;
    let daybookBilledCashIn = 0;

    for (const b of monthlyBills) {
      const amount = Number(b.grandTotal) || 0;
      const isEst =
        b.paymentMethod === 'estimate' ||
        b.paymentStatus === 'ESTIMATE' ||
        Boolean(b.isEstimate);

      if (b.isReturn) {
        const refundAmt = Number(b.refundAmount) || 0;
        if (refundAmt > 0) {
          totalBilledSales -= refundAmt;
          paidBilledSales -= refundAmt;
          cashSales -= refundAmt;
          daybookBilledCashIn -= refundAmt;
        } else {
          totalBilledSales += amount;
          paidBilledSales += Number(b.paidAmount) || amount;
          cashSales += Number(b.paidAmount) || amount;
          daybookBilledCashIn += Number(b.paidAmount) || amount;
        }
        continue;
      }

      // Daybook cash-in counts all non-due bills (matching CashbookTab)
      if (b.paymentMethod === 'split' && b.paymentSplits && b.paymentSplits.length > 0) {
        for (const sp of b.paymentSplits) {
          if (sp.method !== 'due') {
            daybookBilledCashIn += Number(sp.amount) || 0;
          }
        }
      } else if (b.paymentMethod !== 'due') {
        daybookBilledCashIn += amount;
      }

      if (isEst) {
        estimateCount += 1;
        estimateTotal += amount;
        continue;
      }

      salesCount += 1;
      totalBilledSales += amount;

      const isDue =
        b.paymentMethod === 'due' ||
        b.paymentStatus === 'DUE' ||
        b.paymentStatus === 'PARTIAL' ||
        (b.balance !== undefined && b.balance > 0);

      let dueAmt = 0;
      if (isDue) {
        const rawDue =
          b.balance !== undefined && b.balance > 0
            ? b.balance
            : Math.max(0, amount - (b.paidAmount || 0));
        dueAmt = rawDue > 0 ? rawDue : amount;
        dueSales += dueAmt;
      }

      const paidAmt = Math.max(0, amount - dueAmt);
      paidBilledSales += paidAmt;

      if (b.paymentMethod === 'split' && b.paymentSplits && b.paymentSplits.length > 0) {
        for (const sp of b.paymentSplits) {
          const spAmt = Number(sp.amount) || 0;
          if (sp.method === 'upi') upiSales += spAmt;
          else if (sp.method === 'card') cardSales += spAmt;
          else if (sp.method === 'cash') cashSales += spAmt;
        }
      } else if (b.paymentMethod === 'upi') {
        upiSales += paidAmt;
      } else if (b.paymentMethod === 'card') {
        cardSales += paidAmt;
      } else {
        cashSales += paidAmt;
      }
    }

    let manualIncome = 0;
    let manualIncomeCount = 0;
    let totalCashOut = 0;
    let expenseCount = 0;

    for (const e of monthlyEntries) {
      if (e.type === 'Income') {
        manualIncome += Number(e.amount) || 0;
        manualIncomeCount += 1;
      } else {
        totalCashOut += Number(e.amount) || 0;
        expenseCount += 1;
      }
    }

    const totalCashIn = daybookBilledCashIn + manualIncome;
    const netCash = totalCashIn - totalCashOut;
    const purchaseTripsTotal = monthlyPurchases.reduce(
      (sum, t) => sum + (Number(t.totalSpent) || 0),
      0
    );

    return {
      salesCount,
      totalBilledSales,
      paidBilledSales,
      dueSales,
      cashSales,
      upiSales,
      cardSales,
      estimateCount,
      estimateTotal,
      daybookBilledCashIn,
      manualIncome,
      manualIncomeCount,
      totalCashIn,
      totalCashOut,
      expenseCount,
      netCash,
      purchaseTripsTotal,
      purchaseTripsCount: monthlyPurchases.length,
    };
  }, [monthlyBills, monthlyEntries, monthlyPurchases]);

  // Day-by-Day breakdown across the selected month
  const dailyRows = useMemo(() => {
    const map = new Map<
      number,
      {
        day: number;
        dateLabel: string;
        billsCount: number;
        billedSales: number;
        paidBilledSales: number;
        dueSales: number;
        daybookBilledIn: number;
        manualIncome: number;
        totalCashIn: number;
        totalCashOut: number;
        netCash: number;
      }
    >();

    const makeDateLabel = (day: number) => {
      const d = new Date(parsedYM.year, parsedYM.monthIndex, day);
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
      });
    };

    for (let day = 1; day <= parsedYM.daysInMonth; day++) {
      map.set(day, {
        day,
        dateLabel: makeDateLabel(day),
        billsCount: 0,
        billedSales: 0,
        paidBilledSales: 0,
        dueSales: 0,
        daybookBilledIn: 0,
        manualIncome: 0,
        totalCashIn: 0,
        totalCashOut: 0,
        netCash: 0,
      });
    }

    for (const b of monthlyBills) {
      const day = new Date(b.timestamp).getDate();
      const row = map.get(day);
      if (!row) continue;
      const amount = Number(b.grandTotal) || 0;
      const isEst =
        b.paymentMethod === 'estimate' ||
        b.paymentStatus === 'ESTIMATE' ||
        Boolean(b.isEstimate);

      if (b.isReturn) {
        const refundAmt = Number(b.refundAmount) || 0;
        row.billsCount += 1;
        if (refundAmt > 0) {
          row.billedSales -= refundAmt;
          row.paidBilledSales -= refundAmt;
          row.daybookBilledIn -= refundAmt;
        } else {
          row.billedSales += amount;
          row.paidBilledSales += Number(b.paidAmount) || amount;
          row.daybookBilledIn += Number(b.paidAmount) || amount;
        }
        continue;
      }

      if (b.paymentMethod === 'split' && b.paymentSplits && b.paymentSplits.length > 0) {
        for (const sp of b.paymentSplits) {
          if (sp.method !== 'due') {
            row.daybookBilledIn += Number(sp.amount) || 0;
          }
        }
      } else if (b.paymentMethod !== 'due') {
        row.daybookBilledIn += amount;
      }

      if (!isEst) {
        row.billsCount += 1;
        row.billedSales += amount;
        const isDue =
          b.paymentMethod === 'due' ||
          b.paymentStatus === 'DUE' ||
          b.paymentStatus === 'PARTIAL' ||
          (b.balance !== undefined && b.balance > 0);
        if (isDue) {
          const rawDue =
            b.balance !== undefined && b.balance > 0
              ? b.balance
              : Math.max(0, amount - (b.paidAmount || 0));
          const dueAmt = rawDue > 0 ? rawDue : amount;
          row.dueSales += dueAmt;
          row.paidBilledSales += Math.max(0, amount - dueAmt);
        } else {
          row.paidBilledSales += amount;
        }
      } else {
        row.billsCount += 1;
      }
    }

    for (const e of monthlyEntries) {
      const day = new Date(e.timestamp).getDate();
      const row = map.get(day);
      if (!row) continue;
      const amount = Number(e.amount) || 0;
      if (e.type === 'Income') {
        row.manualIncome += amount;
      } else {
        row.totalCashOut += amount;
      }
    }

    const result = Array.from(map.values()).map((row) => {
      const totalCashIn = row.daybookBilledIn + row.manualIncome;
      return {
        ...row,
        totalCashIn,
        netCash: totalCashIn - row.totalCashOut,
      };
    });

    if (showAllDaysOfMonth) return result;
    return result.filter(
      (r) => r.billsCount > 0 || r.totalCashIn > 0 || r.totalCashOut > 0
    );
  }, [monthlyBills, monthlyEntries, parsedYM, showAllDaysOfMonth]);

  const filteredMonthlyBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return monthlyBills;
    return monthlyBills.filter(
      (b) =>
        b.invoiceNo.toLowerCase().includes(q) ||
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.customerPhone || '').toLowerCase().includes(q) ||
        b.paymentMethod.toLowerCase().includes(q)
    );
  }, [monthlyBills, searchQuery]);

  const filteredMonthlyEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return monthlyEntries;
    return monthlyEntries.filter(
      (e) =>
        (e.note || '').toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q) ||
        String(e.amount).includes(q)
    );
  }, [monthlyEntries, searchQuery]);

  const handleDownloadExcel = () => {
    const transactions = [
      ...monthlyBills.map((b) => ({
        timestamp: b.timestamp,
        dateTime: new Date(b.timestamp).toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
        category:
          b.paymentMethod === 'estimate' || b.isEstimate
            ? 'Estimate'
            : 'Sale Bill',
        title: `#${b.invoiceNo}${b.customerName ? ` - ${b.customerName}` : ''}`,
        mode: b.paymentMethod.toUpperCase(),
        amount: b.grandTotal,
      })),
      ...monthlyEntries.map((e) => ({
        timestamp: e.timestamp,
        dateTime: new Date(e.timestamp).toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
        category: e.type === 'Income' ? 'Cash In' : 'Expense (Out)',
        title: e.note || (e.type === 'Income' ? 'Cash In' : 'Expense'),
        mode: 'CASHBOOK',
        amount: e.amount,
      })),
    ].sort((a, b) => b.timestamp - a.timestamp);

    exportMonthlyReportToExcel({
      storeName: settings.storeName || 'My Store',
      monthLabel,
      monthCode: selectedMonth,
      summary: {
        salesCount: summary.salesCount,
        totalBilledSales: summary.totalBilledSales,
        paidBilledSales: summary.paidBilledSales,
        dueSales: summary.dueSales,
        cashSales: summary.cashSales,
        upiSales: summary.upiSales,
        cardSales: summary.cardSales,
        estimateCount: summary.estimateCount,
        estimateTotal: summary.estimateTotal,
        manualIncome: summary.manualIncome,
        totalCashIn: summary.totalCashIn,
        totalCashOut: summary.totalCashOut,
        netCash: summary.netCash,
        purchaseTripsTotal: summary.purchaseTripsTotal,
      },
      dailyRows: dailyRows.map((r) => ({
        dateLabel: r.dateLabel,
        billsCount: r.billsCount,
        billedSales: r.billedSales,
        paidBilledSales: r.paidBilledSales,
        dueSales: r.dueSales,
        manualIncome: r.manualIncome,
        totalCashIn: r.totalCashIn,
        totalCashOut: r.totalCashOut,
        netCash: r.netCash,
      })),
      transactions: transactions.map(({ dateTime, category, title, mode, amount }) => ({
        dateTime,
        category,
        title,
        mode,
        amount,
      })),
    });
  };

  useEffect(() => {
    if (!isPrintingReport) return;

    const cleanup = () => setIsPrintingReport(false);
    window.addEventListener('afterprint', cleanup);
    const timer = window.setTimeout(() => {
      window.print();
    }, 80);
    const fallbackTimer = window.setTimeout(() => {
      setIsPrintingReport(false);
    }, 60000);

    return () => {
      window.removeEventListener('afterprint', cleanup);
      window.clearTimeout(timer);
      window.clearTimeout(fallbackTimer);
    };
  }, [isPrintingReport]);

  if (!isOpen) return null;

  const currentMonthCode = getCurrentMonthCode();

  const printPortal =
    isPrintingReport &&
    typeof document !== 'undefined' &&
    createPortal(
      <div id="monthly-report-print-root" className="active-print bg-white text-black p-4 font-sans">
        <div className="border-b-2 border-black pb-3 mb-3 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-black uppercase">
              {settings.storeName || (isBn ? 'আমার দোকান' : 'MY STORE')}
            </h1>
            {settings.storeAddress && <p className="text-xs">{settings.storeAddress}</p>}
            {settings.storePhone && <p className="text-xs">Tel: {settings.storePhone}</p>}
          </div>
          <div className="text-right">
            <h2 className="text-base font-black">
              {isBn ? 'মাসিক হিসাব রিপোর্ট' : 'MONTHLY BUSINESS REPORT'}
            </h2>
            <p className="text-sm font-bold">{monthLabel}</p>
            <p className="text-[11px] text-stone-600">
              {isBn ? 'প্রিন্ট:' : 'Generated:'}{' '}
              {new Date().toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 mb-3 text-xs">
          <div className="border border-black p-2 rounded">
            <div className="font-bold">{isBn ? 'মোট বিক্রি (Bills)' : 'Total Sales'}</div>
            <div className="text-base font-black">{formatMoney(summary.totalBilledSales)}</div>
            <div className="text-[10px]">{summary.salesCount} Bills</div>
          </div>
          <div className="border border-black p-2 rounded">
            <div className="font-bold">{isBn ? 'মোট ক্যাশ ইন' : 'Total Cash In'}</div>
            <div className="text-base font-black">{formatMoney(summary.totalCashIn)}</div>
            <div className="text-[10px]">
              Bills + {formatMoney(summary.manualIncome)} In
            </div>
          </div>
          <div className="border border-black p-2 rounded">
            <div className="font-bold">{isBn ? 'মোট খরচ (Out)' : 'Total Expenses'}</div>
            <div className="text-base font-black">{formatMoney(summary.totalCashOut)}</div>
            <div className="text-[10px]">{summary.expenseCount} Entries</div>
          </div>
          <div className="border border-black p-2 rounded">
            <div className="font-bold">{isBn ? 'নেট ক্যাশ ব্যালেন্স' : 'Net Cash'}</div>
            <div className="text-base font-black">{formatMoney(summary.netCash)}</div>
            <div className="text-[10px]">
              Due: {formatMoney(summary.dueSales)}
            </div>
          </div>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-y-2 border-black bg-stone-100">
              <th className="text-left py-1.5 px-1">{isBn ? 'তারিখ' : 'Date'}</th>
              <th className="text-right py-1.5 px-1">{isBn ? 'বিল' : 'Bills'}</th>
              <th className="text-right py-1.5 px-1">{isBn ? 'বিক্রি' : 'Billed Sales'}</th>
              <th className="text-right py-1.5 px-1">{isBn ? 'অন্যান্য জমা' : 'Manual In'}</th>
              <th className="text-right py-1.5 px-1">{isBn ? 'মোট ক্যাশ ইন' : 'Total In'}</th>
              <th className="text-right py-1.5 px-1">{isBn ? 'খরচ' : 'Cash Out'}</th>
              <th className="text-right py-1.5 px-1">{isBn ? 'নেট' : 'Net Cash'}</th>
            </tr>
          </thead>
          <tbody>
            {dailyRows.map((row) => (
              <tr key={row.day} className="border-b border-stone-300">
                <td className="py-1 px-1 font-semibold">{row.dateLabel}</td>
                <td className="py-1 px-1 text-right font-mono">{row.billsCount}</td>
                <td className="py-1 px-1 text-right font-mono">{formatMoney(row.billedSales)}</td>
                <td className="py-1 px-1 text-right font-mono">{formatMoney(row.manualIncome)}</td>
                <td className="py-1 px-1 text-right font-mono font-bold">{formatMoney(row.totalCashIn)}</td>
                <td className="py-1 px-1 text-right font-mono">{formatMoney(row.totalCashOut)}</td>
                <td className="py-1 px-1 text-right font-mono font-bold">{formatMoney(row.netCash)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black font-black">
              <td className="py-1.5 px-1">{isBn ? 'সর্বমোট' : 'TOTAL'}</td>
              <td className="py-1.5 px-1 text-right font-mono">{summary.salesCount}</td>
              <td className="py-1.5 px-1 text-right font-mono">{formatMoney(summary.totalBilledSales)}</td>
              <td className="py-1.5 px-1 text-right font-mono">{formatMoney(summary.manualIncome)}</td>
              <td className="py-1.5 px-1 text-right font-mono">{formatMoney(summary.totalCashIn)}</td>
              <td className="py-1.5 px-1 text-right font-mono">{formatMoney(summary.totalCashOut)}</td>
              <td className="py-1.5 px-1 text-right font-mono">{formatMoney(summary.netCash)}</td>
            </tr>
          </tfoot>
        </table>
      </div>,
      document.body
    );

  return (
    <>
      {printPortal}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
        <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-3xl overflow-hidden my-auto flex flex-col max-h-[93vh]">
          {/* Header */}
          <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-gradient-to-r from-blue-700 via-indigo-700 to-teal-600 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/20">
                <Calendar className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
                  {isBn ? 'মাসিক হিসাব রিপোর্ট (Monthly Report)' : 'Monthly Business Report'}
                </h2>
                <p className="text-[11px] text-blue-100 truncate">
                  {monthLabel} • {isBn ? 'বিক্রি, ক্যাশ ইন, খরচ ও প্রতিদিনের সারাংশ' : 'Sales, Cash In, Expenses & Daily Summary'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                title={isBn ? 'মাসিক এক্সেল রিপোর্ট ডাউনলোড করুন' : 'Download Monthly Excel'}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'এক্সেল' : 'Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPrintingReport(true)}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title={isBn ? 'রিপোর্ট প্রিন্ট / PDF করুন' : 'Print / Save PDF'}
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'প্রিন্ট' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Month Selector Strip */}
          <div className="px-4 py-2.5 bg-stone-100/90 border-b border-stone-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthCode(m, -1))}
                className="w-8 h-8 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 flex items-center justify-center text-stone-700 cursor-pointer"
                title={isBn ? 'আগের মাস' : 'Previous Month'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="bg-white border border-stone-300 rounded-xl px-2.5 py-1 text-xs sm:text-sm font-bold text-stone-900 font-mono focus:outline-none focus:border-blue-500 cursor-pointer"
              />

              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthCode(m, 1))}
                className="w-8 h-8 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 flex items-center justify-center text-stone-700 cursor-pointer"
                title={isBn ? 'পরের মাস' : 'Next Month'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {selectedMonth !== currentMonthCode && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonthCode)}
                  className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {isBn ? 'চলতি মাস' : 'This Month'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonthCode(currentMonthCode, -1))}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer border transition-colors ${
                  selectedMonth === shiftMonthCode(currentMonthCode, -1)
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {isBn ? 'গত মাস' : 'Last Month'}
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 bg-stone-50/70">
            {/* 4 Hero Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* Total Sales */}
              <div className="bg-white p-3 rounded-2xl border border-blue-200/80 shadow-2xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wide">
                    {isBn ? 'মোট বিক্রি' : 'Total Sales'}
                  </span>
                  <TrendingUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                </div>
                <div className="text-base sm:text-lg font-black font-mono text-stone-900 mt-1 truncate">
                  {formatMoney(summary.totalBilledSales)}
                </div>
                <div className="text-[10px] text-stone-500 mt-0.5 truncate">
                  {summary.salesCount} {isBn ? 'টি বিল' : 'sale bills'}
                </div>
              </div>

              {/* Total Cash In */}
              <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-3 rounded-2xl shadow-sm border border-emerald-500/40">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-emerald-100 uppercase tracking-wide">
                    {isBn ? 'মোট ক্যাশ ইন' : 'Total Cash In'}
                  </span>
                  <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                </div>
                <div className="text-base sm:text-lg font-black font-mono mt-1 truncate">
                  +{formatMoney(summary.totalCashIn)}
                </div>
                <div className="text-[10px] text-emerald-100 mt-0.5 truncate">
                  {isBn
                    ? `জমা: ${formatMoney(summary.manualIncome)}`
                    : `Manual: ${formatMoney(summary.manualIncome)}`}
                </div>
              </div>

              {/* Total Cash Out */}
              <div className="bg-gradient-to-br from-rose-600 to-pink-700 text-white p-3 rounded-2xl shadow-sm border border-rose-500/40">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-rose-100 uppercase tracking-wide">
                    {isBn ? 'মোট খরচ (Out)' : 'Total Expenses'}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-rose-200 shrink-0" />
                </div>
                <div className="text-base sm:text-lg font-black font-mono mt-1 truncate">
                  -{formatMoney(summary.totalCashOut)}
                </div>
                <div className="text-[10px] text-rose-100 mt-0.5 truncate">
                  {summary.expenseCount} {isBn ? 'টি খরচ এন্ট্রি' : 'expense entries'}
                </div>
              </div>

              {/* Net Cash Balance */}
              <div className="bg-white p-3 rounded-2xl border border-stone-200 shadow-2xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wide">
                    {isBn ? 'নেট ক্যাশ' : 'Net Balance'}
                  </span>
                  <Wallet className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                </div>
                <div
                  className={`text-base sm:text-lg font-black font-mono mt-1 truncate ${
                    summary.netCash >= 0 ? 'text-stone-900' : 'text-rose-600'
                  }`}
                >
                  {summary.netCash >= 0 ? '+' : ''}
                  {formatMoney(summary.netCash)}
                </div>
                <div className="text-[10px] text-amber-700 font-semibold mt-0.5 truncate">
                  {isBn ? `বাকি: ${formatMoney(summary.dueSales)}` : `Due: ${formatMoney(summary.dueSales)}`}
                </div>
              </div>
            </div>

            {/* Payment Mode & Additional Monthly Breakdown */}
            <div className="bg-white rounded-2xl border border-stone-200/90 p-3 sm:p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-stone-800 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{isBn ? 'পেমেন্ট ও হিসাবের ধরন অনুযায়ী ভাগ' : 'Monthly Payment & Mode Breakdown'}</span>
                </span>
                {summary.purchaseTripsCount > 0 && (
                  <span className="text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                    <ShoppingBag className="w-3 h-3" />
                    {isBn
                      ? `পাইকারি কেনা: ${formatMoney(summary.purchaseTripsTotal)}`
                      : `Purchases: ${formatMoney(summary.purchaseTripsTotal)}`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl px-2.5 py-2">
                  <span className="text-[10px] font-bold text-emerald-800 block">Cash</span>
                  <span className="font-mono font-black text-emerald-700">
                    {formatMoney(summary.cashSales)}
                  </span>
                </div>
                <div className="bg-blue-50/70 border border-blue-100 rounded-xl px-2.5 py-2">
                  <span className="text-[10px] font-bold text-blue-800 block">UPI / Online</span>
                  <span className="font-mono font-black text-blue-700">
                    {formatMoney(summary.upiSales)}
                  </span>
                </div>
                <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl px-2.5 py-2">
                  <span className="text-[10px] font-bold text-indigo-800 block">Card</span>
                  <span className="font-mono font-black text-indigo-700">
                    {formatMoney(summary.cardSales)}
                  </span>
                </div>
                <div className="bg-rose-50/70 border border-rose-100 rounded-xl px-2.5 py-2">
                  <span className="text-[10px] font-bold text-rose-800 block">
                    {isBn ? 'বাকি (Due)' : 'Due'}
                  </span>
                  <span className="font-mono font-black text-rose-700">
                    {formatMoney(summary.dueSales)}
                  </span>
                </div>
                <div className="bg-stone-100/80 border border-stone-200 rounded-xl px-2.5 py-2 col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-stone-700 block">
                    {isBn ? `এস্টিমেট (${summary.estimateCount})` : `Est (${summary.estimateCount})`}
                  </span>
                  <span className="font-mono font-black text-stone-800">
                    {formatMoney(summary.estimateTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Section View Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 bg-white border border-stone-200 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveView('daily')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    activeView === 'daily'
                      ? 'bg-blue-600 text-white'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {isBn ? 'দিনভিত্তিক হিসাব' : 'Daily Breakdown'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('bills')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    activeView === 'bills'
                      ? 'bg-blue-600 text-white'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {isBn ? `বিল সমূহ (${monthlyBills.length})` : `Bills (${monthlyBills.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('cashbook')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    activeView === 'cashbook'
                      ? 'bg-blue-600 text-white'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {isBn ? `জমা ও খরচ (${monthlyEntries.length})` : `Cash In/Out (${monthlyEntries.length})`}
                </button>
              </div>

              {activeView === 'daily' ? (
                <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-700 cursor-pointer bg-white border border-stone-200 px-3 py-1.5 rounded-xl">
                  <input
                    type="checkbox"
                    checked={showAllDaysOfMonth}
                    onChange={(e) => setShowAllDaysOfMonth(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>{isBn ? 'ফাঁকা দিনগুলোও দেখাও' : 'Show empty days'}</span>
                </label>
              ) : (
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isBn ? 'মাসের ভেতরে খুঁজুন...' : 'Search in month...'}
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>

            {/* Active View Content */}
            {activeView === 'daily' && (
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
                {dailyRows.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Calendar className="w-10 h-10 text-stone-300 mx-auto" />
                    <p className="text-xs font-bold text-stone-700">
                      {isBn
                        ? `${monthLabel}-এ কোনো লেনদেন পাওয়া যায়নি`
                        : `No transactions recorded in ${monthLabel}`}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-stone-100/90 border-b border-stone-200 text-stone-600">
                          <th className="text-left py-2.5 px-3 font-bold">
                            {isBn ? 'তারিখ' : 'Date'}
                          </th>
                          <th className="text-right py-2.5 px-2 font-bold">
                            {isBn ? 'বিল' : 'Bills'}
                          </th>
                          <th className="text-right py-2.5 px-2 font-bold">
                            {isBn ? 'বিক্রি' : 'Sales'}
                          </th>
                          <th className="text-right py-2.5 px-2 font-bold text-emerald-700">
                            {isBn ? 'ক্যাশ ইন' : 'Cash In'}
                          </th>
                          <th className="text-right py-2.5 px-2 font-bold text-rose-700">
                            {isBn ? 'খরচ' : 'Out'}
                          </th>
                          <th className="text-right py-2.5 px-3 font-bold text-stone-900">
                            {isBn ? 'নেট' : 'Net'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {dailyRows.map((row) => (
                          <tr key={row.day} className="hover:bg-stone-50/80">
                            <td className="py-2 px-3 font-bold text-stone-800 whitespace-nowrap">
                              {row.dateLabel}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-stone-600">
                              {row.billsCount}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-stone-800">
                              {formatMoney(row.billedSales)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-emerald-600">
                              +{formatMoney(row.totalCashIn)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-rose-600">
                              -{formatMoney(row.totalCashOut)}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-black ${
                                row.netCash >= 0 ? 'text-stone-900' : 'text-rose-600'
                              }`}
                            >
                              {row.netCash >= 0 ? '+' : ''}
                              {formatMoney(row.netCash)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-stone-100 border-t-2 border-stone-300 font-black text-stone-900">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {isBn ? 'মোট' : 'TOTAL'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-stone-700">
                            {summary.salesCount}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-blue-700 whitespace-nowrap">
                            {formatMoney(summary.totalBilledSales)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-emerald-700 whitespace-nowrap">
                            +{formatMoney(summary.totalCashIn)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-rose-700 whitespace-nowrap">
                            -{formatMoney(summary.totalCashOut)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono whitespace-nowrap ${
                              summary.netCash >= 0 ? 'text-stone-900' : 'text-rose-700'
                            }`}
                          >
                            {summary.netCash >= 0 ? '+' : ''}
                            {formatMoney(summary.netCash)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeView === 'bills' && (
              <div className="space-y-2">
                {filteredMonthlyBills.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center">
                    <Receipt className="w-9 h-9 text-stone-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-stone-600">
                      {isBn ? 'এই মাসে কোনো বিল নেই' : 'No bills found for this month'}
                    </p>
                  </div>
                ) : (
                  filteredMonthlyBills.map((b) => (
                    <div
                      key={b.id}
                      className="bg-white rounded-2xl border border-stone-200/90 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-stone-900">
                            #{b.invoiceNo}
                          </span>
                          <span className="text-xs font-bold text-stone-700 truncate">
                            {b.customerName || (isBn ? 'নগদ বিক্রি' : 'Cash Sale')}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-400 flex items-center gap-1.5 mt-0.5">
                          <span>
                            {new Date(b.timestamp).toLocaleString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span>•</span>
                          <span className="px-1.5 py-0.2 rounded bg-stone-100 text-stone-600 font-mono font-bold text-[10px]">
                            {b.paymentMethod.toUpperCase()}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-black font-mono text-stone-900">
                          {formatMoney(b.grandTotal)}
                        </div>
                        {b.balance !== undefined && b.balance > 0 && (
                          <div className="text-[10px] font-bold text-rose-600 font-mono">
                            Due {formatMoney(b.balance)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeView === 'cashbook' && (
              <div className="space-y-2">
                {filteredMonthlyEntries.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center">
                    <FileText className="w-9 h-9 text-stone-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-stone-600">
                      {isBn
                        ? 'এই মাসে কোনো ম্যানুয়াল জমা বা খরচ নেই'
                        : 'No manual cash in or expense entries for this month'}
                    </p>
                  </div>
                ) : (
                  filteredMonthlyEntries.map((e) => {
                    const isInc = e.type === 'Income';
                    return (
                      <div
                        key={e.id}
                        className="bg-white rounded-2xl border border-stone-200/90 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              isInc
                                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                                : 'bg-rose-50 text-rose-600 border border-rose-200'
                            }`}
                          >
                            {isInc ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-stone-900 truncate">
                              {e.note || (isInc ? (isBn ? 'অন্যান্য জমা' : 'Cash In') : isBn ? 'দোকান খরচ' : 'Expense')}
                            </div>
                            <div className="text-[10px] text-stone-400 font-mono">
                              {new Date(e.timestamp).toLocaleString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`text-sm font-black font-mono shrink-0 ${
                            isInc ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isInc ? '+' : '-'}
                          {formatMoney(e.amount)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Footer with Separate Summary Totals & Toggle Option */}
          <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 bg-white border-t border-stone-200 shrink-0 space-y-2 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]">
            {showFooterBreakdown && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
                <div className="bg-blue-50/90 border border-blue-200/80 rounded-xl px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-blue-700 block leading-tight">
                    {isBn ? 'মোট সেল (Sales)' : 'Total Sale'}
                  </span>
                  <span className="text-xs sm:text-sm font-black font-mono text-blue-900 whitespace-nowrap">
                    {formatMoney(summary.totalBilledSales)}
                  </span>
                </div>

                <div className="bg-emerald-50/90 border border-emerald-200/80 rounded-xl px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-emerald-700 block leading-tight">
                    {isBn ? 'মোট ক্যাশ ইন' : 'Total Cash In'}
                  </span>
                  <span className="text-xs sm:text-sm font-black font-mono text-emerald-800 whitespace-nowrap">
                    +{formatMoney(summary.totalCashIn)}
                  </span>
                </div>

                <div className="bg-rose-50/90 border border-rose-200/80 rounded-xl px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-rose-700 block leading-tight">
                    {isBn ? 'ক্যাশ আউট (খরচ)' : 'Cash Out'}
                  </span>
                  <span className="text-xs sm:text-sm font-black font-mono text-rose-800 whitespace-nowrap">
                    -{formatMoney(summary.totalCashOut)}
                  </span>
                </div>

                <div className="bg-amber-50/90 border border-amber-200/80 rounded-xl px-2.5 py-1.5">
                  <span className="text-[10px] font-bold text-amber-800 block leading-tight">
                    {isBn ? 'বাকি (Due)' : 'Total Due'}
                  </span>
                  <span className="text-xs sm:text-sm font-black font-mono text-amber-900 whitespace-nowrap">
                    {formatMoney(summary.dueSales)}
                  </span>
                </div>

                <div className="bg-stone-100 border border-stone-300 rounded-xl px-2.5 py-1.5 col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-stone-600 block leading-tight">
                    {isBn ? 'নেট ব্যালেন্স' : 'Net Balance'}
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-black font-mono whitespace-nowrap ${
                      summary.netCash >= 0 ? 'text-stone-900' : 'text-rose-700'
                    }`}
                  >
                    {summary.netCash >= 0 ? '+' : ''}
                    {formatMoney(summary.netCash)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <div className="text-xs text-stone-600 font-semibold">
                  {monthLabel}:{' '}
                  <span className="font-mono font-black text-stone-900">
                    {summary.salesCount} {isBn ? 'বিল' : 'bills'}
                    {!showFooterBreakdown && (
                      <>
                        {' '}• {isBn ? 'নেট' : 'Net'}{' '}
                        {summary.netCash >= 0 ? '+' : ''}
                        {formatMoney(summary.netCash)}
                      </>
                    )}
                  </span>
                </div>

                <button
                  id="btn-toggle-monthly-footer-totals"
                  type="button"
                  onClick={() => setShowFooterBreakdown((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 border border-stone-200 text-[11px] font-bold text-stone-700 flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                >
                  {showFooterBreakdown ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সারাংশ লুকান' : 'Hide Totals'}</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>{isBn ? 'আলাদা টোটাল দেখান' : 'Show Totals'}</span>
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                {isBn ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
