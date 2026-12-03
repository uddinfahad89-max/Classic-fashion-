import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  Search,
  RectangleHorizontal,
  ArrowDown,
  List,
  LayoutGrid,
  MoreVertical,
  X,
  Bluetooth,
  RefreshCw,
  FileText,
  Power,
  Trash2,
  Globe,
  Settings as SettingsIcon,
  Calculator,
  Lock,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  Store,
  Receipt,
  Users,
  BookOpen,
  Truck,
  Barcode,
  UserCheck,
  Plus,
  ShoppingBag,
  Clock,
  Sparkles,
  Phone,
  Mail,
  Zap,
  HelpCircle,
  Package,
  Crown,
  KeyRound,
  Tablet,
  Pencil,
  BarChart3,
  Calendar,
  LockOpen,
  ArrowLeftRight,
  Award,
} from 'lucide-react';
import {
  ThermalPrinterSettings,
  BluetoothDeviceInfo,
  UserProfile,
  Language,
  ActiveTab,
  NetworkStatusInfo,
} from '../types';
import { storageService } from '../services/storageService';
import { useTabletMode } from '../utils/useTabletMode';
import { TabletModeSwitcherModal } from './TabletModeSwitcherModal';
import { applyScreenOrientation } from '../utils/orientationHelper';

export type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'name-asc';

interface HeaderProps {
  settings: ThermalPrinterSettings;
  bluetoothStatus: BluetoothDeviceInfo;
  onConnectBluetooth: () => void;
  onDisconnectBluetooth: (forget?: boolean) => void;
  onTestPrint: () => void;
  onOpenSettings: () => void;
  userProfile: UserProfile;
  onOpenLogin: () => void;
  onOpenStaffLogin?: () => void;
  language: Language;
  onToggleLanguage: () => void;
  onSelectLanguage?: (lang: Language) => void;
  onOpenCalculator: () => void;
  onLockApp?: () => void;
  // Google Sheets-style bar controls:
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  sortOption: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  totalInvoicesCount?: number;
  totalProductsCount?: number;
  totalStockSaleValue?: number;
  onOpenProductStock?: () => void;
  onOpenStockReport?: () => void;
  onOpenMonthlyReport?: () => void;
  networkStatus?: NetworkStatusInfo;
  onOpenDataSaver?: () => void;
  onOpenBluetoothHelp?: () => void;
  onManualSync?: () => void;
  onOpenSuperAdmin?: () => void;
  onOpenRecycleBin?: () => void;
  onUpdateSettings?: (settings: ThermalPrinterSettings) => void;
  onUpdateCashierName?: (name: string) => void;
  onOpenShiftRegister?: () => void;
  onOpenReturnExchange?: () => void;
  onOpenLoyaltyDirectory?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  bluetoothStatus,
  onConnectBluetooth,
  onDisconnectBluetooth,
  onTestPrint,
  onOpenSettings,
  onUpdateSettings,
  userProfile,
  onOpenLogin,
  onOpenStaffLogin,
  language,
  onToggleLanguage,
  onSelectLanguage,
  onOpenCalculator,
  onLockApp,
  activeTab,
  onSelectTab,
  searchTerm,
  onSearchChange,
  sortOption,
  onSortChange,
  viewMode,
  onViewModeChange,
  totalInvoicesCount = 0,
  totalProductsCount = 0,
  totalStockSaleValue = 0,
  onOpenProductStock,
  onOpenStockReport,
  onOpenMonthlyReport,
  networkStatus,
  onOpenDataSaver,
  onOpenBluetoothHelp,
  onManualSync,
  onOpenSuperAdmin,
  onOpenRecycleBin,
  onUpdateCashierName,
  onOpenShiftRegister,
  onOpenReturnExchange,
  onOpenLoyaltyDirectory,
}) => {
  const isBn = language === 'bn';
  const isHi = language === 'hi';
  const t = (bn: string, en: string, hi: string) => {
    if (language === 'hi') return hi;
    if (language === 'bn') return bn;
    return en;
  };

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const [isTopMoreMenuOpen, setIsTopMoreMenuOpen] = useState(false);
  const [isTabletModalOpen, setIsTabletModalOpen] = useState(false);
  const [isEditingCashier, setIsEditingCashier] = useState(false);
  const [cashierDraft, setCashierDraft] = useState('');

  const tabletInfo = useTabletMode(settings);
  const isLandscapeMode = settings.screenOrientation === 'landscape';
  const activeCashierName = storageService.getActiveCashierName(userProfile, settings);

  const profileRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const recycleBinCount = storageService.getRecycleBinItems().length;

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileModalOpen(false);
      }
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setIsSortDropdownOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsTopMoreMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProfileModalOpen(false);
        setIsSortDropdownOpen(false);
        setIsTopMoreMenuOpen(false);
        setIsDrawerOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Sort labels mapping
  const getSortLabel = () => {
    switch (sortOption) {
      case 'date-desc':
        return t('তারিখ (নতুন আগে)', 'Date opened by me', 'दिनांक (नया पहले)');
      case 'date-asc':
        return t('তারিখ (পুরোনো আগে)', 'Date modified', 'दिनांक (पुराना पहले)');
      case 'amount-desc':
        return t('পরিমাণ (সর্বোচ্চ)', 'Amount (High to Low)', 'राशि (अधिक से कम)');
      case 'name-asc':
        return t('নাম / বিল নং (A-Z)', 'Title (A to Z)', 'शीर्षक (A से Z)');
      default:
        return t('তারিখ অনুযায়ী', 'Date opened by me', 'दिनांक अनुसार');
    }
  };

  const userInitial = userProfile.name
    ? userProfile.name.trim().charAt(0).toUpperCase()
    : userProfile.email
    ? userProfile.email.trim().charAt(0).toUpperCase()
    : 'G';

  const isSuperAdmin = Boolean(
    userProfile.isLoggedIn &&
      userProfile.role !== 'Staff' && (
        userProfile.isSuperAdmin ||
        userProfile.role === 'Super Admin' ||
        userProfile.role === 'super_admin' ||
        (userProfile.email && userProfile.email.toLowerCase() === 'uddinfahad89@gmail.com')
      )
  );

  return (
    <>
      {/* Top Google Sheets / Drive Style Container */}
      <header
        id="google-sheets-top-header"
        className="bg-white sticky top-0 z-30 border-b border-stone-200/80 shadow-2xs select-none"
      >
        {/* Top Google Red / Material Brand Accent Strip */}
        <div className="h-1 bg-gradient-to-r from-red-500 via-emerald-500 to-blue-500 w-full" />

        {/* 1. MAIN TOP APP BAR (Hamburger + Pill Search + User Avatar) */}
        <div className="w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Hamburger Menu Button (☰) */}
          <button
            id="header-drawer-menu-btn"
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Open navigation drawer"
            className="p-2 sm:p-2.5 rounded-full text-stone-700 hover:text-stone-950 hover:bg-stone-100 active:bg-stone-200 transition-colors cursor-pointer shrink-0"
            title={isBn ? 'মেনু খুলুন' : 'Open Menu'}
          >
            <Menu className="w-5 h-5 sm:w-6 sm:h-6 text-stone-700" />
          </button>

          {/* Center: Google Sheets Style Pill Search Bar */}
          <div className="flex-1 max-w-xl relative">
            <div
              className={`flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-full bg-[#edf2f7] hover:bg-[#e2e8f0]/80 focus-within:bg-white focus-within:shadow-md focus-within:ring-2 focus-within:ring-blue-500/30 transition-all border border-transparent focus-within:border-blue-400`}
            >
              <Search className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-stone-500 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={
                  t(
                    'বিল বা হিসাব খুঁজুন (Search Sheets)...',
                    'Search Sheets, bills, dues...',
                    'बिल व हिसाब खोजें (Search Sheets)...'
                  )
                }
                className="w-full bg-transparent border-none text-xs sm:text-sm text-stone-900 placeholder:text-stone-500 font-medium focus:outline-none"
              />

              {/* Clear button when text present */}
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    searchInputRef.current?.focus();
                  }}
                  className="p-1 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
                  title={isBn ? 'মুছুন' : 'Clear search'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Quick 1-Tap Landscape Orientation Toggle inside Search Pill */}
              <button
                id="header-quick-landscape-btn"
                type="button"
                onClick={() => {
                  const nextOrientation = isLandscapeMode ? 'auto' : 'landscape';
                  applyScreenOrientation(nextOrientation, true);
                  if (onUpdateSettings) {
                    onUpdateSettings({
                      ...settings,
                      screenOrientation: nextOrientation,
                    });
                  }
                }}
                className={`px-2 py-1 rounded-full transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                  isLandscapeMode
                    ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-300/60'
                    : 'text-stone-600 hover:text-blue-700 hover:bg-stone-200/80'
                }`}
                title={
                  isLandscapeMode
                    ? isBn
                      ? 'সাধারণ মোডে ফিরুন (Exit Landscape)'
                      : 'Exit Landscape Mode'
                    : isBn
                    ? 'আড়াআড়ি স্ক্রিন (Landscape Mode)'
                    : 'Switch to Landscape Mode'
                }
                aria-label={isLandscapeMode ? 'Exit Landscape Mode' : 'Switch to Landscape Mode'}
              >
                <RectangleHorizontal className="w-4 h-4 sm:w-4.5 sm:h-4.5 stroke-[2.2]" />
                <span className="hidden sm:inline text-[11px] font-bold">
                  {isLandscapeMode
                    ? isBn
                      ? 'Landscape চালু'
                      : 'Landscape'
                    : 'Landscape'}
                </span>
              </button>
            </div>
          </div>

          {/* Right: Actions, Staff Login, Super Admin, and Profile Avatar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* If NOT logged in: Direct Staff Login & Owner Login Action Buttons */}
            {!userProfile.isLoggedIn && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenStaffLogin) onOpenStaffLogin();
                    else onOpenLogin();
                  }}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer border border-blue-400/40"
                  title={isBn ? 'স্টাফ / ক্যাশিয়ার লগইন' : 'Staff / Cashier Login'}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span className="font-extrabold">{isBn ? 'স্টাফ লগইন' : 'Staff Login'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="hidden sm:flex px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs items-center gap-1.5 border border-stone-300 shadow-2xs active:scale-95 transition-all cursor-pointer"
                  title={isBn ? 'দোকান মালিক লগইন' : 'Store Owner Login'}
                >
                  <KeyRound className="w-3.5 h-3.5 text-stone-600" />
                  <span>{isBn ? 'মালিক লগইন' : 'Owner Login'}</span>
                </button>
              </div>
            )}

            {isSuperAdmin && onOpenSuperAdmin && (
              <button
                type="button"
                id="header-super-admin-btn"
                onClick={onOpenSuperAdmin}
                className="px-2.5 py-1.5 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-stone-950 font-black text-xs flex items-center gap-1.5 shadow-sm hover:scale-105 active:scale-95 transition-all cursor-pointer border border-amber-300 ring-2 ring-amber-300/30"
                title={isBn ? 'সুপার এডমিন কন্ট্রোল ও ডাটা রিকভারি' : 'Super Admin & Data Recovery'}
              >
                <Crown className="w-3.5 h-3.5 fill-stone-950 stroke-[2.5]" />
                <span className="hidden sm:inline font-extrabold uppercase text-[11px] tracking-wide">
                  {isBn ? 'সুপার এডমিন' : 'Admin'}
                </span>
              </button>
            )}

            <div className="relative shrink-0" ref={profileRef}>
              <button
                id="google-avatar-btn"
                type="button"
                onClick={() => setIsProfileModalOpen((prev) => !prev)}
                aria-label="Open Account Profile and Security"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-bold flex items-center justify-center text-sm shadow-xs hover:ring-2 hover:ring-blue-400/80 transition-all cursor-pointer border-2 border-white"
                title={userProfile.isLoggedIn ? (userProfile.name || userProfile.email || 'Profile') : (isBn ? 'লগইন করুন' : 'Log In')}
              >
              {userProfile.isLoggedIn ? (
                <span>{userInitial}</span>
              ) : (
                <ShieldCheck className="w-5 h-5 text-white" />
              )}
            </button>

            {/* Google Account Style Popover */}
            {isProfileModalOpen && (
              <div
                id="google-account-popover"
                className="absolute right-0 top-12 w-80 bg-white rounded-3xl shadow-2xl border border-stone-200 py-3 z-50 animate-in fade-in zoom-in-95 duration-150 divide-y divide-stone-100"
              >
                {/* Profile Header */}
                {!userProfile.isLoggedIn ? (
                  <div className="px-4 py-3 text-center space-y-2">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-stone-100 text-stone-600 flex items-center justify-center shadow-inner">
                      <ShieldCheck className="w-6 h-6 text-stone-500" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-stone-900">
                        {isBn ? 'গেস্ট / অফলাইন মোড' : 'Guest / Offline Mode'}
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-0.5 leading-tight">
                        {isBn
                          ? 'দোকানের ডাটা ক্লাউডে সিঙ্ক ও সুরক্ষিত রাখতে লগইন করুন।'
                          : 'Log in to securely sync your shop data across devices.'}
                      </p>
                    </div>
                    <div className="pt-1 flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileModalOpen(false);
                          if (onOpenStaffLogin) onOpenStaffLogin();
                          else onOpenLogin();
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                      >
                        <Users className="w-4 h-4" />
                        <span>{isBn ? '👤 স্টাফ লগইন (Staff Login)' : '👤 Staff Login'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileModalOpen(false);
                          onOpenLogin();
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 active:scale-95 text-stone-800 font-bold text-xs flex items-center justify-center gap-2 border border-stone-300 transition-all cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4 text-stone-700" />
                        <span>{isBn ? '🔑 দোকান মালিক লগইন' : '🔑 Store Owner Login'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2 text-center">
                    <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-black text-xl flex items-center justify-center shadow-md mb-2">
                      {userInitial}
                    </div>
                    <h3 className="text-sm font-bold text-stone-900 truncate">
                      {userProfile.name || (userProfile.role === 'Staff' ? (isBn ? 'স্টাফ মেম্বার' : 'Staff Member') : (isBn ? 'দোকানের মালিক' : 'Store Owner'))}
                    </h3>
                    {userProfile.email && (
                      <p className="text-xs text-stone-500 font-mono truncate">
                        {userProfile.email}
                      </p>
                    )}
                    {userProfile.phone && (
                      <p className="text-[11px] text-stone-500 font-mono mt-0.5">
                        📞 {userProfile.phone}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        userProfile.role === 'Staff'
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                        {userProfile.role === 'Staff'
                          ? (isBn ? '👤 স্টাফ / ক্যাশিয়ার' : '👤 Staff / Cashier')
                          : (userProfile.role || 'Store Owner')}
                      </span>
                      {userProfile.storeName && (
                        <span className="text-[10px] text-stone-500 font-medium truncate max-w-[140px]">
                          🏪 {userProfile.storeName}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Active Cashier Name & Quick Change */}
                {onUpdateCashierName && (
                  <div className="px-4 py-2.5 bg-blue-50/60 border-b border-stone-100">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">
                          {isBn ? '👤 বিলিং ক্যাশিয়ারের নাম' : '👤 Active Cashier Name'}
                        </p>
                        {!isEditingCashier && (
                          <p className="text-xs font-extrabold text-stone-900 truncate mt-0.5">
                            {activeCashierName}
                          </p>
                        )}
                      </div>
                      {!isEditingCashier && (
                        <button
                          type="button"
                          onClick={() => {
                            setCashierDraft(
                              userProfile.role === 'Staff'
                                ? userProfile.name || ''
                                : settings.defaultCashierName || userProfile.name || ''
                            );
                            setIsEditingCashier(true);
                          }}
                          className="px-2.5 py-1 rounded-xl text-[11px] font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-100 flex items-center gap-1 transition-colors cursor-pointer shrink-0 shadow-2xs"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{isBn ? 'বদলান' : 'Change'}</span>
                        </button>
                      )}
                    </div>

                    {isEditingCashier && (
                      <div className="mt-2 flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={cashierDraft}
                          onChange={(e) => setCashierDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              onUpdateCashierName(cashierDraft);
                              setIsEditingCashier(false);
                            }
                            if (e.key === 'Escape') {
                              setIsEditingCashier(false);
                            }
                          }}
                          placeholder={isBn ? 'ক্যাশিয়ারের নাম লিখুন...' : 'Enter cashier name...'}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-bold bg-white border border-blue-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-stone-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCashierName(cashierDraft);
                            setIsEditingCashier(false);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          {isBn ? 'সেভ' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingCashier(false)}
                          className="px-2 py-1.5 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-700 text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Printer Status in Account */}
                <div className="px-4 py-2.5 flex items-center justify-between bg-stone-50/70">
                  <div className="flex items-center gap-2">
                    <Bluetooth className="w-4 h-4 text-blue-600" />
                    <div>
                      <p className="text-xs font-bold text-stone-800">
                        {isBn ? 'থার্মাল প্রিন্টার' : 'Thermal Printer'}
                      </p>
                      <p className="text-[10px] text-stone-500 truncate max-w-[140px]">
                        {bluetoothStatus.connected
                          ? bluetoothStatus.deviceName || 'Connected'
                          : bluetoothStatus.isConnecting
                          ? 'Connecting...'
                          : 'Offline'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileModalOpen(false);
                      if (bluetoothStatus.connected) {
                        onTestPrint();
                      } else {
                        onConnectBluetooth();
                      }
                    }}
                    className="px-2.5 py-1 rounded-xl text-[11px] font-bold text-blue-700 bg-white border border-stone-200 hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    {bluetoothStatus.connected ? (isBn ? 'টেস্ট' : 'Test') : (isBn ? 'কানেক্ট' : 'Connect')}
                  </button>
                </div>
                {onOpenBluetoothHelp && (
                  <div className="px-4 py-1.5 bg-blue-50/50 border-b border-stone-100 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileModalOpen(false);
                        onOpenBluetoothHelp();
                      }}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                      <span>{isBn ? 'ব্লুটুথ নট সাপোর্ট সমাধান?' : 'Bluetooth fix guide?'}</span>
                    </button>
                  </div>
                )}

                {/* Actions */}
                <div className="p-2 space-y-1">
                  {isSuperAdmin && onOpenSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileModalOpen(false);
                        onOpenSuperAdmin();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-purple-950 bg-purple-50 hover:bg-purple-100 border border-purple-200 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-purple-700" />
                        <span>{isBn ? 'সুপার এডমিন ও ডাটা রিকভারি' : 'Super Admin & Data Recovery'}</span>
                      </span>
                      <span className="text-[10px] font-black bg-amber-400 text-stone-950 px-1.5 py-0.2 rounded font-mono">
                        MASTER
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileModalOpen(false);
                      onOpenLogin();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-stone-800 hover:bg-stone-100 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-blue-600" />
                      <span>{isBn ? 'লগইন ও পিন সেটিংস (Security)' : 'Login & Security PIN'}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                  </button>

                  {userProfile.isLoggedIn && onLockApp && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileModalOpen(false);
                        onLockApp();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-amber-700" />
                        <span>{isBn ? 'অ্যাপ লক করুন (Lock App)' : 'Lock App (PIN Vault)'}</span>
                      </span>
                      <span className="text-[10px] font-mono bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded-full font-bold">
                        PIN
                      </span>
                    </button>
                  )}

                  {/* Quick Language Selector in Profile */}
                  <div className="px-3 py-2 bg-stone-50 rounded-xl border border-stone-200/70 flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{t('ভাষা', 'Language', 'भाषा')}</span>
                    </span>
                    <div className="flex items-center gap-1 bg-stone-200/70 p-0.5 rounded-lg text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectLanguage) onSelectLanguage('bn');
                          else onToggleLanguage();
                        }}
                        className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                          language === 'bn' ? 'bg-white text-blue-700 shadow-2xs font-black' : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        বাংলা
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectLanguage) onSelectLanguage('en');
                          else onToggleLanguage();
                        }}
                        className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                          language === 'en' ? 'bg-white text-blue-700 shadow-2xs font-black' : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectLanguage) onSelectLanguage('hi');
                          else onToggleLanguage();
                        }}
                        className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                          language === 'hi' ? 'bg-white text-blue-700 shadow-2xs font-black' : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        हिन्दी
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileModalOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-stone-800 hover:bg-stone-100 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <SettingsIcon className="w-4 h-4 text-stone-600" />
                      <span>{isBn ? 'দোকান ও রসিদ সেটিংস' : 'Store & POS Settings'}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                  </button>

                  {userProfile.isLoggedIn && userProfile.role !== 'Staff' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileModalOpen(false);
                        onSelectTab('staff');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-blue-800 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-blue-600" />
                        <span>{isBn ? '👥 কর্মচারী অ্যাক্সেস ও স্টাফ তালিকা' : '👥 Staff Access & Permissions'}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-blue-500" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Tablet Mode Quick Button */}
          <button
            id="header-tablet-mode-btn"
            type="button"
            onClick={() => setIsTabletModalOpen(true)}
            className={`p-2 rounded-full transition-colors cursor-pointer shrink-0 relative flex items-center justify-center ${
              tabletInfo.isTabletActive
                ? 'bg-blue-100 text-blue-800 ring-2 ring-blue-500/40'
                : 'text-stone-700 hover:text-stone-950 hover:bg-stone-100 active:bg-stone-200'
            }`}
            title={isBn ? '১০" ট্যাবলেট / বড় স্ক্রিন মোড' : '10" Tablet & Large Screen Mode'}
          >
            <Tablet className="w-5 h-5 text-current" />
            {tabletInfo.isTabletActive && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-white" />
            )}
          </button>

          {/* Top 3-Dot More Menu Button (৩ ডট মেনু) */}
          <div className="relative shrink-0" ref={moreMenuRef}>
            <button
              id="header-top-3dots-btn"
              type="button"
              onClick={() => setIsTopMoreMenuOpen((prev) => !prev)}
              aria-label="More options"
              className={`p-2 rounded-full text-stone-700 hover:text-stone-950 hover:bg-stone-100 active:bg-stone-200 transition-colors cursor-pointer shrink-0 ${
                isTopMoreMenuOpen ? 'bg-stone-100 text-stone-950 ring-2 ring-blue-500/30' : ''
              }`}
              title={isBn ? 'অন্যান্য অপশন ও রিসাইকেল বিন (৩ ডট)' : 'More options & Recycle Bin (3-dots)'}
            >
              <MoreVertical className="w-5 h-5 text-stone-700" />
            </button>

            {/* 3-Dot Dropdown Popover */}
            {isTopMoreMenuOpen && (
              <div
                id="header-top-3dots-dropdown"
                className="absolute right-0 top-11 w-64 max-h-[78vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-stone-200 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150 divide-y divide-stone-100"
              >
                {/* 1. Recycle Bin - Prominent Top Item with Badge */}
                <div className="p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsTopMoreMenuOpen(false);
                      if (onOpenRecycleBin) onOpenRecycleBin();
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50/70 hover:bg-rose-100 flex items-center justify-between transition-colors cursor-pointer border border-rose-200/60 shadow-2xs"
                  >
                    <span className="flex items-center gap-2.5">
                      <Trash2 className="w-4 h-4 text-rose-600 stroke-[2.3]" />
                      <span>{isBn ? 'রিসাইকেল বিন (Recycle Bin)' : 'Recycle Bin'}</span>
                    </span>
                    <span className="text-[10px] font-mono font-black bg-rose-600 text-white px-2 py-0.5 rounded-full shadow-2xs">
                      {recycleBinCount > 0 ? `${recycleBinCount}` : 'Bin'}
                    </span>
                  </button>
                </div>

                {/* 1B. Stock Valuation Report */}
                {onOpenStockReport && (
                  <div className="p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsTopMoreMenuOpen(false);
                        onOpenStockReport();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-indigo-800 bg-indigo-50/80 hover:bg-indigo-100 flex items-center justify-between transition-colors cursor-pointer border border-indigo-200/70"
                    >
                      <span className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>{isBn ? 'স্টক ভ্যালু রিপোর্ট' : 'Stock Value Report'}</span>
                      </span>
                      <span className="text-[10px] font-mono font-black bg-indigo-600 text-white px-2 py-0.5 rounded-full">
                        {(settings.hideCurrencySymbol || settings.currencySymbol === '₹' || !settings.currencySymbol ? 'Rs ' : `${settings.currencySymbol} `) +
                          Math.round(totalStockSaleValue).toLocaleString('en-IN')}
                      </span>
                    </button>
                  </div>
                )}

                {/* 1C. Monthly Business Report */}
                {onOpenMonthlyReport && (
                  <div className="p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsTopMoreMenuOpen(false);
                        onOpenMonthlyReport();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-teal-800 bg-teal-50/80 hover:bg-teal-100 flex items-center justify-between transition-colors cursor-pointer border border-teal-200/70"
                    >
                      <span className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>{isBn ? 'মাসিক রিপোর্ট (Monthly)' : 'Monthly Report'}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-teal-600" />
                    </button>
                  </div>
                )}

                {/* 2. Cloud Sync */}
                {onManualSync && (
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsTopMoreMenuOpen(false);
                        onManualSync();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4 text-emerald-600" />
                      <span>{isBn ? 'সব ডাটা সিঙ্ক (Cloud Sync)' : 'Sync Cloud Data'}</span>
                    </button>
                  </div>
                )}

                {/* 3. Common Quick Actions */}
                <div className="py-1">
                  {/* Tablet Mode Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsTopMoreMenuOpen(false);
                      setIsTabletModalOpen(true);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Tablet className="w-4 h-4 text-indigo-600" />
                      <span>{isBn ? '১০" ট্যাবলেট মোড (Tablet Mode)' : '10" Tablet Mode'}</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200">
                      {tabletInfo.isTabletActive ? (isBn ? 'চালু' : 'Active') : (isBn ? 'অটো' : 'Auto')}
                    </span>
                  </button>

                  {onUpdateSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({
                          ...settings,
                          showInvoicesInDaybook: !Boolean(settings.showInvoicesInDaybook),
                        });
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          {isBn ? 'ডে বুকে ডেইলি ইনভয়েস' : 'Show Bills in Daybook'}
                        </span>
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                          settings.showInvoicesInDaybook
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-stone-100 text-stone-600 border-stone-200'
                        }`}
                      >
                        {settings.showInvoicesInDaybook
                          ? isBn
                            ? 'চালু'
                            : 'ON'
                          : isBn
                          ? 'বন্ধ'
                          : 'OFF'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsTopMoreMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <SettingsIcon className="w-4 h-4 text-stone-600" />
                    <span>{isBn ? 'দোকান ও রসিদ সেটিংস' : 'Store Settings'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsTopMoreMenuOpen(false);
                      onOpenCalculator();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <Calculator className="w-4 h-4 text-blue-600" />
                    <span>{isBn ? 'হিসাব ক্যালকুলেটর (Calculator)' : 'Calculator'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsTopMoreMenuOpen(false);
                      if (bluetoothStatus.connected) {
                        onTestPrint();
                      } else {
                        onConnectBluetooth();
                      }
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bluetooth className="w-4 h-4 text-emerald-600" />
                      <span>{isBn ? 'থার্মাল প্রিন্টার' : 'Thermal Printer'}</span>
                    </span>
                    <span className="text-[10px] text-stone-500 font-medium">
                      {bluetoothStatus.connected ? 'Online' : 'Connect'}
                    </span>
                  </button>

                  {onOpenDataSaver && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsTopMoreMenuOpen(false);
                        onOpenDataSaver();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
                      <span>{isBn ? 'লো-ডাটা মোড (Data Saver)' : 'Data Saver Mode'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>

      {/* 3. GOOGLE WORKSPACE STYLE NAVIGATION DRAWER (Slides in from Left) */}
      {isDrawerOpen && (
        <div
          id="google-drawer-backdrop"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-200 animate-in fade-in"
          onClick={() => setIsDrawerOpen(false)}
        >
          <div
            id="google-drawer-panel"
            className="w-72 sm:w-80 h-full bg-white shadow-2xl flex flex-col justify-between overflow-y-auto transform transition-transform duration-200 animate-in slide-in-from-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Top Header */}
            <div>
              <div className="p-4 bg-gradient-to-r from-emerald-600 to-teal-700 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center font-black text-lg border border-white/20">
                    {userInitial}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    className="p-1 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold truncate">
                      {settings.storeName || (isBn ? 'আমার দোকান' : 'My Store')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        onOpenSettings();
                      }}
                      className="text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white px-2 py-0.5 rounded-lg border border-white/20 shrink-0 cursor-pointer transition-colors"
                    >
                      {!settings.storeName || !settings.storeAddress
                        ? isBn
                          ? '+ নাম ও ঠিকানা যুক্ত করুন'
                          : '+ Add Name & Address'
                        : isBn
                        ? '✎ পরিবর্তন'
                        : '✎ Edit'}
                    </button>
                  </div>
                  {settings.storeAddress && (
                    <p className="text-[11px] text-emerald-100 truncate mt-0.5">
                      📍 {settings.storeAddress}
                    </p>
                  )}
                  {userProfile.email && (
                    <div className="flex items-center justify-between gap-1.5 mt-0.5">
                      <p className="text-xs text-emerald-100 font-mono truncate">
                        {userProfile.email}
                      </p>
                      {onManualSync && (
                        <button
                          type="button"
                          onClick={() => {
                            onManualSync();
                          }}
                          className="text-[10px] font-bold bg-white/20 hover:bg-white/30 text-white px-2 py-0.5 rounded-md border border-white/25 flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                          title={isBn ? 'সব ডিভাইসের সাথে সিঙ্ক করুন' : 'Sync data across all devices'}
                        >
                          <RefreshCw className="w-2.5 h-2.5" />
                          <span>{isBn ? 'সিঙ্ক' : 'Sync'}</span>
                        </button>
                      )}
                    </div>
                  )}
                  {settings.storePhone && (
                    <p className="text-[11px] text-emerald-200 font-mono mt-0.5">
                      📞 {settings.storePhone}
                    </p>
                  )}
                </div>
              </div>

              {/* If Super Admin, show Super Admin panel shortcut */}
              {isSuperAdmin && onOpenSuperAdmin && (
                <div className="p-2 pb-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenSuperAdmin();
                    }}
                    className="w-full text-left p-3 rounded-2xl bg-gradient-to-r from-purple-900 via-indigo-900 to-stone-900 text-white font-bold flex items-center justify-between shadow-md hover:ring-2 hover:ring-amber-400/50 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-400 text-stone-950 flex items-center justify-center font-black shrink-0">
                        <Crown className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black">
                            {isBn ? 'সুপার এডমিন প্যানেল' : 'Super Admin Panel'}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.2 bg-amber-400 text-stone-950 rounded-full font-black uppercase">
                            MASTER
                          </span>
                        </div>
                        <p className="text-[10px] text-purple-200">
                          {isBn ? 'সকল স্টোর নিয়ন্ত্রণ ও ডাটা রিকভারি' : 'Manage Stores & Data Recovery'}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-purple-200 shrink-0" />
                  </button>
                </div>
              )}

              {/* Navigation Items (Google Sheets / Workspace Style) */}
              <div className="p-2 space-y-1">
                {/* 1. Invoices / All Sheets */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('invoices');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between transition-colors cursor-pointer ${
                    activeTab === 'invoices'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Receipt className="w-5 h-5 text-emerald-600" />
                    <span>{isBn ? 'ইনভয়েস খাতা (All Sheets)' : 'Invoices (All Sheets)'}</span>
                  </span>
                  {totalInvoicesCount > 0 && (
                    <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                      {totalInvoicesCount}
                    </span>
                  )}
                </button>

                {/* 2. New Billing */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('billing');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === 'billing'
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <ShoppingBag className="w-5 h-5 text-blue-600" />
                  <span>{isBn ? 'নতুন বিলিং (New POS)' : 'New Billing / POS'}</span>
                </button>

                {/* 2B. Product Stock Manager */}
                {onOpenProductStock && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenProductStock();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Package className="w-5 h-5 text-blue-600" />
                      <span>{isBn ? 'প্রোডাক্ট স্টক যোগ (Product Stock)' : 'Product Stock'}</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                      {totalProductsCount}
                    </span>
                  </button>
                )}

                {/* 2C. Stock Valuation Report */}
                {onOpenStockReport && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenStockReport();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-indigo-800 bg-indigo-50/70 hover:bg-indigo-100/80 transition-colors cursor-pointer border border-indigo-200/70"
                  >
                    <span className="flex items-center gap-3">
                      <BarChart3 className="w-5 h-5 text-indigo-600" />
                      <span>{isBn ? 'স্টক ভ্যালু রিপোর্ট (Stock Report)' : 'Stock Value Report'}</span>
                    </span>
                    <span className="text-[10px] font-mono font-black bg-indigo-600 text-white px-2 py-0.5 rounded-full">
                      {(settings.hideCurrencySymbol || settings.currencySymbol === '₹' || !settings.currencySymbol ? 'Rs ' : `${settings.currencySymbol} `) +
                        Math.round(totalStockSaleValue).toLocaleString('en-IN')}
                    </span>
                  </button>
                )}

                {/* 2D. Monthly Business Report */}
                {onOpenMonthlyReport && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenMonthlyReport();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-teal-800 bg-teal-50/70 hover:bg-teal-100/80 transition-colors cursor-pointer border border-teal-200/70"
                  >
                    <span className="flex items-center gap-3">
                      <Calendar className="w-5 h-5 text-teal-600" />
                      <span>{isBn ? 'মাসিক রিপোর্ট (Monthly Report)' : 'Monthly Report'}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-teal-600" />
                  </button>
                )}

                {/* 2E. Mall Operations: Shift Register, Return/Exchange, Loyalty CRM */}
                {onOpenShiftRegister && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenShiftRegister();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <LockOpen className="w-5 h-5 text-emerald-600" />
                      <span>{isBn ? 'ক্যাশ ড্রয়ার ও শিফট (Z-Report)' : 'Shift Drawer & Z-Report'}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-stone-400" />
                  </button>
                )}

                {onOpenReturnExchange && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenReturnExchange();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <ArrowLeftRight className="w-5 h-5 text-rose-600" />
                      <span>{isBn ? 'রিটার্ন ও সাইজ এক্সচেঞ্জ' : 'Return & Exchange'}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-stone-400" />
                  </button>
                )}

                {onOpenLoyaltyDirectory && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenLoyaltyDirectory();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Award className="w-5 h-5 text-indigo-600" />
                      <span>{isBn ? 'কাস্টমার লয়্যালটি মেম্বারস' : 'Loyalty CRM Directory'}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-stone-400" />
                  </button>
                )}

                {/* 3. Customer Dues */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('due');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === 'due'
                      ? 'bg-amber-50 text-amber-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Users className="w-5 h-5 text-amber-600" />
                  <span>{isBn ? 'বাকি খাতা (Customer Dues)' : 'Customer Dues'}</span>
                </button>

                {/* 4. Cashbook */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('cashbook');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === 'cashbook'
                      ? 'bg-purple-50 text-purple-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <BookOpen className="w-5 h-5 text-purple-600" />
                  <span>{isBn ? 'ডেবুক (Cashbook)' : 'Daily Cashbook'}</span>
                </button>

                {/* 5. Purchases */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('purchases');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === 'purchases'
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Truck className="w-5 h-5 text-teal-600" />
                  <span>{isBn ? 'মাল কেনাকাটা (Purchases)' : 'Purchase Trips'}</span>
                </button>

                {/* 6. Barcode & Price Tags */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('barcode');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === 'barcode'
                      ? 'bg-indigo-50 text-indigo-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Barcode className="w-5 h-5 text-indigo-600" />
                  <span>{isBn ? 'বারকোড ও প্রাইস ট্যাগ (4Barcode)' : 'Barcode & Price Tags'}</span>
                </button>

                {/* 7. Staff Management & Attendance */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('staff');
                    setIsDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                    activeTab === 'staff'
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <UserCheck className="w-5 h-5 text-blue-600" />
                  <span>{isBn ? 'স্টাফ ম্যানেজমেন্ট ও বায়োমেট্রিক হাজিরা' : 'Staff Management & Attendance'}</span>
                </button>

                {/* 8. Recycle Bin (রিসাইকেল বিন) */}
                {onOpenRecycleBin && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenRecycleBin();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between text-rose-700 bg-rose-50/50 hover:bg-rose-100/70 border border-rose-200/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Trash2 className="w-5 h-5 text-rose-600 stroke-[2.2]" />
                      <span>{isBn ? 'রিসাইকেল বিন (Recycle Bin)' : 'Recycle Bin'}</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-rose-600 text-white px-2 py-0.5 rounded-full shadow-2xs">
                      {recycleBinCount > 0 ? recycleBinCount : 'Bin'}
                    </span>
                  </button>
                )}

                <div className="h-px bg-stone-200 my-2" />

                {/* Quick Calculator */}
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenCalculator();
                  }}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Calculator className="w-4 h-4 text-blue-600" />
                    <span>{isBn ? 'ক্যালকুলেটর (পাইকারি ও খুচরা)' : 'Calculator'}</span>
                  </span>
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                    {isBn ? 'খুলুন' : 'Open'}
                  </span>
                </button>

                {/* Printer Connect & Test */}
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      if (bluetoothStatus.connected) {
                        onTestPrint();
                      } else {
                        onConnectBluetooth();
                      }
                    }}
                    className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Bluetooth className="w-4 h-4 text-emerald-600" />
                      <span>{isBn ? 'থার্মাল প্রিন্টার' : 'Thermal Printer'}</span>
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        bluetoothStatus.connected
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {bluetoothStatus.connected ? 'Online' : 'Connect'}
                    </span>
                  </button>
                  {onOpenBluetoothHelp && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        onOpenBluetoothHelp();
                      }}
                      className="w-full text-left px-3.5 py-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1.5 pl-10 cursor-pointer"
                    >
                      <HelpCircle className="w-3 h-3 text-blue-600" />
                      <span>{isBn ? 'ব্লুটুথ নট সাপোর্ট সমাধান?' : 'Bluetooth fix guide?'}</span>
                    </button>
                  )}
                </div>

                {/* 3-Way Language Selector */}
                <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80">
                  <div className="flex items-center justify-between mb-2">
                    <span className="flex items-center gap-2 text-xs font-bold text-stone-700">
                      <Globe className="w-4 h-4 text-indigo-600" />
                      <span>{t('ভাষা নির্বাচন (Language)', 'Select Language', 'भाषा चुनें (Language)')}</span>
                    </span>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                      {language === 'bn' ? 'বাংলা' : language === 'hi' ? 'हिन्दी' : 'English'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-stone-200/70 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectLanguage) onSelectLanguage('bn');
                        else onToggleLanguage();
                        setIsDrawerOpen(false);
                      }}
                      className={`py-1.5 rounded-lg transition-all text-center cursor-pointer ${
                        language === 'bn'
                          ? 'bg-white text-blue-700 shadow-2xs font-black'
                          : 'text-stone-600 hover:text-stone-950'
                      }`}
                    >
                      বাংলা
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectLanguage) onSelectLanguage('en');
                        else onToggleLanguage();
                        setIsDrawerOpen(false);
                      }}
                      className={`py-1.5 rounded-lg transition-all text-center cursor-pointer ${
                        language === 'en'
                          ? 'bg-white text-blue-700 shadow-2xs font-black'
                          : 'text-stone-600 hover:text-stone-950'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectLanguage) onSelectLanguage('hi');
                        else onToggleLanguage();
                        setIsDrawerOpen(false);
                      }}
                      className={`py-1.5 rounded-lg transition-all text-center cursor-pointer ${
                        language === 'hi'
                          ? 'bg-white text-blue-700 shadow-2xs font-black'
                          : 'text-stone-600 hover:text-stone-950'
                      }`}
                    >
                      हिन्दी
                    </button>
                  </div>
                </div>

                {/* Low-Data & Offline Engine */}
                {onOpenDataSaver && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenDataSaver();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
                      <span>{t('লো-ডাটা ও অফলাইন ইঞ্জিন', 'Low-Data & Offline Engine', 'लो-डाटा व ऑफलाइन इंजन')}</span>
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full">
                      {networkStatus?.effectiveType ? networkStatus.effectiveType.toUpperCase() : '2G/3G'}
                    </span>
                  </button>
                )}

                {/* Tablet Mode Setting */}
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    setIsTabletModalOpen(true);
                  }}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Tablet className="w-4 h-4 text-indigo-600" />
                    <span>{isBn ? '১০" ট্যাবলেট ও বড় স্ক্রিন মোড' : '10" Tablet & Large Screen'}</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200">
                    {tabletInfo.isTabletActive ? (isBn ? 'চালু' : 'Active') : (isBn ? 'অটো' : 'Auto')}
                  </span>
                </button>

                {/* App Settings */}
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <SettingsIcon className="w-4 h-4 text-stone-600" />
                  <span>{isBn ? 'দোকান সেটিংস (Settings)' : 'Store Settings'}</span>
                </button>

                {/* Lock App */}
                {userProfile.isLoggedIn && onLockApp && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onLockApp();
                    }}
                    className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Lock className="w-4 h-4 text-amber-700" />
                      <span>{isBn ? 'অ্যাপ লক করুন (PIN Lock)' : 'Lock App (PIN)'}</span>
                    </span>
                    <span className="text-[10px] font-mono bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-bold">
                      ●●●●
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Drawer Bottom Info */}
            <div className="p-3 bg-stone-50 border-t border-stone-200 text-center text-xs text-stone-500 flex items-center justify-center gap-1.5 flex-wrap">
              <span className="font-medium">{isBn ? 'থার্মাল পিওএস ও বিলিং সিস্টেম' : 'Thermal POS & Billing System'}</span>
              <span className="font-extrabold text-stone-800 bg-white px-2 py-0.5 rounded-lg border border-stone-300 shadow-2xs font-mono">
                v2.0 Pro
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tablet Mode Configuration Modal */}
      <TabletModeSwitcherModal
        isOpen={isTabletModalOpen}
        onClose={() => setIsTabletModalOpen(false)}
        settings={settings}
        onUpdateSettings={(updated) => {
          if (onUpdateSettings) {
            onUpdateSettings(updated);
          } else {
            storageService.saveSettings(updated);
          }
        }}
        language={language}
      />
    </>
  );
};
