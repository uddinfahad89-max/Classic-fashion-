import React, { useMemo, useState } from 'react';
import {
  X,
  Award,
  Search,
  Plus,
  Minus,
  Phone,
  UserCheck,
  Crown,
} from 'lucide-react';
import { Language, LoyaltyCustomer, ThermalPrinterSettings } from '../types';
import { storageService } from '../services/storageService';
import { firebaseService } from '../services/firebaseService';
import { useBackHandler } from '../utils/useBackHandler';

interface LoyaltyDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ThermalPrinterSettings;
  language?: Language;
  onSelectCustomerForBill?: (customer: LoyaltyCustomer) => void;
}

export const LoyaltyDirectoryModal: React.FC<LoyaltyDirectoryModalProps> = ({
  isOpen,
  onClose,
  settings,
  language = 'bn',
  onSelectCustomerForBill,
}) => {
  const isBn = language === 'bn';
  const isHi = language === 'hi';
  const txt = (bn: string, en: string, hi: string) =>
    isHi ? hi : isBn ? bn : en;

  useBackHandler(
    'loyaltyDirectoryModal',
    isOpen,
    () => {
      onClose();
      return true;
    },
    43
  );

  const [customers, setCustomers] = useState<LoyaltyCustomer[]>(() =>
    storageService.getLoyaltyCustomers()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'Silver' | 'Gold' | 'Platinum'>('all');

  React.useEffect(() => {
    if (isOpen) {
      setCustomers(storageService.getLoyaltyCustomers());
    }
  }, [isOpen]);

  const hideCurrency =
    settings.hideCurrencySymbol ||
    settings.currencySymbol === '₹' ||
    !settings.currencySymbol;
  const sym = hideCurrency ? 'Rs ' : `${settings.currencySymbol} `;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (tierFilter !== 'all' && c.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [customers, searchQuery, tierFilter]);

  if (!isOpen) return null;

  const handleAdjustPoints = (id: string, delta: number) => {
    const updated = storageService.adjustLoyaltyPoints(id, delta);
    if (updated) {
      setCustomers(storageService.getLoyaltyCustomers());
      firebaseService.syncLoyaltyCustomer(updated);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 bg-stone-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
              <Crown className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {txt(
                  'মেম্বারশিপ ও লয়ালটি পয়েন্ট তালিকা (CRM)',
                  'Customer Loyalty & Membership Directory',
                  'ग्राहक लॉयल्टी और मेंबरशिप पॉइंट्स'
                )}
              </h3>
              <p className="text-[11px] text-stone-300 truncate">
                {txt(
                  `মোট সদস্য: ${customers.length} জন • Silver / Gold / Platinum`,
                  `${customers.length} Members • Auto points per purchase`,
                  `${customers.length} सदस्य`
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

        {/* Search & Tier Filter */}
        <div className="p-3.5 bg-white border-b border-stone-200 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={txt(
                'কাস্টমারের নাম বা ফোন নম্বর খুঁজুন...',
                'Search member by name or phone...',
                'नाम या मोबाइल से खोजें...'
              )}
              className="w-full h-10 bg-stone-50 border border-stone-200 pl-9 pr-3 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 'Platinum', 'Gold', 'Silver'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 ${
                  tierFilter === tier
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {tier === 'all' ? txt('সকল সদস্য', 'All Members', 'सभी') : tier}
              </button>
            ))}
          </div>
        </div>

        {/* Member List */}
        <div className="p-3.5 overflow-y-auto space-y-2 flex-1 bg-stone-50/50">
          {filtered.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-2xl border border-stone-200 space-y-1.5">
              <Award className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="text-xs sm:text-sm font-semibold text-stone-600">
                {txt(
                  'এখনো কোনো লয়ালটি মেম্বার নেই',
                  'No loyalty members found yet',
                  'कोई लॉयल्टी मेंबर नहीं मिला'
                )}
              </p>
              <p className="text-[11px] text-stone-400">
                {txt(
                  'বিল করার সময় কাস্টমারের মোবাইল নম্বর দিলে অটোমেটিক পয়েন্ট জমা হবে।',
                  'Enter customer phone number during billing to auto-enroll & earn points.',
                  'बिलिंग में मोबाइल नंबर डालें — पॉइंट्स अपने आप जुड़ जाएंगे।'
                )}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100">
              {filtered.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-stone-900 truncate">
                        {c.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          c.tier === 'Platinum'
                            ? 'bg-stone-900 text-amber-300 border-stone-900'
                            : c.tier === 'Gold'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-stone-100 text-stone-700 border-stone-200'
                        }`}
                      >
                        {c.tier}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5 flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {c.phone}
                      </span>
                      <span>•</span>
                      <span>
                        {c.visitsCount} {txt('ভিজিট', 'visits', 'विज़िट')}
                      </span>
                      <span>•</span>
                      <span>
                        {txt('মোট কেনাকাটা:', 'Spent:', 'खर्च:')} {sym}
                        {c.totalSpent.toFixed(0)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-xl px-2 py-1">
                      <button
                        type="button"
                        onClick={() => handleAdjustPoints(c.id, -10)}
                        className="w-6 h-6 rounded-lg hover:bg-amber-100 flex items-center justify-center text-amber-900 cursor-pointer"
                        title="-10 pts"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-1.5 font-mono tabular-nums font-black text-xs text-amber-900">
                        {c.points} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustPoints(c.id, 10)}
                        className="w-6 h-6 rounded-lg hover:bg-amber-100 flex items-center justify-center text-amber-900 cursor-pointer"
                        title="+10 pts"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {onSelectCustomerForBill && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCustomerForBill(c);
                          onClose();
                        }}
                        className="h-9 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>{txt('বিলে নিন', 'Use in Bill', 'बिल में जोड़ें')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
