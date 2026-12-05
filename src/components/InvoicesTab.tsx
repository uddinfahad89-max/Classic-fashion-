import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  FileText,
  Search,
  ListFilter,
  Printer,
  Eye,
  Trash2,
  Edit2,
  MessageCircle,
  X,
  MoreVertical,
  Plus,
  CheckCircle2,
  SlidersHorizontal,
  RefreshCw,
  BarChart3,
  ChevronDown,
  ChevronUp,
  ArrowLeftRight,
  QrCode,
} from 'lucide-react';
import { BillInvoice, ThermalPrinterSettings, Language, UserProfile } from '../types';
import { thermalPrinterService } from '../services/thermalPrinterService';
import { EditInvoiceModal } from './EditInvoiceModal';
import { SortOption } from './Header';
import { sendWhatsAppBillForInvoice, shareInvoiceDueQrCard } from '../utils/whatsappHelper';

interface InvoicesTabProps {
  bills: BillInvoice[];
  settings: ThermalPrinterSettings;
  language?: Language;
  onViewReceipt: (bill: BillInvoice) => void;
  onDeleteBill: (id: string) => void;
  onEditBill?: (bill: BillInvoice) => void;
  onUpdateBill?: (bill: BillInvoice) => void;
  onLoadIntoBilling?: (bill: BillInvoice) => void;
  externalSearchTerm?: string;
  viewMode?: 'grid' | 'list';
  sortOption?: SortOption;
  onNavigateToBilling?: () => void;
  onOpenRecycleBin?: () => void;
  userProfile?: UserProfile;
  onSyncInvoices?: () => void;
  isSyncing?: boolean;
  onOpenMonthlyReport?: (monthStr?: string) => void;
  onOpenReturnExchange?: (bill: BillInvoice) => void;
}

type DateFilterPreset = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom';

const getCurrentMonthCode = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sept',
  'Oct',
  'Nov',
  'Dec',
];

function formatPartyDate(timestamp?: number, rawDate?: string): string {
  if (timestamp && !isNaN(timestamp)) {
    const d = new Date(timestamp);
    const day = String(d.getDate()).padStart(2, '0');
    const month = MONTH_NAMES[d.getMonth()] || 'Jan';
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  }
  if (rawDate) {
    const datePart = rawDate.split(' ')[0];
    const parts = datePart.split(/[-/]/);
    if (parts.length === 3) {
      // Check DD-MM-YYYY vs YYYY-MM-DD
      if (parts[0].length === 4) {
        const year = Number(parts[0]);
        const monthIdx = Number(parts[1]) - 1;
        const day = String(Number(parts[2])).padStart(2, '0');
        return `${day} ${MONTH_NAMES[monthIdx] || parts[1]} ${year}`;
      } else {
        const day = String(Number(parts[0])).padStart(2, '0');
        const monthIdx = Number(parts[1]) - 1;
        const year = parts[2];
        return `${day} ${MONTH_NAMES[monthIdx] || parts[1]} ${year}`;
      }
    }
    return datePart;
  }
  return '';
}

function getPartyDisplayName(customerName?: string): string {
  const trimmed = (customerName || '').trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'customer' ||
    trimmed.toLowerCase() === 'cash customer' ||
    trimmed.toLowerCase() === 'walk-in customer' ||
    trimmed === 'সাধারণ ক্রেতা'
  ) {
    return 'Cash Sale';
  }
  return trimmed;
}

export const InvoicesTab: React.FC<InvoicesTabProps> = ({
  bills,
  settings,
  language = 'en',
  onViewReceipt,
  onDeleteBill,
  onUpdateBill,
  onLoadIntoBilling,
  externalSearchTerm = '',
  sortOption = 'date-desc',
  onNavigateToBilling,
  onOpenRecycleBin,
  userProfile,
  onSyncInvoices,
  isSyncing = false,
  onOpenMonthlyReport,
  onOpenReturnExchange,
}) => {
  const isBn = language === 'bn';
  const canDelete =
    userProfile?.role !== 'Staff' ||
    Boolean(userProfile?.permissions?.canDeleteInvoices);
  const rawSym = (settings.currencySymbol || 'Rs').replace(/\?/g, '').trim();
  const sym = rawSym === '₹' || !rawSym ? 'Rs' : rawSym;

  const [localSearchTerm, setLocalSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSummaryCard, setShowSummaryCard] = useState(true);
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthCode());
  const [customDate, setCustomDate] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<
    'all' | 'estimate' | 'cash' | 'upi' | 'card' | 'split' | 'due' | 'return' | 'tailoring'
  >('all');
  const [cashierFilter, setCashierFilter] = useState<string>('all');
  const [localSort, setLocalSort] = useState<SortOption>(sortOption);
  const [editingBill, setEditingBill] = useState<BillInvoice | null>(null);

  const uniqueCashiers = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bills) {
      if (b.cashierName || b.cashierId) {
        const id = b.cashierId || b.cashierName || '';
        const label = b.cashierName
          ? `${b.cashierName}${b.cashierId ? ` (${b.cashierId})` : ''}`
          : id;
        if (id && !map.has(id)) {
          map.set(id, label);
        }
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [bills]);
  const [deleteConfirmBill, setDeleteConfirmBill] = useState<{
    id: string;
    invoiceNo: string;
    amount: number;
    customerName?: string;
  } | null>(null);

  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalSort(sortOption);
  }, [sortOption]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    if (showMoreMenu) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [showMoreMenu]);

  const effectiveSearchTerm = (localSearchTerm || externalSearchTerm).trim();

  const isSameDay = (timestamp: number, targetDate: Date) => {
    const d = new Date(timestamp);
    return (
      d.getFullYear() === targetDate.getFullYear() &&
      d.getMonth() === targetDate.getMonth() &&
      d.getDate() === targetDate.getDate()
    );
  };

  // Filter & Sort bills
  const filteredBills = useMemo(() => {
    const filtered = bills.filter((bill) => {
      if (effectiveSearchTerm) {
        const query = effectiveSearchTerm.toLowerCase();
        const partyName = getPartyDisplayName(bill.customerName).toLowerCase();
        const matchesInvoice = bill.invoiceNo.toLowerCase().includes(query);
        const matchesCustomer =
          (bill.customerName?.toLowerCase().includes(query) || false) ||
          partyName.includes(query);
        const matchesPhone = bill.customerPhone?.toLowerCase().includes(query) || false;
        const matchesItem = bill.items.some((it) => it.name.toLowerCase().includes(query));

        const matchesCashier =
          (bill.cashierName && bill.cashierName.toLowerCase().includes(query)) ||
          (bill.cashierId && bill.cashierId.toLowerCase().includes(query));

        if (!matchesInvoice && !matchesCustomer && !matchesPhone && !matchesItem && !matchesCashier) {
          return false;
        }
      }

      if (datePreset === 'today') {
        if (!isSameDay(bill.timestamp, new Date())) return false;
      } else if (datePreset === 'yesterday') {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        if (!isSameDay(bill.timestamp, yesterday)) return false;
      } else if (datePreset === 'week') {
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        if (bill.timestamp < sevenDaysAgo) return false;
      } else if (datePreset === 'month' && selectedMonth) {
        const [yStr, mStr] = selectedMonth.split('-');
        const bd = new Date(bill.timestamp);
        if (bd.getFullYear() !== Number(yStr) || bd.getMonth() !== Number(mStr) - 1) {
          return false;
        }
      } else if (datePreset === 'custom' && customDate) {
        const [year, month, day] = customDate.split('-').map(Number);
        const target = new Date(year, month - 1, day);
        if (!isSameDay(bill.timestamp, target)) return false;
      }

      if (paymentFilter === 'tailoring') {
        if (!bill.isTailoring) return false;
      } else if (paymentFilter === 'return') {
        if (!bill.isReturn) return false;
      } else if (paymentFilter === 'estimate') {
        const isEst =
          bill.paymentMethod === 'estimate' ||
          bill.paymentStatus === 'ESTIMATE' ||
          Boolean(bill.isEstimate);
        if (!isEst) return false;
      } else if (paymentFilter !== 'all') {
        if (bill.paymentMethod !== paymentFilter) return false;
      }

      if (cashierFilter !== 'all') {
        const matchId = bill.cashierId === cashierFilter;
        const matchName = bill.cashierName === cashierFilter;
        if (!matchId && !matchName) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      switch (localSort) {
        case 'date-desc':
          return b.timestamp - a.timestamp;
        case 'date-asc':
          return a.timestamp - b.timestamp;
        case 'amount-desc':
          return b.grandTotal - a.grandTotal;
        case 'name-asc':
          return getPartyDisplayName(a.customerName).localeCompare(
            getPartyDisplayName(b.customerName)
          );
        default:
          return b.timestamp - a.timestamp;
      }
    });
  }, [bills, effectiveSearchTerm, datePreset, selectedMonth, customDate, paymentFilter, cashierFilter, localSort]);

  const stats = useMemo(() => {
    const totalCount = filteredBills.length;
    const now = new Date();
    let salesCount = 0;
    let salesRevenue = 0;
    let dueRevenue = 0;
    let cashPaid = 0;
    let upiPaid = 0;
    let estimateCount = 0;
    let estimateTotal = 0;

    for (const b of filteredBills) {
      const isEst =
        b.paymentMethod === 'estimate' ||
        b.paymentStatus === 'ESTIMATE' ||
        Boolean(b.isEstimate);
      const amount = Number(b.grandTotal) || 0;

      if (isEst) {
        estimateCount += 1;
        estimateTotal += amount;
        continue;
      }

      if (b.isReturn) {
        const refundVal = Number(b.refundAmount) || 0;
        if (refundVal > 0) {
          salesRevenue -= refundVal;
          cashPaid -= refundVal;
        } else {
          salesRevenue += amount;
          cashPaid += Number(b.paidAmount) || amount;
        }
        continue;
      }

      salesCount += 1;
      salesRevenue += amount;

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
        dueRevenue += dueAmt;
      }

      if (b.paymentMethod === 'split' && b.paymentSplits && b.paymentSplits.length > 0) {
        for (const sp of b.paymentSplits) {
          if (sp.method === 'upi') upiPaid += sp.amount || 0;
          else if (sp.method === 'cash' || sp.method === 'card') cashPaid += sp.amount || 0;
        }
      } else {
        const paidAmt = Math.max(0, amount - dueAmt);
        if (b.paymentMethod === 'upi') {
          upiPaid += paidAmt;
        } else {
          cashPaid += paidAmt;
        }
      }
    }

    const paidRevenue = Math.max(0, salesRevenue - dueRevenue);

    let todayCount = 0;
    let todayRevenue = 0;
    for (const b of bills) {
      const isEst =
        b.paymentMethod === 'estimate' ||
        b.paymentStatus === 'ESTIMATE' ||
        Boolean(b.isEstimate);
      if (isEst) continue;
      if (isSameDay(b.timestamp, now)) {
        if (b.isReturn) {
          todayRevenue -= Number(b.refundAmount) || 0;
        } else {
          todayCount += 1;
          todayRevenue += Number(b.grandTotal) || 0;
        }
      }
    }

    return {
      totalCount,
      salesCount,
      salesRevenue,
      paidRevenue,
      dueRevenue,
      cashPaid,
      upiPaid,
      estimateCount,
      estimateTotal,
      todayCount,
      todayRevenue,
    };
  }, [filteredBills, bills]);

  const formatAmount = (amount: number) => {
    const rounded = Math.round(amount * 100) / 100;
    const isWhole = rounded % 1 === 0;
    return rounded.toLocaleString('en-IN', {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: 2,
    });
  };

  const hasActiveFilters = datePreset !== 'all' || paymentFilter !== 'all' || cashierFilter !== 'all';

  return (
    <div className="w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl mx-auto bg-white min-h-[calc(100vh-120px)] pb-24 shadow-2xs">
      {/* 1. TOP BAR: SEARCH PARTY | FILTER ICON | + New Party | 3-DOTS (Exact match to uploaded reference) */}
      <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between gap-2 bg-white sticky top-0 z-20">
        {/* Left: Blue Magnifying Glass + SEARCH PARTY Input */}
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <Search className="w-5 h-5 text-[#0066cc] stroke-[2.2] shrink-0" />
          <input
            type="text"
            value={localSearchTerm}
            onChange={(e) => setLocalSearchTerm(e.target.value)}
            placeholder="SEARCH PARTY"
            className="w-full bg-transparent border-none text-sm text-stone-900 placeholder:text-stone-400 placeholder:tracking-wider placeholder:font-normal focus:outline-none"
          />
          {localSearchTerm && (
            <button
              type="button"
              onClick={() => setLocalSearchTerm('')}
              className="p-1 text-stone-400 hover:text-stone-600 rounded-full cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right: Sync Cloud Button + Filter Circle + "+ New Party" Pill + 3 Dots */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Cloud Sync Button */}
          {onSyncInvoices && (
            <button
              type="button"
              onClick={onSyncInvoices}
              disabled={isSyncing}
              className={`px-2.5 py-1.5 rounded-full border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-2xs ${
                isSyncing ? 'animate-pulse opacity-70' : ''
              }`}
              title={isBn ? 'ক্লাউড থেকে স্টাফ ও সমস্ত ইনভয়েস সিঙ্ক করুন' : 'Sync staff & cloud invoices'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden xs:inline">{isBn ? 'সিঙ্ক' : 'Sync'}</span>
            </button>
          )}

          {/* Circular Filter Button */}
          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer relative ${
              showFilters || hasActiveFilters
                ? 'bg-blue-100 text-[#0066cc]'
                : 'bg-[#f1f3f5] hover:bg-stone-200 text-stone-600'
            }`}
            title={isBn ? 'ফিল্টার ও তারিখ' : 'Filter Party & Dates'}
          >
            <ListFilter className="w-4 h-4 stroke-[2.2]" />
            {hasActiveFilters && (
              <span className="w-2 h-2 rounded-full bg-[#0066cc] absolute top-1.5 right-1.5" />
            )}
          </button>

          {/* + New Party Button */}
          <button
            type="button"
            onClick={() => {
              if (onNavigateToBilling) {
                onNavigateToBilling();
              }
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#e8f3ff] hover:bg-[#d8ebff] active:scale-[0.98] text-[#0066cc] font-semibold text-xs sm:text-sm flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Party</span>
          </button>

          {/* 3 Vertical Dots Menu */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              className="p-1.5 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
              title="More options"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 top-10 w-52 bg-white rounded-2xl shadow-xl border border-stone-200 py-1.5 z-40 animate-in fade-in zoom-in-95 duration-150 divide-y divide-stone-100">
                <div className="py-1">
                  {onSyncInvoices && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        onSyncInvoices();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                        <span>{isBn ? '🔄 ক্লাউড ইনভয়েস সিঙ্ক (স্টাফ সহ)' : '🔄 Sync Invoices (With Staff)'}</span>
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowSummaryCard((prev) => !prev);
                      setShowMoreMenu(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center justify-between cursor-pointer"
                  >
                    <span>{isBn ? 'বিক্রয় রিপোর্ট দেখুন' : 'Show Sale Report'}</span>
                    {showSummaryCard && <CheckCircle2 className="w-3.5 h-3.5 text-[#129958]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFilters((prev) => !prev);
                      setShowMoreMenu(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center justify-between cursor-pointer"
                  >
                    <span>{isBn ? 'তারিখ ও পেমেন্ট ফিল্টার' : 'Date & Mode Filters'}</span>
                    {showFilters && <CheckCircle2 className="w-3.5 h-3.5 text-[#0066cc]" />}
                  </button>
                </div>

                <div className="py-1">
                  <div className="px-3.5 py-1 text-[10px] font-bold text-stone-400 uppercase">
                    {isBn ? 'সাজানোর ক্রম' : 'Sort By'}
                  </div>
                  {(
                    [
                      { id: 'date-desc', label: isBn ? 'নতুন বিল আগে' : 'Newest First' },
                      { id: 'date-asc', label: isBn ? 'পুরোনো বিল আগে' : 'Oldest First' },
                      { id: 'amount-desc', label: isBn ? 'টাকার পরিমাণ (বেশি)' : 'Amount (High to Low)' },
                      { id: 'name-asc', label: isBn ? 'পার্টির নাম (A-Z)' : 'Party Name (A-Z)' },
                    ] as { id: SortOption; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setLocalSort(opt.id);
                        setShowMoreMenu(false);
                      }}
                      className={`w-full text-left px-3.5 py-1.5 text-xs font-medium flex items-center justify-between cursor-pointer ${
                        localSort === opt.id
                          ? 'text-[#0066cc] font-bold bg-blue-50/60'
                          : 'text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {localSort === opt.id && <CheckCircle2 className="w-3.5 h-3.5 text-[#0066cc]" />}
                    </button>
                  ))}
                </div>

                {onOpenRecycleBin && (
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        onOpenRecycleBin();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Trash2 className="w-4 h-4 text-rose-600 stroke-[2.2]" />
                        <span>{isBn ? 'রিসাইকেল বিন (Recycle Bin)' : 'Recycle Bin'}</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sale Report Section (Upper side above invoice list) */}
      <div className="px-3 sm:px-4 py-2.5 bg-gradient-to-b from-slate-50 to-stone-50/70 border-b border-stone-200">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-100 text-[#0066cc] flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-xs sm:text-sm font-black text-stone-900 tracking-tight">
                  {isBn ? 'বিক্রয় রিপোর্ট (Sale Report)' : 'Sale Report'}
                </h2>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-600">
                  {stats.totalCount} {isBn ? 'বিল' : 'Bills'}
                </span>
                {stats.estimateCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">
                    {isBn ? `এস্টিমেট: ${sym} ${formatAmount(stats.estimateTotal)}` : `Est: ${sym} ${formatAmount(stats.estimateTotal)}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenMonthlyReport && (
              <button
                type="button"
                onClick={() => onOpenMonthlyReport(selectedMonth)}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
              >
                <span>{isBn ? '📅 মাসিক রিপোর্ট' : '📅 Monthly'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSummaryCard((prev) => !prev)}
              className="px-2 py-1 rounded-lg bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-bold text-stone-600 flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <span>{showSummaryCard ? (isBn ? 'লুকান' : 'Hide') : (isBn ? 'দেখুন' : 'Show')}</span>
              {showSummaryCard ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {showSummaryCard && (
          <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 animate-in fade-in duration-150">
            <div className="p-2.5 rounded-xl bg-white border border-stone-200/90 shadow-2xs">
              <span className="block text-[10px] uppercase font-bold text-stone-500">
                {paymentFilter === 'estimate'
                  ? isBn ? 'মোট এস্টিমেট' : 'Total Estimate'
                  : isBn ? 'মোট বিক্রয় (Sales)' : 'Total Sales'}
              </span>
              <span className="text-sm sm:text-base font-black text-stone-900 block mt-0.5 truncate">
                {sym} {formatAmount(paymentFilter === 'estimate' ? stats.estimateTotal : stats.salesRevenue)}
              </span>
              <span className="block text-[10px] text-stone-400 mt-0.5">
                {paymentFilter === 'estimate'
                  ? `${stats.estimateCount} ${isBn ? 'টি এস্টিমেট' : 'estimates'}`
                  : `${stats.salesCount} ${isBn ? 'টি সেল বিল' : 'sale bills'}`}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-emerald-200/90 shadow-2xs">
              <span className="block text-[10px] uppercase font-bold text-[#129958]">
                {isBn ? 'আদায় (Paid)' : 'Paid Received'}
              </span>
              <span className="text-sm sm:text-base font-black text-[#129958] block mt-0.5 truncate">
                {sym} {formatAmount(stats.paidRevenue)}
              </span>
              <span className="block text-[10px] text-stone-400 mt-0.5 truncate">
                Cash {formatAmount(stats.cashPaid)} • UPI {formatAmount(stats.upiPaid)}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-rose-200/90 shadow-2xs">
              <span className="block text-[10px] uppercase font-bold text-rose-600">
                {isBn ? 'বাকি (Due)' : 'Due Receivable'}
              </span>
              <span className="text-sm sm:text-base font-black text-rose-600 block mt-0.5 truncate">
                {sym} {formatAmount(stats.dueRevenue)}
              </span>
              <span className="block text-[10px] text-stone-400 mt-0.5">
                {isBn ? 'বকেয়া পাওনা' : 'Outstanding'}
              </span>
            </div>

            <div
              onClick={() => setDatePreset((prev) => (prev === 'today' ? 'all' : 'today'))}
              className={`p-2.5 rounded-xl border shadow-2xs cursor-pointer transition-colors ${
                datePreset === 'today'
                  ? 'bg-blue-50 border-blue-300'
                  : 'bg-white border-blue-200/80 hover:bg-blue-50/40'
              }`}
              title={isBn ? 'আজকের বিল ফিল্টার করতে ক্লিক করুন' : 'Click to toggle Today filter'}
            >
              <span className="block text-[10px] uppercase font-bold text-[#0066cc]">
                {isBn ? "আজকের বিক্রয় (Today)" : "Today's Sale"}
              </span>
              <span className="text-sm sm:text-base font-black text-[#0066cc] block mt-0.5 truncate">
                {sym} {formatAmount(stats.todayRevenue)}
              </span>
              <span className="block text-[10px] text-stone-500 mt-0.5">
                {stats.todayCount} {isBn ? 'টি বিল আজ' : 'bills today'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Filter Bar (when Filter icon is tapped) */}
      {showFilters && (
        <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs animate-in fade-in duration-150">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(['all', 'today', 'yesterday', 'week', 'month', 'custom'] as DateFilterPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDatePreset(preset)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                  datePreset === preset
                    ? 'bg-[#0066cc] text-white'
                    : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {preset === 'all'
                  ? 'All'
                  : preset === 'today'
                  ? 'Today'
                  : preset === 'yesterday'
                  ? 'Yesterday'
                  : preset === 'week'
                  ? '7 Days'
                  : preset === 'month'
                  ? isBn
                    ? 'মাসিক'
                    : 'Month'
                  : 'Custom'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 ml-auto flex-wrap">
            {uniqueCashiers.length > 0 && (
              <select
                value={cashierFilter}
                onChange={(e) => setCashierFilter(e.target.value)}
                className="bg-white border border-stone-200 text-stone-700 text-[11px] font-semibold px-2.5 py-1 rounded-full focus:outline-none focus:border-[#0066cc] cursor-pointer"
              >
                <option value="all">{isBn ? 'সব স্টাফ / ক্যাশিয়ার' : 'All Staff / Cashiers'}</option>
                {uniqueCashiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    👤 {c.label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as any)}
              className="bg-white border border-stone-200 text-stone-700 text-[11px] font-semibold px-2.5 py-1 rounded-full focus:outline-none focus:border-[#0066cc] cursor-pointer"
            >
              <option value="all">All Modes</option>
              <option value="tailoring">✂️ Tailoring Orders</option>
              <option value="estimate">Estimate</option>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="split">Split</option>
              <option value="return">Return / Exchange</option>
              <option value="due">Due</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setDatePreset('all');
                  setPaymentFilter('all');
                  setCashierFilter('all');
                  setCustomDate('');
                }}
                className="text-[11px] text-rose-600 font-semibold px-2 py-0.5 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {datePreset === 'month' && (
            <div className="w-full flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/70 mt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-stone-500 font-medium">
                  {isBn ? 'মাস:' : 'Month:'}
                </span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonth(e.target.value);
                  }}
                  className="bg-white border border-stone-200 rounded-lg px-2 py-1 text-xs font-mono font-bold text-stone-700"
                />
              </div>
              {onOpenMonthlyReport && (
                <button
                  type="button"
                  onClick={() => onOpenMonthlyReport(selectedMonth)}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isBn ? 'বিস্তারিত মাসিক রিপোর্ট →' : 'Full Monthly Report →'}
                </button>
              )}
            </div>
          )}

          {datePreset === 'custom' && (
            <div className="w-full flex items-center gap-2 pt-1.5 border-t border-stone-200/70 mt-1">
              <span className="text-xs text-stone-500 font-medium">Date:</span>
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="bg-white border border-stone-200 text-xs px-2.5 py-1 rounded-lg font-mono focus:outline-none focus:border-[#0066cc]"
              />
            </div>
          )}
        </div>
      )}

      {/* 2. PARTY / INVOICE LIST ROWS (Exact match to uploaded screenshot) */}
      {filteredBills.length === 0 ? (
        <div className="py-16 px-4 text-center space-y-2">
          <FileText className="w-10 h-10 text-stone-300 mx-auto" />
          <p className="text-sm font-semibold text-stone-700">
            {isBn ? 'কোনো পার্টি বা বিল পাওয়া যায়নি' : 'No party or invoices found'}
          </p>
          <p className="text-xs text-stone-400">
            {isBn
              ? 'নতুন বিল তৈরি করতে উপরে "+ New Party" বাটনে ট্যাপ করুন'
              : 'Tap "+ New Party" above to create a new bill'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-stone-100 bg-white">
          {filteredBills.map((bill) => {
            const partyName = getPartyDisplayName(bill.customerName);
            const formattedDate = formatPartyDate(bill.timestamp, bill.date);
            const isEstBill =
              bill.paymentMethod === 'estimate' ||
              bill.paymentStatus === 'ESTIMATE' ||
              Boolean(bill.isEstimate);
            const isDue =
              !isEstBill &&
              (bill.paymentMethod === 'due' ||
                bill.paymentStatus === 'DUE' ||
                bill.paymentStatus === 'PARTIAL' ||
                (bill.balance !== undefined && bill.balance > 0));
            const dueAmt = isDue
              ? bill.balance !== undefined && bill.balance > 0
                ? bill.balance
                : Math.max(0, bill.grandTotal - (bill.paidAmount || 0)) || bill.grandTotal
              : 0;

            const discPercent =
              bill.discountType === 'percent' && bill.discountValue
                ? bill.discountValue
                : bill.subtotal > 0 && bill.discount > 0
                ? Math.round((bill.discount / bill.subtotal) * 100 * 10) / 10
                : 0;

            return (
              <div
                key={bill.id}
                onClick={() => onViewReceipt(bill)}
                className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-stone-50/80 active:bg-stone-100 transition-colors cursor-pointer select-none"
              >
                {/* Left Column: Party Name & Date */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[15px] sm:text-[16px] font-normal text-stone-900 leading-snug truncate">
                      {partyName}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded">
                      #{bill.invoiceNo}
                    </span>
                    {bill.isGstBill && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-mono font-black border border-emerald-300">
                        GST {bill.gstRate ? `${bill.gstRate}%` : ''}
                      </span>
                    )}
                    {bill.discount > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200"
                        title={
                          isBn
                            ? `ডিসকাউন্ট: -${sym}${bill.discount}`
                            : `Discount: -${sym}${bill.discount}`
                        }
                      >
                        <span>🏷️</span>
                        <span>-{sym}{bill.discount}</span>
                      </span>
                    )}
                    {bill.isReturn ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold border border-rose-200">
                        {isBn ? 'রিটার্ন / এক্সচেঞ্জ' : 'RETURN / EXCH'}
                      </span>
                    ) : !isEstBill && bill.paymentMethod === 'cash' ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                        {isBn ? 'ক্যাশ (Cash)' : 'CASH'}
                        {isDue && (bill.paymentStatus === 'PARTIAL' ? ' • আংশিক' : ' • বাকি')}
                      </span>
                    ) : !isEstBill && bill.paymentMethod === 'upi' ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-700 text-[10px] font-bold border border-purple-200">
                        {isBn ? 'ইউপিআই (UPI)' : 'UPI'}
                        {isDue && (bill.paymentStatus === 'PARTIAL' ? ' • আংশিক' : ' • বাকি')}
                      </span>
                    ) : !isEstBill && bill.paymentMethod === 'card' ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-200">
                        {isBn ? 'কার্ড (Card)' : 'CARD'}
                        {isDue && (bill.paymentStatus === 'PARTIAL' ? ' • আংশিক' : ' • বাকি')}
                      </span>
                    ) : !isEstBill && bill.paymentMethod === 'split' ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                        {isBn ? 'স্প্লিট (Split)' : 'SPLIT'}
                        {isDue && ' • বাকি'}
                      </span>
                    ) : !isEstBill && bill.paymentMethod !== 'due' && !isDue ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        {isBn ? 'ক্যাশ (Cash / Paid)' : 'CASH / PAID'}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[12px] sm:text-[13px] font-normal text-stone-400 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>{formattedDate}</span>
                    {bill.isTailoring && bill.deliveryDate && (
                      <span className="text-purple-700 font-medium">
                        • Delivery: {bill.deliveryDate}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Column: Amount & Status + Quick Edit */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-[15px] sm:text-[16px] font-semibold leading-snug ${
                        isEstBill
                          ? 'text-blue-600'
                          : isDue
                          ? 'text-rose-600'
                          : 'text-[#129958]'
                      }`}
                    >
                      {sym} {formatAmount(isDue ? dueAmt : bill.grandTotal)}
                    </div>
                    <div
                      className={`text-[12px] font-medium mt-0.5 ${
                        isEstBill
                          ? 'text-blue-600 font-bold'
                          : isDue
                          ? 'text-rose-600'
                          : 'text-[#129958]'
                      }`}
                    >
                      {isEstBill
                        ? isBn
                          ? 'এস্টিমেট (Estimate)'
                          : 'Estimate'
                        : isDue
                        ? isBn
                          ? 'বাকি (Due)'
                          : "You'll Get (Due)"
                        : isBn
                        ? 'নগদ (Paid)'
                        : 'Paid'}
                    </div>
                    {bill.discount > 0 && (
                      <div className="text-[10px] font-bold text-emerald-600 mt-0.5">
                        -{sym}{bill.discount}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sendWhatsAppBillForInvoice(bill, settings);
                    }}
                    className="p-2 rounded-xl text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 border border-emerald-200/60 shadow-2xs transition-colors cursor-pointer"
                    title={isBn ? 'হোয়াটসঅ্যাপে সরাসরি বিল পাঠান (WhatsApp Bill)' : 'Send WhatsApp Bill'}
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                  </button>
                  {!isEstBill && isDue && dueAmt > 0 && settings.upiId?.trim() && settings.attachDuePaymentLinkAndQr !== false && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void shareInvoiceDueQrCard(bill, settings);
                      }}
                      className="p-2 rounded-xl text-teal-700 hover:text-teal-800 hover:bg-teal-50 border border-teal-200/70 shadow-2xs transition-colors cursor-pointer"
                      title={isBn ? 'বাকি টাকার QR কোড ছবি শেয়ার করুন' : 'Share Due QR Image'}
                    >
                      <QrCode className="w-4 h-4 text-teal-700" />
                    </button>
                  )}
                  {onOpenReturnExchange && !isEstBill && !bill.isReturn && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenReturnExchange(bill);
                      }}
                      className="p-2 rounded-xl text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      title={isBn ? 'পণ্য রিটার্ন / এক্সচেঞ্জ করুন' : 'Return / Exchange Items'}
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingBill(bill);
                    }}
                    className="p-2 rounded-xl text-stone-400 hover:text-blue-600 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition-colors cursor-pointer"
                    title={isBn ? 'ইনভয়েস এডিট করুন' : 'Edit Invoice'}
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteConfirmBill({
                          id: bill.id,
                          invoiceNo: bill.invoiceNo,
                          customerName: bill.customerName,
                          amount: bill.grandTotal,
                        });
                      }}
                      className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      title={isBn ? 'ইনভয়েস মুছুন' : 'Delete Invoice'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Invoice Modal */}
      {editingBill && (
        <EditInvoiceModal
          bill={editingBill}
          isOpen={Boolean(editingBill)}
          settings={settings}
          language={language}
          onClose={() => setEditingBill(null)}
          onSave={(updated) => {
            if (onUpdateBill) onUpdateBill(updated);
            setEditingBill(null);
          }}
          onDelete={(id) => {
            onDeleteBill(id);
            setEditingBill(null);
          }}
          onLoadInBilling={(bill) => {
            if (onLoadIntoBilling) {
              onLoadIntoBilling(bill);
            }
            setEditingBill(null);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmBill && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4 border border-stone-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-stone-900">
                {isBn ? 'ইনভয়েস মুছে ফেলতে চান?' : 'Delete this Invoice?'}
              </h3>
              <p className="text-xs text-stone-500 font-mono">
                #{deleteConfirmBill.invoiceNo} • {sym} {formatAmount(deleteConfirmBill.amount)}
              </p>
              {deleteConfirmBill.customerName && (
                <p className="text-xs text-stone-600 font-medium">
                  {deleteConfirmBill.customerName}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmBill(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteBill(deleteConfirmBill.id);
                  setDeleteConfirmBill(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-md shadow-rose-600/20 transition-colors cursor-pointer"
              >
                {isBn ? 'হ্যাঁ, মুছুন' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
