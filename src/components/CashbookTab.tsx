import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  ArrowDownLeft,
  ArrowUpRight,
  Trash2,
  Wallet,
  Receipt,
  CheckCircle,
  TrendingUp,
  Search,
  Calendar,
  Filter,
  Plus,
  Minus,
  X,
  CreditCard,
  Banknote,
  Smartphone,
  Clock,
  ChevronLeft,
  ChevronRight,
  Tag,
  BarChart3,
  Package,
} from 'lucide-react';
import {
  CashEntry,
  CashEntryType,
  ThermalPrinterSettings,
  BillInvoice,
  Language,
  ProductStockItem,
} from '../types';
import { translations } from '../utils/i18n';
import { useBackHandler } from '../utils/useBackHandler';
import { KhatabookEntryModal, KhatabookEntryPayload } from './KhatabookEntryModal';

interface CashbookTabProps {
  entries: CashEntry[];
  bills?: BillInvoice[];
  products?: ProductStockItem[];
  settings: ThermalPrinterSettings;
  onAddEntry: (type: CashEntryType, amount: number, note: string) => void;
  onDeleteEntry: (id: string) => void;
  onOpenStockReport?: () => void;
  onOpenMonthlyReport?: (monthStr?: string) => void;
  language?: Language;
}

type DaybookDateFilter = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom';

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

export const CashbookTab: React.FC<CashbookTabProps> = ({
  entries,
  bills = [],
  products = [],
  settings,
  onAddEntry,
  onDeleteEntry,
  onOpenStockReport,
  onOpenMonthlyReport,
  language = 'en',
}) => {
  const t = translations[language];
  const isBn = language === 'bn';
  const sym = settings.currencySymbol || '₹';

  const stockValuation = useMemo(() => {
    let units = 0;
    let saleVal = 0;
    let costVal = 0;
    for (const p of products) {
      const q = Math.max(0, Number(p.stock) || 0);
      units += q;
      saleVal += q * Math.max(0, Number(p.price) || 0);
      costVal += q * Math.max(0, Number(p.purchasePrice) || 0);
    }
    return { units, saleVal, costVal };
  }, [products]);

  // Filters
  const [dateFilter, setDateFilter] = useState<DaybookDateFilter>('today');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthCode());
  const [customDate, setCustomDate] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'Income' | 'Expense'>('all');

  // Modal State for Cash In & Cash Out
  const [activeModalType, setActiveModalType] = useState<CashEntryType | null>(null);

  useBackHandler('cashbookActiveModal', Boolean(activeModalType), () => {
    setActiveModalType(null);
    return true;
  }, 35);

  // Helper date matchers
  const isSameDay = (timestamp: number, target: Date) => {
    const d = new Date(timestamp);
    return (
      d.getFullYear() === target.getFullYear() &&
      d.getMonth() === target.getMonth() &&
      d.getDate() === target.getDate()
    );
  };

  const isSameMonthCode = (timestamp: number, monthCode: string) => {
    const [yStr, mStr] = monthCode.split('-');
    const year = Number(yStr);
    const month = Number(mStr) - 1;
    const d = new Date(timestamp);
    return d.getFullYear() === year && d.getMonth() === month;
  };

  const showInvoicesInDaybook = Boolean(settings.showInvoicesInDaybook);

  const isAutoInvoiceCashEntry = (note?: string) => {
    if (!note) return false;
    return (
      note.startsWith('POS ') ||
      note.startsWith('Advance/Part ') ||
      note.startsWith('Advance on Sale #')
    );
  };

  // Monthly Quick Summary for the Monthly Report card
  const monthlySummary = useMemo(() => {
    let salesIn = 0;
    let billsCount = 0;
    if (showInvoicesInDaybook) {
      for (const b of bills) {
        if (b.paymentMethod === 'due') continue;
        if (isSameMonthCode(b.timestamp, selectedMonth)) {
          salesIn += b.grandTotal;
          billsCount += 1;
        }
      }
    }
    let manualIn = 0;
    let cashOut = 0;
    for (const e of entries) {
      if (isAutoInvoiceCashEntry(e.note)) continue;
      if (!isSameMonthCode(e.timestamp, selectedMonth)) continue;
      if (e.type === 'Income') manualIn += e.amount;
      else cashOut += e.amount;
    }
    const [yStr, mStr] = selectedMonth.split('-');
    const label = new Date(Number(yStr), Number(mStr) - 1, 1).toLocaleDateString(
      isBn ? 'bn-BD' : 'en-US',
      { month: 'short', year: 'numeric' }
    );
    const totalIn = salesIn + manualIn;
    return {
      label,
      billsCount,
      totalIn,
      cashOut,
      netCash: totalIn - cashOut,
    };
  }, [bills, entries, selectedMonth, isBn, showInvoicesInDaybook]);

  // 1. Filtered Bills based on date filter (only when Daybook invoice display is enabled)
  const filteredBills = useMemo(() => {
    if (!showInvoicesInDaybook) return [];
    return bills.filter((b) => {
      // only paid bills count towards daily cash sales
      if (b.paymentMethod === 'due') return false;

      if (dateFilter === 'today') {
        return isSameDay(b.timestamp, new Date());
      } else if (dateFilter === 'yesterday') {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        return isSameDay(b.timestamp, y);
      } else if (dateFilter === 'week') {
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        return b.timestamp >= sevenDaysAgo;
      } else if (dateFilter === 'month') {
        return isSameMonthCode(b.timestamp, selectedMonth);
      } else if (dateFilter === 'custom' && customDate) {
        const [year, month, day] = customDate.split('-').map(Number);
        const target = new Date(year, month - 1, day);
        return isSameDay(b.timestamp, target);
      }
      return true; // 'all'
    });
  }, [bills, dateFilter, selectedMonth, customDate, showInvoicesInDaybook]);

  // 2. Filtered Manual Cash Entries based on date filter
  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (isAutoInvoiceCashEntry(e.note)) return false; // exclude auto-pos invoice mirrors

      if (dateFilter === 'today') {
        return isSameDay(e.timestamp, new Date());
      } else if (dateFilter === 'yesterday') {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        return isSameDay(e.timestamp, y);
      } else if (dateFilter === 'week') {
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        return e.timestamp >= sevenDaysAgo;
      } else if (dateFilter === 'month') {
        return isSameMonthCode(e.timestamp, selectedMonth);
      } else if (dateFilter === 'custom' && customDate) {
        const [year, month, day] = customDate.split('-').map(Number);
        const target = new Date(year, month - 1, day);
        return isSameDay(e.timestamp, target);
      }
      return true;
    });
  }, [entries, dateFilter, selectedMonth, customDate]);

  // Calculations for the selected period
  const totalBilledSales = useMemo(() => {
    return filteredBills.reduce((sum, b) => sum + b.grandTotal, 0);
  }, [filteredBills]);

  const totalManualIncome = useMemo(() => {
    return filteredEntries
      .filter((e) => e.type === 'Income')
      .reduce((sum, e) => sum + e.amount, 0);
  }, [filteredEntries]);

  // 1. TOTAL CASH IN (Sales + Manual Income)
  const totalCashIn = totalBilledSales + totalManualIncome;

  // 2. TOTAL CASH OUT / EXPENSE
  const totalCashOut = useMemo(() => {
    return filteredEntries
      .filter((e) => e.type === 'Expense')
      .reduce((sum, e) => sum + e.amount, 0);
  }, [filteredEntries]);

  // 3. NET CASH BALANCE
  const netBalance = totalCashIn - totalCashOut;

  // Combine Bills & Manual Entries into a unified timeline
  interface TimelineItem {
    id: string;
    type: 'Income' | 'Expense';
    title: string;
    tag: string;
    amount: number;
    timestamp: number;
    timeFormatted: string;
    isBill?: boolean;
    rawBill?: BillInvoice;
    rawEntry?: CashEntry;
  }

  const showDateInTime = dateFilter === 'week' || dateFilter === 'month' || dateFilter === 'all';

  const formatEntryTime = (timestamp: number) => {
    const d = new Date(timestamp);
    if (showDateInTime) {
      return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const timelineItems: TimelineItem[] = useMemo(() => {
    const list: TimelineItem[] = [];

    // Add bills as income items
    filteredBills.forEach((b) => {
      list.push({
        id: 'bill-' + b.id,
        type: 'Income',
        title: b.customerName
          ? `${isBn ? 'বিক্রয় রশিদ' : 'Billed Sale'}: ${b.customerName} (#${b.invoiceNo})`
          : `${isBn ? 'নগদ বিক্রয়' : 'Sale'} #${b.invoiceNo}`,
        tag: b.paymentMethod.toUpperCase(),
        amount: b.grandTotal,
        timestamp: b.timestamp,
        timeFormatted: formatEntryTime(b.timestamp),
        isBill: true,
        rawBill: b,
      });
    });

    // Add manual cash entries
    filteredEntries.forEach((e) => {
      // detect if note contains payment tag like [UPI], [Card]
      let tag = 'CASH';
      let cleanNote = e.note || '';
      if (cleanNote.includes('[UPI]')) {
        tag = 'UPI';
        cleanNote = cleanNote.replace('[UPI]', '').trim();
      } else if (cleanNote.includes('[Card]')) {
        tag = 'CARD';
        cleanNote = cleanNote.replace('[Card]', '').trim();
      } else if (cleanNote.includes('[Bank]')) {
        tag = 'BANK';
        cleanNote = cleanNote.replace('[Bank]', '').trim();
      }

      list.push({
        id: e.id,
        type: e.type,
        title:
          cleanNote ||
          (e.type === 'Income'
            ? isBn
              ? 'অন্যান্য জমা'
              : 'Cash In'
            : isBn
            ? 'দোকান খরচ'
            : 'General Expense'),
        tag,
        amount: e.amount,
        timestamp: e.timestamp,
        timeFormatted: formatEntryTime(e.timestamp),
        isBill: false,
        rawEntry: e,
      });
    });

    // Sort descending by timestamp
    list.sort((a, b) => b.timestamp - a.timestamp);

    // Filter by search keyword and category
    return list.filter((item) => {
      if (categoryFilter !== 'all' && item.type !== categoryFilter) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase().trim();
      return (
        item.title.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.amount.toString().includes(q)
      );
    });
  }, [filteredBills, filteredEntries, categoryFilter, searchTerm, isBn, showDateInTime]);

  return (
    <div className="w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-5 space-y-3.5 pb-28">
      {/* 1. KHATABOOK TOP SUMMARY: 3 COMPACT METRICS (CASH IN, CASH OUT, NET BALANCE) */}
      <div className="bg-white rounded-3xl shadow-sm border border-stone-200/90 overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-stone-200/80 p-3 sm:p-4 text-center">
          {/* Metric 1: Total Cash In */}
          <div className="p-1 sm:p-2">
            <span className="text-[10px] sm:text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center justify-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
              <span>{isBn ? 'ক্যাশ ইন' : 'Total In'}</span>
            </span>
            <div className="text-sm sm:text-xl font-black text-emerald-600 font-mono mt-1 tracking-tight">
              +{sym}{totalCashIn.toFixed(0)}
            </div>
            <span className="text-[9px] sm:text-[10px] text-stone-400 font-medium truncate block">
              {showInvoicesInDaybook
                ? `${filteredBills.length} ${isBn ? 'বিল' : 'sales'} + ${isBn ? 'জমা' : 'in'}`
                : isBn
                ? 'শুধু ম্যানুয়াল জমা'
                : 'Manual cash in'}
            </span>
          </div>

          {/* Metric 2: Total Cash Out / Expense */}
          <div className="p-1 sm:p-2">
            <span className="text-[10px] sm:text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center justify-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" />
              <span>{isBn ? 'ক্যাশ আউট' : 'Total Out'}</span>
            </span>
            <div className="text-sm sm:text-xl font-black text-rose-600 font-mono mt-1 tracking-tight">
              -{sym}{totalCashOut.toFixed(0)}
            </div>
            <span className="text-[9px] sm:text-[10px] text-stone-400 font-medium truncate block">
              {isBn ? 'দোকানের খরচ' : 'Expenses'}
            </span>
          </div>

          {/* Metric 3: Net Cash Balance */}
          <div className="p-1 sm:p-2">
            <span className="text-[10px] sm:text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center justify-center gap-1">
              <Wallet className="w-3.5 h-3.5 text-blue-600" />
              <span>{isBn ? 'নেট ক্যাশ' : 'Net Cash'}</span>
            </span>
            <div
              className={`text-sm sm:text-xl font-black font-mono mt-1 tracking-tight ${
                netBalance >= 0 ? 'text-stone-900' : 'text-rose-600'
              }`}
            >
              {netBalance >= 0 ? '+' : ''}
              {sym}{netBalance.toFixed(0)}
            </div>
            <span className="text-[9px] sm:text-[10px] text-stone-400 font-medium truncate block">
              {isBn ? 'অবশিষ্ট উদ্বৃত্ত' : 'Net Balance'}
            </span>
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="bg-stone-50/80 px-3 py-2 border-t border-stone-200/80 space-y-2">
          <div className="flex items-center justify-between gap-1 overflow-x-auto">
            <div className="flex items-center gap-1 shrink-0">
              {(['today', 'yesterday', 'week', 'month', 'all', 'custom'] as DaybookDateFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDateFilter(f)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer capitalize shrink-0 ${
                    dateFilter === f
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-stone-600 hover:bg-stone-200/60'
                  }`}
                >
                  {f === 'today'
                    ? isBn
                      ? 'আজ'
                      : 'Today'
                    : f === 'yesterday'
                    ? isBn
                      ? 'গতকাল'
                      : 'Yesterday'
                    : f === 'week'
                    ? isBn
                      ? '৭ দিন'
                      : 'Week'
                    : f === 'month'
                    ? isBn
                      ? 'মাসিক'
                      : 'Month'
                    : f === 'all'
                    ? isBn
                      ? 'সব'
                      : 'All'
                    : isBn
                    ? 'তারিখ'
                    : 'Custom'}
                </button>
              ))}
            </div>

            {dateFilter === 'custom' && (
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="text-xs bg-white border border-stone-200 rounded-lg px-2 py-0.5 font-mono shrink-0"
              />
            )}
          </div>

          {dateFilter === 'month' && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/70 flex-wrap">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthCode(m, -1))}
                  className="w-7 h-7 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-700 cursor-pointer"
                  title={isBn ? 'আগের মাস' : 'Previous Month'}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonth(e.target.value);
                  }}
                  className="text-xs bg-white border border-stone-200 rounded-lg px-2 py-1 font-mono font-bold text-stone-800 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthCode(m, 1))}
                  className="w-7 h-7 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-700 cursor-pointer"
                  title={isBn ? 'পরের মাস' : 'Next Month'}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {onOpenMonthlyReport && (
                <button
                  type="button"
                  onClick={() => onOpenMonthlyReport(selectedMonth)}
                  className="px-3 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs transition-colors"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{isBn ? 'মাসিক রিপোর্ট দেখুন' : 'Full Monthly Report'}</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 1B. QUICK REPORT CARDS (STOCK VALUATION + MONTHLY BUSINESS REPORT) */}
      {(onOpenStockReport || onOpenMonthlyReport) && (
        <div
          className={`grid gap-2.5 ${
            onOpenStockReport && onOpenMonthlyReport ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {onOpenStockReport && (
            <button
              type="button"
              onClick={onOpenStockReport}
              className="w-full text-left bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600 hover:brightness-105 text-white rounded-2xl p-3 sm:p-3.5 shadow-sm flex items-center justify-between gap-3 cursor-pointer transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0 border border-white/20">
                  <BarChart3 className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-blue-100 uppercase tracking-wide truncate">
                    {isBn ? 'বর্তমান স্টকে মোট মাল (Stock Valuation)' : 'Current Stock Valuation'}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap mt-0.5">
                    <span className="text-xs sm:text-sm font-black font-mono text-emerald-100 bg-white/15 px-2 py-0.5 rounded-lg">
                      {isBn ? 'Purchase:' : 'Purchase:'}{' '}
                      {settings.hideCurrencySymbol || settings.currencySymbol === '₹' || !settings.currencySymbol ? 'Rs ' : `${settings.currencySymbol} `}
                      {Math.round(stockValuation.costVal).toLocaleString('en-IN')}
                    </span>
                    <span className="text-sm sm:text-base font-black font-mono">
                      {isBn ? 'Selling:' : 'Selling:'}{' '}
                      {settings.hideCurrencySymbol || settings.currencySymbol === '₹' || !settings.currencySymbol ? 'Rs ' : `${settings.currencySymbol} `}
                      {Math.round(stockValuation.saleVal).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] text-blue-100 flex items-center gap-1">
                      <Package className="w-3 h-3" />
                      {stockValuation.units} {isBn ? 'পিস' : 'Pcs'}
                    </span>
                  </div>
                </div>
              </div>

              <span className="shrink-0 px-3 py-1.5 rounded-xl bg-white text-indigo-700 text-xs font-black flex items-center gap-1 shadow-xs">
                <span>{isBn ? 'রিপোর্ট দেখুন' : 'View Report'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}

          {onOpenMonthlyReport && (
            <button
              type="button"
              onClick={() => onOpenMonthlyReport(selectedMonth)}
              className="w-full text-left bg-gradient-to-r from-slate-800 via-indigo-900 to-teal-700 hover:brightness-110 text-white rounded-2xl p-3 sm:p-3.5 shadow-sm flex items-center justify-between gap-3 cursor-pointer transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0 border border-white/20">
                  <Calendar className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-teal-100 uppercase tracking-wide truncate">
                    {isBn
                      ? `মাসিক রিপোর্ট (${monthlySummary.label})`
                      : `Monthly Report (${monthlySummary.label})`}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap mt-0.5">
                    <span className="text-xs sm:text-sm font-black font-mono text-emerald-200 bg-white/15 px-2 py-0.5 rounded-lg">
                      In: +{sym}{Math.round(monthlySummary.totalIn).toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs sm:text-sm font-black font-mono text-rose-200">
                      Out: -{sym}{Math.round(monthlySummary.cashOut).toLocaleString('en-IN')}
                    </span>
                    {monthlySummary.billsCount > 0 && (
                      <span className="text-[11px] text-slate-200 font-mono">
                        ({monthlySummary.billsCount} {isBn ? 'বিল' : 'bills'})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <span className="shrink-0 px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-black flex items-center gap-1 shadow-xs">
                <span>{isBn ? 'মাসিক রিপোর্ট' : 'Monthly Report'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      )}

      {/* 2. SEARCH & CATEGORY CHIPS */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={isBn ? 'বিবরণ বা ট্যাগ দিয়ে খুঁজুন...' : 'Search entries...'}
            className="w-full pl-8 pr-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-600'
            }`}
          >
            {isBn ? 'সব' : 'All'}
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter('Income')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 ${
              categoryFilter === 'Income'
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-emerald-200 text-emerald-700'
            }`}
          >
            <ArrowDownLeft className="w-3 h-3" />
            <span>{isBn ? 'জমা' : 'In'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter('Expense')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 ${
              categoryFilter === 'Expense'
                ? 'bg-rose-600 text-white'
                : 'bg-white border border-rose-200 text-rose-700'
            }`}
          >
            <ArrowUpRight className="w-3 h-3" />
            <span>{isBn ? 'খরচ' : 'Out'}</span>
          </button>
        </div>
      </div>

      {/* 3. MAIN VIEW: CLEAN TIMELINE CARDS */}
      <div className="space-y-2">
        {timelineItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center border border-stone-200 space-y-2">
            <BookOpen className="w-10 h-10 text-stone-300 mx-auto" />
            <p className="text-xs font-bold text-stone-700">
              {isBn ? 'নির্বাচিত দিনে কোনো ক্যাশ এন্ট্রি নেই' : 'No cashbook entries for this period'}
            </p>
            <p className="text-[11px] text-stone-400">
              {isBn
                ? 'নিচের "+ ক্যাশ ইন" বা "- ক্যাশ আউট" চেপে এন্ট্রি করুন'
                : 'Use "+ CASH IN" or "- CASH OUT" buttons below to record an entry'}
            </p>
          </div>
        ) : (
          timelineItems.map((item) => {
            const isIncome = item.type === 'Income';

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-stone-200/90 hover:border-stone-300 p-3 sm:p-3.5 shadow-2xs transition-all flex items-center justify-between gap-3"
              >
                {/* Left: Indicator Icon & Title & Time */}
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                      isIncome
                        ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                        : 'bg-rose-50 text-rose-600 border-rose-200'
                    }`}
                  >
                    {isIncome ? (
                      <ArrowDownLeft className="w-5 h-5 stroke-[2.5]" />
                    ) : (
                      <ArrowUpRight className="w-5 h-5 stroke-[2.5]" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                        {item.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-stone-400 mt-0.5">
                      <span className="flex items-center gap-1 font-mono text-stone-500">
                        <Clock className="w-3 h-3 text-stone-400" />
                        {item.timeFormatted}
                      </span>
                      <span>•</span>
                      <span className="px-1.5 py-0.2 rounded-md bg-stone-100 font-mono font-bold text-[10px] text-stone-600 border border-stone-200/60">
                        {item.tag}
                      </span>
                      {item.isBill && (
                        <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                          {isBn ? 'বিল্ড সেল' : 'Billed'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Amount & Delete button */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <span
                      className={`text-sm sm:text-base font-black font-mono tracking-tight ${
                        isIncome ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {sym}{item.amount.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-stone-400 block -mt-0.5">
                      {isIncome ? (isBn ? 'জমা' : 'Cash In') : (isBn ? 'খরচ' : 'Expense')}
                    </span>
                  </div>

                  {!item.isBill && (
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(item.id)}
                      className="p-1.5 rounded-xl text-stone-300 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title={isBn ? 'এন্ট্রি মুছে ফেলুন' : 'Delete Entry'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 4. TWO FLOATING BOTTOM ACTION BUTTONS: + CASH IN & - CASH OUT (Khatabook Style) */}
      <div className="fixed bottom-20 left-0 right-0 z-30 pointer-events-none flex justify-center px-4">
        <div className="w-full max-w-sm flex items-center justify-between gap-3 pointer-events-auto">
          {/* + CASH IN (Green) */}
          <button
            id="floating-cash-in-btn"
            type="button"
            onClick={() => setActiveModalType('Income')}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs sm:text-sm py-3 px-3 rounded-2xl shadow-xl flex items-center justify-center gap-2 border-2 border-white cursor-pointer transition-all"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{isBn ? '+ ক্যাশ ইন (জমা)' : '+ CASH IN'}</span>
          </button>

          {/* - CASH OUT (Red) */}
          <button
            id="floating-cash-out-btn"
            type="button"
            onClick={() => setActiveModalType('Expense')}
            className="flex-1 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-xs sm:text-sm py-3 px-3 rounded-2xl shadow-xl flex items-center justify-center gap-2 border-2 border-white cursor-pointer transition-all"
          >
            <Minus className="w-4 h-4 stroke-[3]" />
            <span>{isBn ? '- ক্যাশ আউট (খরচ)' : '- CASH OUT'}</span>
          </button>
        </div>
      </div>

      {/* 5. FAST ENTRY POP-UP MODAL (WITH EMBEDDED KHATABOOK CALCULATOR) */}
      {activeModalType && (
        <KhatabookEntryModal
          isOpen={!!activeModalType}
          onClose={() => setActiveModalType(null)}
          onSave={(payload: KhatabookEntryPayload) => {
            const noteWithTag = payload.details
              ? `${payload.details} (${payload.paymentMode || 'Cash'})`
              : (payload.paymentMode || 'Cash');
            onAddEntry(activeModalType, payload.amount, noteWithTag);
            setActiveModalType(null);
          }}
          entryType={activeModalType === 'Income' ? 'cash_in' : 'cash_out'}
          settings={settings}
          language={language}
        />
      )}
    </div>
  );
};
