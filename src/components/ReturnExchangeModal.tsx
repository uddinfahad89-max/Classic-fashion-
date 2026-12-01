import React, { useMemo, useState } from 'react';
import {
  X,
  RotateCcw,
  Search,
  ArrowLeftRight,
  Plus,
  Minus,
  Check,
  Package,
  Receipt,
} from 'lucide-react';
import {
  BillInvoice,
  BillItem,
  Language,
  ProductStockItem,
  ThermalPrinterSettings,
  UserProfile,
} from '../types';
import { storageService } from '../services/storageService';
import { useBackHandler } from '../utils/useBackHandler';

interface ReturnExchangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  bills: BillInvoice[];
  products: ProductStockItem[];
  settings: ThermalPrinterSettings;
  userProfile: UserProfile;
  language?: Language;
  initialInvoiceId?: string;
  onProcessReturnExchange: (payload: {
    originalBill: BillInvoice;
    returnedItems: BillItem[];
    exchangeItems: BillItem[];
    returnReason: string;
    refundTotal: number;
    exchangeTotal: number;
    netSettlement: number; // positive = customer pays extra; negative = shop refunds customer
    settlementMethod: 'cash' | 'upi' | 'card';
  }) => void;
}

export const ReturnExchangeModal: React.FC<ReturnExchangeModalProps> = ({
  isOpen,
  onClose,
  bills,
  products,
  settings,
  language = 'bn',
  initialInvoiceId,
  onProcessReturnExchange,
}) => {
  const isBn = language === 'bn';
  const isHi = language === 'hi';
  const txt = (bn: string, en: string, hi: string) =>
    isHi ? hi : isBn ? bn : en;

  useBackHandler(
    'returnExchangeModal',
    isOpen,
    () => {
      onClose();
      return true;
    },
    46
  );

  const [billSearch, setBillSearch] = useState('');
  const [selectedBillId, setSelectedBillId] = useState<string>(
    () => initialInvoiceId || ''
  );
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [exchangeCart, setExchangeCart] = useState<BillItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<'cash' | 'upi' | 'card'>('cash');

  // Reset per-bill quantities if modal re-opens with specific initialInvoiceId
  React.useEffect(() => {
    if (isOpen && initialInvoiceId) {
      setSelectedBillId(initialInvoiceId);
      setReturnQuantities({});
      setExchangeCart([]);
    }
  }, [isOpen, initialInvoiceId]);

  const hideCurrency =
    settings.hideCurrencySymbol ||
    settings.currencySymbol === '₹' ||
    !settings.currencySymbol;
  const sym = hideCurrency ? 'Rs ' : `${settings.currencySymbol} `;

  const eligibleBills = useMemo(() => {
    return bills.filter((b) => {
      if (b.isReturn) return false;
      const isEst =
        b.paymentMethod === 'estimate' ||
        b.paymentStatus === 'ESTIMATE' ||
        Boolean(b.isEstimate);
      return !isEst;
    });
  }, [bills]);

  const filteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    const list = q
      ? eligibleBills.filter(
          (b) =>
            b.invoiceNo.toLowerCase().includes(q) ||
            (b.customerName || '').toLowerCase().includes(q) ||
            (b.customerPhone || '').toLowerCase().includes(q)
        )
      : eligibleBills;
    return list.slice(0, 25);
  }, [eligibleBills, billSearch]);

  const selectedBill = useMemo(
    () => eligibleBills.find((b) => b.id === selectedBillId) || null,
    [eligibleBills, selectedBillId]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.barcode || '').toLowerCase().includes(q)
        )
      : products;
    return list.slice(0, 20);
  }, [products, productSearch]);

  const returnedItems = useMemo<BillItem[]>(() => {
    if (!selectedBill) return [];
    const list: BillItem[] = [];
    for (const item of selectedBill.items) {
      const rq = returnQuantities[item.id] || 0;
      if (rq > 0) {
        const clampedQty = Math.min(item.qty, rq);
        list.push({
          ...item,
          qty: clampedQty,
          total: Math.round(item.price * clampedQty * 100) / 100,
        });
      }
    }
    return list;
  }, [selectedBill, returnQuantities]);

  const returnCreditValue = useMemo(
    () => returnedItems.reduce((sum, it) => sum + it.total, 0),
    [returnedItems]
  );

  const exchangeTotalValue = useMemo(
    () => exchangeCart.reduce((sum, it) => sum + it.total, 0),
    [exchangeCart]
  );

  // Positive = customer pays extra; Negative = shop refunds money
  const netSettlement = Math.round((exchangeTotalValue - returnCreditValue) * 100) / 100;

  if (!isOpen) return null;

  const handleToggleReturnItem = (item: BillItem, delta: number) => {
    setReturnQuantities((prev) => {
      const current = prev[item.id] || 0;
      const next = Math.max(0, Math.min(item.qty, current + delta));
      return { ...prev, [item.id]: next };
    });
  };

  const handleAddExchangeProduct = (prod: ProductStockItem) => {
    setExchangeCart((prev) => {
      const existing = prev.find((p) => p.productId === prod.id || p.name === prod.name);
      if (existing) {
        return prev.map((p) =>
          p.id === existing.id
            ? {
                ...p,
                qty: p.qty + 1,
                total: Math.round(p.price * (p.qty + 1) * 100) / 100,
              }
            : p
        );
      }
      return [
        ...prev,
        {
          id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: prod.name,
          price: prod.price,
          qty: 1,
          unit: prod.unit || 'Pcs',
          total: prod.price,
          barcode: prod.barcode,
          productId: prod.id,
        },
      ];
    });
  };

  const handleUpdateExchangeQty = (id: string, delta: number) => {
    setExchangeCart((prev) =>
      prev
        .map((it) => {
          if (it.id !== id) return it;
          const nextQty = it.qty + delta;
          if (nextQty <= 0) return null;
          return {
            ...it,
            qty: nextQty,
            total: Math.round(it.price * nextQty * 100) / 100,
          };
        })
        .filter(Boolean) as BillItem[]
    );
  };

  const handleConfirm = () => {
    if (!selectedBill || returnedItems.length === 0) return;
    onProcessReturnExchange({
      originalBill: selectedBill,
      returnedItems,
      exchangeItems: exchangeCart,
      returnReason: returnReason.trim() || (exchangeCart.length > 0 ? 'Size / Item Exchange' : 'Customer Return'),
      refundTotal: returnCreditValue,
      exchangeTotal: exchangeTotalValue,
      netSettlement,
      settlementMethod: refundMethod,
    });
    setReturnQuantities({});
    setExchangeCart([]);
    setReturnReason('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 bg-stone-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-300 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {txt(
                  'পণ্য রিটার্ন, সাইজ এক্সচেঞ্জ ও ক্রেডিট নোট',
                  'Product Return, Exchange & Credit Note',
                  'प्रोडक्ट रिटर्न व एक्सचेंज'
                )}
              </h3>
              <p className="text-[11px] text-stone-300 truncate">
                {txt(
                  'মূল বিল বাছুন → ফেরত পণ্য ও বদলি পণ্য দিন → স্টক ও ক্যাশ অটো অ্যাডজাস্ট হবে',
                  'Select original bill → pick returned & replacement items → auto stock & refund',
                  'बिल चुनें → रिटर्न व बदली आइटम जोड़ें'
                )}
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
        <div className="p-4 overflow-y-auto space-y-4 flex-1 bg-stone-50/50">
          {/* Step 1: Select Invoice */}
          {!selectedBill ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder={txt(
                    'বিল নম্বর, কাস্টমারের নাম বা মোবাইল নম্বর দিয়ে খুঁজুন...',
                    'Search by Bill #, customer name or phone...',
                    'बिल नंबर, नाम या फोन से खोजें...'
                  )}
                  className="w-full h-11 bg-white border border-stone-200 pl-10 pr-4 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-600"
                />
              </div>

              {filteredBills.length === 0 ? (
                <div className="py-12 text-center bg-white rounded-2xl border border-stone-200 text-xs text-stone-500">
                  {txt('রিটার্ন করার মতো কোনো বিল পাওয়া যায়নি', 'No eligible bills found for return', 'कोई बिल नहीं मिला')}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 max-h-96 overflow-y-auto">
                  {filteredBills.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBillId(b.id);
                        setReturnQuantities({});
                        setExchangeCart([]);
                      }}
                      className="w-full p-3.5 hover:bg-stone-50 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                            #{b.invoiceNo}
                          </span>
                          <span className="font-bold text-xs sm:text-sm text-stone-900 truncate">
                            {b.customerName || txt('সাধারণ কাস্টমার', 'Cash Customer', 'ग्राहक')}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5 font-mono">
                          {b.date} • {b.items.length} {txt('টি আইটেম', 'items', 'आइटम')}
                          {b.customerPhone ? ` • ${b.customerPhone}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums font-bold text-sm text-stone-900">
                          {sym}
                          {b.grandTotal.toFixed(0)}
                        </div>
                        <span className="text-[10px] font-bold text-blue-600">
                          {txt('নির্বাচন →', 'Select →', 'चुनें →')}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Selected Bill Banner */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <Receipt className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                      #{selectedBill.invoiceNo} •{' '}
                      {selectedBill.customerName || 'Cash Customer'}
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono">
                      {selectedBill.date} • {txt('মোট বিল:', 'Bill Total:', 'कुल बिल:')}{' '}
                      {sym}
                      {selectedBill.grandTotal.toFixed(2)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBillId('');
                    setReturnQuantities({});
                    setExchangeCart([]);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer shrink-0"
                >
                  {txt('অন্য বিল বাছুন', 'Change Bill', 'बिल बदलें')}
                </button>
              </div>

              {/* Step 2: Pick Items to Return */}
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-rose-50/70 border-b border-rose-100 flex items-center justify-between text-xs font-bold text-rose-900">
                  <span>{txt('১. ফেরত নেওয়া আইটেম সিলেক্ট করুন', '1. Select Returned Items & Qty', '1. वापस लिए गए आइटम चुनें')}</span>
                  <span className="font-mono tabular-nums">
                    {txt('ক্রেডিট:', 'Credit:', 'क्रेडिट:')} {sym}
                    {returnCreditValue.toFixed(2)}
                  </span>
                </div>
                <div className="divide-y divide-stone-100">
                  {selectedBill.items.map((item) => {
                    const rQty = returnQuantities[item.id] || 0;
                    return (
                      <div
                        key={item.id}
                        className="p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-stone-500 font-mono tabular-nums">
                            {txt('কেনা ছিল:', 'Sold:', 'बेचा गया:')} {item.qty} × {sym}
                            {item.price.toFixed(0)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleReturnItem(item, -1)}
                            disabled={rQty <= 0}
                            className="w-8 h-8 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono tabular-nums font-bold text-sm text-rose-700">
                            {rQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleReturnItem(item, 1)}
                            disabled={rQty >= item.qty}
                            className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Optional Exchange / Replacement Items */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                  <span className="flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-blue-600" />
                    <span>
                      {txt(
                        '২. এক্সচেঞ্জ / বদলি পণ্য যোগ করুন (ঐচ্ছিক)',
                        '2. Replacement / Exchange Items (Optional)',
                        '2. बदली (एक्सचेंज) प्रोडक्ट जोड़ें (वैकल्पिक)'
                      )}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-blue-700">
                    {sym}
                    {exchangeTotalValue.toFixed(2)}
                  </span>
                </div>

                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder={txt(
                    'স্টক থেকে বদলি পণ্যের নাম বা বারকোড খুঁজুন...',
                    'Search replacement item by name or barcode...',
                    'नाम या बारकोड से नया आइटम खोजें...'
                  )}
                  className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs font-medium focus:outline-none focus:border-blue-600 focus:bg-white"
                />

                {productSearch.trim() && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pt-1">
                    {filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleAddExchangeProduct(p)}
                        className="p-2 rounded-xl border border-stone-200 hover:border-blue-400 hover:bg-blue-50/60 flex items-center justify-between text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-stone-900 truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-stone-500 font-mono">
                            Stock: {p.stock || 0}
                          </div>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-bold text-blue-700 shrink-0 ml-2">
                          +{sym}
                          {p.price}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {exchangeCart.length > 0 && (
                  <div className="divide-y divide-stone-100 border border-blue-200 rounded-xl overflow-hidden">
                    {exchangeCart.map((ex) => (
                      <div
                        key={ex.id}
                        className="px-3 py-2 bg-blue-50/40 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 font-bold text-stone-900 truncate">
                          {ex.name} ({sym}
                          {ex.price})
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateExchangeQty(ex.id, -1)}
                            className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono font-bold">
                            {ex.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateExchangeQty(ex.id, 1)}
                            className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 4: Reason & Settlement */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {txt('রিটার্ন / এক্সচেঞ্জের কারণ', 'Return / Exchange Reason', 'रिटर्न का कारण')}
                    </label>
                    <input
                      type="text"
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      placeholder={txt('যেমন: সাইজ পরিবর্তন / ত্রুটি', 'e.g. Size exchange / Defective', 'जैसे: साइज बदलना')}
                      className="w-full h-10 px-3 rounded-xl border border-stone-200 text-xs font-medium focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {txt('রিফান্ড / পেমেন্ট মাধ্যম', 'Refund / Settlement Mode', 'रिफंड माध्यम')}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['cash', 'upi', 'card'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setRefundMethod(m)}
                          className={`h-10 rounded-xl border text-xs font-bold uppercase cursor-pointer ${
                            refundMethod === m
                              ? 'bg-stone-900 text-white border-stone-900'
                              : 'bg-stone-50 text-stone-700 border-stone-200'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Net Summary Box */}
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    netSettlement < 0
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : netSettlement > 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-stone-100 border-stone-200 text-stone-900'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">
                      {netSettlement < 0
                        ? txt('কাস্টমারকে রিফান্ড দেবেন (Refund Payable)', 'Refund to Customer', 'ग्राहक को रिफंड')
                        : netSettlement > 0
                        ? txt('কাস্টমার থেকে অতিরিক্ত নেবেন (Balance Payable)', 'Extra Payable by Customer', 'ग्राहक से अतिरिक्त राशि')
                        : txt('সমান এক্সচেঞ্জ (কোনো টাকা লেনদেন নেই)', 'Even Exchange (Zero Balance)', 'बराबर एक्सचेंज')}
                    </div>
                    <div className="text-[11px] opacity-80 font-mono tabular-nums">
                      {txt('ফেরত:', 'Return:', 'वापसी:')} {sym}
                      {returnCreditValue.toFixed(0)} • {txt('নতুন:', 'New:', 'नया:')} {sym}
                      {exchangeTotalValue.toFixed(0)}
                    </div>
                  </div>
                  <div className="text-xl font-mono tabular-nums font-black">
                    {sym}
                    {Math.abs(netSettlement).toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {selectedBill && (
          <div className="p-3.5 bg-white border-t border-stone-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              {txt('বাতিল', 'Cancel', 'रद्द करें')}
            </button>
            <button
              type="button"
              disabled={returnedItems.length === 0}
              onClick={handleConfirm}
              className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>
                {txt(
                  'রিটার্ন / এক্সচেঞ্জ কনফার্ম ও স্লিপ তৈরি',
                  'Confirm & Generate Slip',
                  'कन्फर्म करें व स्लिप बनाएं'
                )}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
