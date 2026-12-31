import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  BillItem,
  BillInvoice,
  CashEntry,
  CustomerDue,
  DueType,
  ThermalPrinterSettings,
  BluetoothDeviceInfo,
  CashEntryType,
  ActiveTab,
  PaperWidth,
  UserProfile,
  Language,
  PurchaseTrip,
  PurchaseExpenseItem,
  PurchaseNoteItem,
  ProductStockItem,
  ShiftRegisterSession,
} from './types';
import { storageService, AccountVaultData } from './services/storageService';
import { thermalPrinterService } from './services/thermalPrinterService';
import { otpService } from './services/otpService';
import { Header, SortOption } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { BillingTab } from './components/BillingTab';
import { InvoicesTab } from './components/InvoicesTab';
import { CashbookTab } from './components/CashbookTab';
import { CustomerDueTab } from './components/CustomerDueTab';
import { PurchaseTripTab } from './components/PurchaseTripTab';
import { BarcodeTagStudioTab } from './components/BarcodeTagStudioTab';
import { StaffManagementTab } from './components/StaffManagementTab';
import { ProductStockModal } from './components/ProductStockModal';
import { StockReportModal } from './components/StockReportModal';
import { MonthlyReportModal } from './components/MonthlyReportModal';
import { ShiftRegisterModal } from './components/ShiftRegisterModal';
import { ReturnExchangeModal } from './components/ReturnExchangeModal';
import { LoyaltyDirectoryModal } from './components/LoyaltyDirectoryModal';
import { PrintReceiptModal } from './components/PrintReceiptModal';
import { EditInvoiceModal } from './components/EditInvoiceModal';
import { SettingsModal } from './components/SettingsModal';
import { LoginModal } from './components/LoginModal';
import { AppLockScreen } from './components/AppLockScreen';
import { OnboardingModal } from './components/OnboardingModal';
import { ResetPasswordModal } from './components/ResetPasswordModal';
import { CalculatorModal } from './components/CalculatorModal';
import { DataSaverModal } from './components/DataSaverModal';
import { BluetoothHelpModal } from './components/BluetoothHelpModal';
import { ExitConfirmModal } from './components/ExitConfirmModal';
import { BackExitPill } from './components/BackExitPill';
import { SuperAdminModal } from './components/SuperAdminModal';
import { RecycleBinModal } from './components/RecycleBinModal';
import { PurchaseBillUploadModal } from './components/PurchaseBillUploadModal';
import { RemoteScannerModal } from './components/RemoteScannerModal';
import { WhatsAppQrShareModal } from './components/WhatsAppQrShareModal';
import {
  getOrCreateTabletRoomCode,
  normalizeScannerRoomCode,
} from './services/remoteScannerService';
import { useNetworkStatus } from './utils/useNetworkStatus';
import { backHandler, useBackHandler } from './utils/backHandler';
import { applyScreenOrientation } from './utils/orientationHelper';
import { firebaseService } from './services/firebaseService';
import { ShieldAlert, ShieldCheck, Lock } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('billing');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('date-desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [bills, setBills] = useState<BillInvoice[]>([]);
  const [billItems, setBillItems] = useState<BillItem[]>(() => {
    try {
      const savedDraft = localStorage.getItem('simple_pos_billing_cart_draft_v1');
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (Array.isArray(parsed?.billItems)) {
          return parsed.billItems;
        }
      }
    } catch {
      // ignore parse errors
    }
    return [];
  });
  const [cashEntries, setCashEntries] = useState<CashEntry[]>([]);
  const [customerDues, setCustomerDues] = useState<CustomerDue[]>([]);
  const [settings, setSettings] = useState<ThermalPrinterSettings>(storageService.getSettings());
  const [userProfile, setUserProfile] = useState<UserProfile>(storageService.getUserProfile());
  const [language, setLanguage] = useState<Language>(storageService.getLanguage());
  const [purchaseTrips, setPurchaseTrips] = useState<PurchaseTrip[]>([]);
  const [purchaseNotes, setPurchaseNotes] = useState<PurchaseNoteItem[]>(() =>
    storageService.getPurchaseNotes()
  );
  const [products, setProducts] = useState<ProductStockItem[]>(() => storageService.getProducts());
  const totalStockSaleValue = useMemo(
    () =>
      products.reduce(
        (sum, p) => sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.price) || 0),
        0
      ),
    [products]
  );
  const [barcodeTargetProduct, setBarcodeTargetProduct] = useState<ProductStockItem | null>(null);
  const [isProductStockOpen, setIsProductStockOpen] = useState(false);
  const [editingStockProduct, setEditingStockProduct] = useState<ProductStockItem | null>(null);
  const [isStockReportOpen, setIsStockReportOpen] = useState(false);
  const [isMonthlyReportOpen, setIsMonthlyReportOpen] = useState(false);
  const [monthlyReportInitialMonth, setMonthlyReportInitialMonth] = useState<string | undefined>(undefined);
  const [isShiftRegisterOpen, setIsShiftRegisterOpen] = useState(false);
  const [isReturnExchangeOpen, setIsReturnExchangeOpen] = useState(false);
  const [returnTargetBillId, setReturnTargetBillId] = useState<string | undefined>(undefined);
  const [isLoyaltyDirectoryOpen, setIsLoyaltyDirectoryOpen] = useState(false);
  const [activeShiftSession, setActiveShiftSession] = useState<ShiftRegisterSession | null>(() =>
    storageService.getActiveShift()
  );
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalInitialTab, setLoginModalInitialTab] = useState<'login' | 'staff_login' | 'signup'>('login');
  const [onboardingInitialTab, setOnboardingInitialTab] = useState<'login' | 'staff_login' | 'signup'>('login');
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [resetPasswordMode, setResetPasswordMode] = useState<'request_link' | 'update_password'>('request_link');
  const [resetPasswordEmail, setResetPasswordEmail] = useState('');
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isDataSaverOpen, setIsDataSaverOpen] = useState(false);
  const [isBluetoothHelpOpen, setIsBluetoothHelpOpen] = useState(false);
  const [receiptBill, setReceiptBill] = useState<BillInvoice | null>(null);
  const [receiptInitialTotalOnly, setReceiptInitialTotalOnly] = useState<boolean>(false);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(false);
  const [editingBill, setEditingBill] = useState<BillInvoice | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSuperAdminOpen, setIsSuperAdminOpen] = useState(false);
  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);
  const [isPurchaseBillUploadOpen, setIsPurchaseBillUploadOpen] = useState(false);
  const [deepLinkScanRoom, setDeepLinkScanRoom] = useState<string>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('scanRoom');
      const norm = param ? normalizeScannerRoomCode(param) : '';
      return norm.length >= 4 ? norm : '';
    } catch {
      return '';
    }
  });
  const [isPrintingBill, setIsPrintingBill] = useState(false);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);
  const [isExitPillVisible, setIsExitPillVisible] = useState(false);
  const [viewportDims, setViewportDims] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const [swipeDrag, setSwipeDrag] = useState<{
    offsetX: number;
    targetLabel: string;
    direction: 'next' | 'prev';
    ready: boolean;
  } | null>(null);
  const [tabSlideAnim, setTabSlideAnim] = useState<'left' | 'right' | null>(null);
  const scrollStageRef = useRef<HTMLDivElement | null>(null);
  const invoicesScrollPosRef = useRef<{ windowY: number; stageTop: number }>({
    windowY: 0,
    stageTop: 0,
  });
  const wasInvoiceOverlayOpenRef = useRef(false);
  const isRestoringInvoicesScrollRef = useRef(false);
  const swipeTouchRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startTime: number;
    lockedAxis: 'x' | 'y' | null;
  } | null>(null);

  const networkStatus = useNetworkStatus();
  const [toast, setToast] = useState<{
    id: string;
    message: string;
    type: 'success' | 'info' | 'error';
    bill?: BillInvoice;
  } | null>(null);

  const [bluetoothStatus, setBluetoothStatus] = useState<BluetoothDeviceInfo>({
    connected: false,
  });

  const showToast = (
    message: string,
    type: 'success' | 'info' | 'error' = 'success',
    bill?: BillInvoice
  ) => {
    setToast({ id: 'toast-' + Date.now(), message, type, bill });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  // Merge remote Firestore products & barcodes with local catalog without losing newer local edits or valid prices
  const mergeStoreCatalog = (
    localList: ProductStockItem[],
    remoteList: ProductStockItem[],
    deletedProdIds: Set<string> = storageService.getDeletedProductIds()
  ): ProductStockItem[] => {
    const map = new Map<string, ProductStockItem>();

    const pickBetter = (a: ProductStockItem, b: ProductStockItem): ProductStockItem => {
      const aTime = Number(a.updatedAt || 0);
      const bTime = Number(b.updatedAt || 0);
      const newer = bTime >= aTime ? b : a;
      const older = bTime >= aTime ? a : b;
      return {
        ...older,
        ...newer,
        price: newer.price > 0 ? newer.price : older.price,
        purchasePrice:
          newer.purchasePrice && newer.purchasePrice > 0
            ? newer.purchasePrice
            : older.purchasePrice,
        barcode: (newer.barcode || '').trim() || (older.barcode || '').trim(),
        name: (newer.name || '').trim() || (older.name || '').trim(),
        unit: newer.unit || older.unit || 'Pcs',
      };
    };

    for (const p of localList || []) {
      if (!p || !p.id || p.isDeleted || deletedProdIds.has(p.id)) continue;
      map.set(p.id, p);
    }
    for (const p of remoteList || []) {
      if (!p || !p.id || p.isDeleted || deletedProdIds.has(p.id)) continue;
      const existing = map.get(p.id);
      map.set(p.id, existing ? pickBetter(existing, p) : p);
    }

    // Reconcile missing prices/barcodes from cloud-synced barcodes cache
    const syncedBarcodes = storageService.getSyncedBarcodes();
    const bcByProdId = new Map<string, typeof syncedBarcodes[number]>();
    const bcByCode = new Map<string, typeof syncedBarcodes[number]>();
    for (const bc of syncedBarcodes) {
      if (bc.isDeleted || !bc.barcode) continue;
      if (bc.productId) bcByProdId.set(bc.productId, bc);
      bcByCode.set(bc.barcode.trim().toLowerCase(), bc);
    }

    const reconciled = Array.from(map.values()).map((prod) => {
      const codeKey = (prod.barcode || '').trim().toLowerCase();
      const matchedBc = bcByProdId.get(prod.id) || (codeKey ? bcByCode.get(codeKey) : undefined);
      if (!matchedBc) return prod;
      return {
        ...prod,
        barcode: (prod.barcode || '').trim() || matchedBc.barcode,
        price: prod.price > 0 ? prod.price : Number(matchedBc.price) || 0,
        purchasePrice:
          prod.purchasePrice && prod.purchasePrice > 0
            ? prod.purchasePrice
            : matchedBc.purchasePrice,
      };
    });

    return reconciled.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  };

  // Initial load
  useEffect(() => {
    const prof = storageService.getUserProfile();
    const currentSettings = storageService.getSettings();
    setLanguage(storageService.getLanguage());

    const hasCompletedOnboarding = localStorage.getItem('thermal_pos_onboarding_completed') === 'true';
    const isGuestMode = localStorage.getItem('thermal_pos_guest_mode') === 'true';

    // Load local storage records for immediate responsiveness
    const loadedBills = storageService.getBills();
    setBills(loadedBills);
    setCashEntries(storageService.getCashEntries());
    setCustomerDues(storageService.getCustomerDues());
    setPurchaseTrips(storageService.getPurchaseTrips());
    setPurchaseNotes(storageService.getPurchaseNotes());
    setProducts(storageService.getProducts());
    setSettings(currentSettings);
    setUserProfile(prof);
    if (firebaseService.isConfigured()) {
      firebaseService.initAuthListener();
    }

    // If launched via QR deep link (?scanRoom=XXXXXX), open Mobile Scanner immediately without blocking onboarding
    if (deepLinkScanRoom) {
      setIsOnboardingOpen(false);
    } else if (prof.isLoggedIn || hasCompletedOnboarding || isGuestMode) {
      setIsOnboardingOpen(false);
    } else {
      // Fresh new device/browser -> Prompt onboarding modal with clean empty fields and Skip option
      setIsOnboardingOpen(true);
    }

    // Flush any bills, customer dues, cash entries, or stock saved while mobile data was OFF
    const flushOfflinePendingSync = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const pending = storageService.getOfflinePendingSync();
      const hasPending =
        pending.billIds.length > 0 ||
        pending.dueIds.length > 0 ||
        pending.cashIds.length > 0 ||
        pending.productIds.length > 0 ||
        pending.vaultPending;
      if (!hasPending) return;

      try {
        if (firebaseService.isConfigured()) {
          const authed = await firebaseService.ensureAuthenticated();
          if (authed) {
            const allBills = storageService.getBills();
            for (const bId of pending.billIds) {
              const b = allBills.find((x) => x.id === bId);
              if (!b) {
                storageService.markOfflineItemSynced({ billId: bId });
              } else {
                const ok = await firebaseService.syncInvoice(b).catch(() => false);
                if (ok) storageService.markOfflineItemSynced({ billId: bId });
              }
            }
            const allProds = storageService.getProducts();
            for (const pId of pending.productIds) {
              const p = allProds.find((x) => x.id === pId);
              if (!p) {
                storageService.markOfflineItemSynced({ productId: pId });
              } else {
                const ok = await firebaseService.syncProduct(p).catch(() => false);
                if (ok) storageService.markOfflineItemSynced({ productId: pId });
              }
            }
            const allDues = storageService.getCustomerDues();
            for (const dId of pending.dueIds) {
              const d = allDues.find((x) => x.id === dId);
              if (!d) {
                storageService.markOfflineItemSynced({ dueId: dId });
              } else {
                const ok = await firebaseService.syncCustomerDue(d).catch(() => false);
                if (ok) storageService.markOfflineItemSynced({ dueId: dId });
              }
            }
            const allCash = storageService.getCashEntries();
            for (const cId of pending.cashIds) {
              const c = allCash.find((x) => x.id === cId);
              if (!c) {
                storageService.markOfflineItemSynced({ cashId: cId });
              } else {
                const ok = await firebaseService.syncCashEntry(c).catch(() => false);
                if (ok) storageService.markOfflineItemSynced({ cashId: cId });
              }
            }
          }
        }
        storageService.syncActiveAccountVault();
        storageService.markOfflineItemSynced({ vaultSynced: true });
      } catch {}
    };

    // Non-blocking background sync with Firestore & Server Vault (decoupled from initial UI render)
    const bootTimer = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void flushOfflinePendingSync();

      // 0. Silent 90-day Recycle Bin auto-cleanup (local + Firestore) if enabled
      if (currentSettings.autoDeleteRecycleBin90Days !== false) {
        try {
          const expiredLocal = storageService.purgeExpiredRecycleBinItems(90);
          if (expiredLocal.length > 0 && firebaseService.isConfigured()) {
            firebaseService.permanentlyDeleteSoftDeletedBatch(expiredLocal).catch(() => {});
          }
          if (firebaseService.isConfigured()) {
            const cleanupEmail = prof.email || '';
            firebaseService
              .fetchAllSoftDeletedRecords(cleanupEmail || undefined)
              .then((remoteDeleted) => {
                const cutoffMs = Date.now() - 90 * 24 * 60 * 60 * 1000;
                const expiredRemote = remoteDeleted.filter(
                  (it) => it.deletedAt > 0 && it.deletedAt <= cutoffMs
                );
                if (expiredRemote.length > 0) {
                  firebaseService.permanentlyDeleteSoftDeletedBatch(expiredRemote).catch(() => {});
                }
              })
              .catch(() => {});
          }
        } catch {}
      }

      // 1. Firebase Firestore sync in background (fetching all store/staff bills, products & barcodes)
      if (firebaseService.isConfigured()) {
        const ownerEmail =
          prof.ownerEmail ||
          prof.storeId ||
          prof.shopId ||
          (prof.isLoggedIn ? prof.email : '') ||
          (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
          'uddinfahad89@gmail.com';
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject('timeout'), 5000));
        Promise.race([
          firebaseService.ensureAuthenticated().then(() => firebaseService.restorePOSData(ownerEmail)),
          timeoutPromise
        ]).then((fbRes: any) => {
          if (fbRes && fbRes.success) {
            const deletedBillIds = storageService.getDeletedBillIds();
            const deletedProdIds = storageService.getDeletedProductIds();

            if (Array.isArray(fbRes.barcodes) && fbRes.barcodes.length > 0) {
              const existingBarcodes = storageService.getSyncedBarcodes();
              const bcMap = new Map<string, any>();
              for (const b of existingBarcodes) bcMap.set(b.barcode.trim().toLowerCase(), b);
              for (const b of fbRes.barcodes) {
                if (b && !b.isDeleted && b.barcode) {
                  const key = b.barcode.trim().toLowerCase();
                  const prev = bcMap.get(key);
                  if (!prev || Number(b.price) > 0 || Number(b.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
                    bcMap.set(key, b);
                  }
                }
              }
              storageService.saveSyncedBarcodes(Array.from(bcMap.values()));
            }

            const activeFbBills = (fbRes.bills || []).filter(
              (b: any) => !deletedBillIds.has(b.id) && !b.isDeleted
            );
            const activeFbProducts = (fbRes.products || []).filter(
              (p: any) => !deletedProdIds.has(p.id) && !p.isDeleted
            );

            const localBills = storageService.getBills();
            const localProducts = storageService.getProducts();

            const billMap = new Map<string, BillInvoice>();
            for (const b of activeFbBills) billMap.set(b.id, b);
            for (const b of localBills) {
              if (!deletedBillIds.has(b.id) && !b.isDeleted && !billMap.has(b.id)) {
                billMap.set(b.id, b);
              }
            }
            const combinedBills = Array.from(billMap.values()).sort(
              (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
            );
            setBills(combinedBills);
            storageService.saveBillsFromRemote(combinedBills);

            // Re-upload any local offline bills that are missing on Firestore yet
            const fbIds = new Set(activeFbBills.map((b: any) => b.id));
            for (const localBill of localBills) {
              if (!deletedBillIds.has(localBill.id) && !localBill.isDeleted && !fbIds.has(localBill.id)) {
                firebaseService.syncInvoice(localBill).then((ok) => {
                  if (ok) storageService.markOfflineItemSynced({ billId: localBill.id });
                }).catch(() => {});
              }
            }

            const mergedProds = mergeStoreCatalog(localProducts, activeFbProducts, deletedProdIds);
            setProducts(mergedProds);
            storageService.saveProductsFromRemote(mergedProds);
          }
        }).catch(() => {});

        // Sync Loyalty Customers & Shift Sessions cleanly in background
        firebaseService.fetchLoyaltyCustomers().then((remoteLoyalty) => {
          if (remoteLoyalty && remoteLoyalty.length > 0) {
            const localLoyalty = storageService.getLoyaltyCustomers();
            const map = new Map<string, typeof localLoyalty[number]>();
            for (const c of localLoyalty) map.set(c.id, c);
            for (const c of remoteLoyalty) {
              const prev = map.get(c.id);
              if (!prev || (c.lastVisitAt || 0) >= (prev.lastVisitAt || 0)) {
                map.set(c.id, c);
              }
            }
            storageService.saveLoyaltyCustomers(Array.from(map.values()));
          }
        }).catch(() => {});

        firebaseService.fetchShiftSessions().then((remoteShifts) => {
          if (remoteShifts && remoteShifts.length > 0) {
            const localShifts = storageService.getShiftSessions();
            const map = new Map<string, ShiftRegisterSession>();
            for (const s of localShifts) map.set(s.id, s);
            for (const s of remoteShifts) {
              const prev = map.get(s.id);
              if (!prev || (s.closedAt || s.openedAt) >= (prev.closedAt || prev.openedAt)) {
                map.set(s.id, s);
              }
            }
            const merged = Array.from(map.values()).sort((a, b) => b.openedAt - a.openedAt);
            storageService.saveShiftSessions(merged);
            setActiveShiftSession(storageService.getActiveShift());
          }
        }).catch(() => {});
      }

      // 2. Authoritative sync from server vault in background
      const bootSyncId = prof.isLoggedIn ? (prof.email || prof.phone) : '';
      if (bootSyncId) {
        const norm = storageService.normalizeIdentifier(bootSyncId);
        const controller = new AbortController();
        const fetchTimeout = setTimeout(() => controller.abort(), 2000);
        fetch(`/api/vault/${encodeURIComponent(norm)}`, { signal: controller.signal })
          .then((r) => r.json())
          .then((json) => {
            clearTimeout(fetchTimeout);
            if (json?.success && json.vault) {
              const serverVault = json.vault;
              const sBills = Array.isArray(serverVault.bills) ? serverVault.bills : [];
              const sProds = Array.isArray(serverVault.products) ? serverVault.products : [];
              if (sBills.length > 0 || sProds.length > 0 || serverVault.settings?.storeName) {
                storageService.applyServerVaultSilently(serverVault);
                setBills(storageService.getBills());
                setProducts(storageService.getProducts());
                if (Array.isArray(serverVault.cashEntries)) setCashEntries(storageService.getCashEntries());
                if (Array.isArray(serverVault.customerDues)) setCustomerDues(storageService.getCustomerDues());
                if (Array.isArray(serverVault.purchaseTrips)) setPurchaseTrips(storageService.getPurchaseTrips());
                if (serverVault.settings) setSettings(storageService.getSettings());
                storageService.setLocalLastActive(Number(serverVault.lastActive) || Date.now());
              }
            }
          })
          .catch(() => {});
      }
    }, 400);

    // Multi-device live check: Firestore uses real-time onSnapshot streams (0 polling reads);
    // interval only checks lightweight server vault version to save Firestore daily read quota
    const syncLiveVault = async (includeFirestoreFetch: boolean = false) => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const currentProf = storageService.getUserProfile();
      const ownerEmail =
        currentProf.ownerEmail ||
        currentProf.storeId ||
        currentProf.shopId ||
        (currentProf.isLoggedIn ? currentProf.email : '') ||
        (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
        'uddinfahad89@gmail.com';

      if (includeFirestoreFetch && firebaseService.isConfigured()) {
        firebaseService.fetchInvoices(ownerEmail).then((fbBills) => {
          if (fbBills && fbBills.length > 0) {
            setBills((prev) => {
              const deletedIds = storageService.getDeletedBillIds();
              const cleanRemote = fbBills.filter((b) => !deletedIds.has(b.id) && !b.isDeleted);
              const map = new Map<string, BillInvoice>();
              for (const b of cleanRemote) map.set(b.id, b);
              for (const b of prev) {
                if (!deletedIds.has(b.id) && !b.isDeleted && !map.has(b.id)) {
                  map.set(b.id, b);
                }
              }
              for (const b of storageService.getBills()) {
                if (!deletedIds.has(b.id) && !b.isDeleted && !map.has(b.id)) {
                  map.set(b.id, b);
                }
              }
              const merged = Array.from(map.values()).sort(
                (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
              );
              storageService.saveBillsFromRemote(merged);
              return merged;
            });
          }
        }).catch(() => {});

        Promise.all([
          firebaseService.fetchProducts(ownerEmail),
          firebaseService.fetchBarcodes(ownerEmail),
        ]).then(([fbProds, fbBarcodes]) => {
          if (fbBarcodes && fbBarcodes.length > 0) {
            const existingBc = storageService.getSyncedBarcodes();
            const bcMap = new Map<string, any>();
            for (const b of existingBc) bcMap.set(b.barcode.trim().toLowerCase(), b);
            for (const b of fbBarcodes) {
              if (b && !b.isDeleted && b.barcode) {
                const key = b.barcode.trim().toLowerCase();
                const prev = bcMap.get(key);
                if (!prev || Number(b.price) > 0 || Number(b.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
                  bcMap.set(key, b);
                }
              }
            }
            storageService.saveSyncedBarcodes(Array.from(bcMap.values()));
          }
          if ((fbProds && fbProds.length > 0) || (fbBarcodes && fbBarcodes.length > 0)) {
            const deletedProdIds = storageService.getDeletedProductIds();
            setProducts((prev) => {
              const merged = mergeStoreCatalog(prev, fbProds || [], deletedProdIds);
              storageService.saveProductsFromRemote(merged);
              return merged;
            });
          }
        }).catch(() => {});

        firebaseService.fetchCustomerDues(ownerEmail).then((fbDues) => {
          if (fbDues && fbDues.length > 0) {
            setCustomerDues((prev) => {
              const map = new Map<string, CustomerDue>();
              for (const d of prev) map.set(d.id, d);
              for (const d of fbDues) {
                const existing = map.get(d.id);
                if (!existing || (d.lastUpdated || 0) >= (existing.lastUpdated || 0)) {
                  map.set(d.id, d);
                }
              }
              const merged = Array.from(map.values()).sort((a, b) => (b.lastUpdated || 0) - (a.lastUpdated || 0));
              storageService.saveCustomerDuesFromRemote(merged);
              return merged;
            });
          }
        }).catch(() => {});

        firebaseService.fetchCashEntries(ownerEmail).then((fbCash) => {
          if (fbCash && fbCash.length > 0) {
            setCashEntries((prev) => {
              const map = new Map<string, CashEntry>();
              for (const c of prev) map.set(c.id, c);
              for (const c of fbCash) {
                map.set(c.id, c);
              }
              const merged = Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
              storageService.saveCashEntriesFromRemote(merged);
              return merged;
            });
          }
        }).catch(() => {});
      }

      if (!currentProf.isLoggedIn) return;
      const syncId = currentProf.email || currentProf.phone;
      if (!syncId) return;

      try {
        const norm = storageService.normalizeIdentifier(syncId);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`/api/vault/${encodeURIComponent(norm)}`, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.vault) {
            const serverVault = json.vault;
            const currentBills = storageService.getBills();

            const serverBills = Array.isArray(serverVault.bills) ? serverVault.bills : [];

            const localActive = storageService.getLocalLastActive();
            const serverActive = Number(serverVault.lastActive) || 0;
            const billsDiffer =
              serverBills.length !== currentBills.length ||
              (serverBills.length > 0 &&
                currentBills.length > 0 &&
                serverBills[0].id !== currentBills[0].id);

            if (serverActive > localActive || billsDiffer) {
              storageService.applyServerVaultSilently(serverVault);
              setBills(storageService.getBills());
              setProducts(storageService.getProducts());
              setCashEntries(storageService.getCashEntries());
              setCustomerDues(storageService.getCustomerDues());
              setPurchaseTrips(storageService.getPurchaseTrips());
              setPurchaseNotes(storageService.getPurchaseNotes());
              if (serverVault.settings) setSettings(serverVault.settings);
              storageService.setLocalLastActive(serverActive);
            }
          }
        }
      } catch {}
    };

    const onFocusSync = () => {
      void flushOfflinePendingSync().then(() => syncLiveVault(false));
    };
    const onOnlineReconnect = () => {
      void flushOfflinePendingSync().then(() => syncLiveVault(true));
    };
    window.addEventListener('focus', onFocusSync);
    window.addEventListener('online', onOnlineReconnect);
    document.addEventListener('visibilitychange', onFocusSync);
    const liveSyncInterval = setInterval(() => syncLiveVault(false), 20000);

    thermalPrinterService.setStatusListener((status) => {
      setBluetoothStatus(status);
    });

    // Auto-reconnect to saved printer in background on initial boot
    const saved = storageService.getSavedPrinter();
    if (saved) {
      thermalPrinterService.autoReconnect().catch((err) => {
        console.log('Background auto-reconnect notice:', err);
      });
    }

    // Check if user arrived via Supabase Password Reset Email Link
    const checkPasswordResetLink = () => {
      try {
        const hash = window.location.hash || '';
        const search = window.location.search || '';
        const pathname = window.location.pathname || '';

        const hasRecoveryHash = hash.includes('type=recovery') || hash.includes('access_token=');
        const hasRecoveryQuery = search.includes('type=recovery');
        const isResetUrl = pathname.includes('reset-password');

        if (hasRecoveryHash || hasRecoveryQuery || isResetUrl) {
          setIsResetPasswordOpen(true);
          setResetPasswordMode('update_password');
          setIsLoginModalOpen(false);
          setIsOnboardingOpen(false);
        }
      } catch (err) {
        console.warn('Reset URL check error:', err);
      }
    };
    checkPasswordResetLink();

    // Check if user or staff opened the direct staff login link (?login=staff or ?tab=staff_login)
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const loginParam = searchParams.get('login') || searchParams.get('tab') || searchParams.get('role');
      if (loginParam === 'staff' || loginParam === 'staff_login') {
        setLoginModalInitialTab('staff_login');
        setOnboardingInitialTab('staff_login');
        if (!prof.isLoggedIn) {
          setIsLoginModalOpen(true);
        }
      }
    } catch {}

    // Initialize native Android & browser back button handler
    backHandler.init();

    return () => {
      clearTimeout(bootTimer);
      clearInterval(liveSyncInterval);
      window.removeEventListener('focus', onFocusSync);
      window.removeEventListener('online', onOnlineReconnect);
      document.removeEventListener('visibilitychange', onFocusSync);
    };
  }, []);

  // Real-time Firestore Live Subscriptions (Invoices + Products + Barcodes) anchored to active store owner
  // Automatically re-subscribes whenever Owner or any linked Staff logs in/switches accounts
  const activeStoreOwnerKey = (
    userProfile.ownerEmail ||
    userProfile.storeId ||
    userProfile.shopId ||
    (userProfile.isLoggedIn ? userProfile.email : '') ||
    (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
    'uddinfahad89@gmail.com'
  )
    .trim()
    .toLowerCase();

  useEffect(() => {
    if (!firebaseService.isConfigured()) return;

    let cancelled = false;
    let unsubInvoices = () => {};
    let unsubProducts = () => {};
    let unsubBarcodes = () => {};
    let unsubCustomerDues = () => {};
    let unsubCashEntries = () => {};
    let unsubPurchaseTrips = () => {};
    let unsubPurchaseNotes = () => {};

    const attachLiveListeners = () => {
      if (cancelled) return;
      // Warm linked staff email list so snapshot filters recognize docs created by any linked staff email
      void firebaseService.getStoreLinkedStaffEmails(activeStoreOwnerKey);

      unsubInvoices = firebaseService.subscribeInvoices(
        activeStoreOwnerKey,
        (remoteBills, remoteDeletedIds) => {
          if (cancelled) return;
          if (Array.isArray(remoteDeletedIds) && remoteDeletedIds.length > 0) {
            for (const delId of remoteDeletedIds) {
              storageService.markBillAsDeleted(delId);
            }
          }
          const deletedIds = storageService.getDeletedBillIds();
          setBills((prevBills) => {
            const cleanRemote = (remoteBills || []).filter(
              (b) => !deletedIds.has(b.id) && !b.isDeleted
            );
            const map = new Map<string, BillInvoice>();
            for (const b of cleanRemote) map.set(b.id, b);
            for (const b of prevBills) {
              if (!deletedIds.has(b.id) && !b.isDeleted && !map.has(b.id)) {
                map.set(b.id, b);
              }
            }
            // Always preserve locally stored unsynced/offline bills even if prevBills was stale
            for (const b of storageService.getBills()) {
              if (!deletedIds.has(b.id) && !b.isDeleted && !map.has(b.id)) {
                map.set(b.id, b);
              }
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
            );
            storageService.saveBillsFromRemote(merged);
            return merged;
          });
        }
      );

      unsubProducts = firebaseService.subscribeProducts(
        activeStoreOwnerKey,
        (remoteProducts, remoteDeletedIds) => {
          if (cancelled) return;
          if (Array.isArray(remoteDeletedIds) && remoteDeletedIds.length > 0) {
            for (const delId of remoteDeletedIds) {
              storageService.markProductAsDeleted(delId);
            }
          }
          const deletedProdIds = storageService.getDeletedProductIds();
          setProducts((prevProds) => {
            const merged = mergeStoreCatalog(prevProds, remoteProducts || [], deletedProdIds);
            storageService.saveProductsFromRemote(merged);
            return merged;
          });
        }
      );

      unsubBarcodes = firebaseService.subscribeBarcodes(
        activeStoreOwnerKey,
        (remoteBarcodes) => {
          if (cancelled || !remoteBarcodes) return;
          const existingBc = storageService.getSyncedBarcodes();
          const bcMap = new Map<string, any>();
          for (const b of existingBc) {
            if (b && !b.isDeleted && b.barcode) {
              bcMap.set(b.barcode.trim().toLowerCase(), b);
            }
          }
          for (const b of remoteBarcodes) {
            if (b && !b.isDeleted && b.barcode) {
              const key = b.barcode.trim().toLowerCase();
              const prev = bcMap.get(key);
              const prevUpdated = Number(prev?.updatedAt || 0);
              const nextUpdated = Number(b.updatedAt || 0);
              const prevPrice = Number(prev?.price || 0);
              const nextPrice = Number(b.price || 0);
              if (
                !prev ||
                (nextUpdated >= prevUpdated && (nextPrice > 0 || prevPrice <= 0)) ||
                (prevPrice <= 0 && nextPrice > 0)
              ) {
                bcMap.set(key, b);
              }
            }
          }
          storageService.saveSyncedBarcodes(Array.from(bcMap.values()));

          setProducts((prevProds) => {
            const merged = mergeStoreCatalog(prevProds, []);
            storageService.saveProductsFromRemote(merged);
            return merged;
          });
        }
      );

      unsubCustomerDues = firebaseService.subscribeCustomerDues(
        activeStoreOwnerKey,
        (remoteDues, remoteDeletedIds) => {
          if (cancelled) return;
          const deletedSet = new Set(remoteDeletedIds || []);
          setCustomerDues((prevDues) => {
            const map = new Map<string, CustomerDue>();
            for (const d of prevDues) {
              if (!deletedSet.has(d.id)) map.set(d.id, d);
            }
            for (const d of remoteDues || []) {
              const existing = map.get(d.id);
              if (!existing || (d.lastUpdated || 0) >= (existing.lastUpdated || 0)) {
                map.set(d.id, d);
              }
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.lastUpdated || 0) - (a.lastUpdated || 0)
            );
            storageService.saveCustomerDuesFromRemote(merged);
            return merged;
          });
        }
      );

      unsubCashEntries = firebaseService.subscribeCashEntries(
        activeStoreOwnerKey,
        (remoteCash, remoteDeletedIds) => {
          if (cancelled) return;
          const deletedSet = new Set(remoteDeletedIds || []);
          setCashEntries((prevCash) => {
            const map = new Map<string, CashEntry>();
            for (const c of prevCash) {
              if (!deletedSet.has(c.id)) map.set(c.id, c);
            }
            for (const c of remoteCash || []) {
              map.set(c.id, c);
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
            );
            storageService.saveCashEntriesFromRemote(merged);
            return merged;
          });
        }
      );

      unsubPurchaseTrips = firebaseService.subscribePurchaseTrips(
        activeStoreOwnerKey,
        (remoteTrips, remoteDeletedIds) => {
          if (cancelled) return;
          const deletedSet = new Set(remoteDeletedIds || []);
          setPurchaseTrips((prevTrips) => {
            const map = new Map<string, PurchaseTrip>();
            for (const t of prevTrips) {
              if (!deletedSet.has(t.id)) map.set(t.id, t);
            }
            for (const t of remoteTrips || []) {
              map.set(t.id, t);
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
            );
            storageService.savePurchaseTripsFromRemote(merged);
            return merged;
          });
        }
      );

      unsubPurchaseNotes = firebaseService.subscribePurchaseNotes(
        activeStoreOwnerKey,
        (remoteNotes, remoteDeletedIds) => {
          if (cancelled) return;
          const deletedSet = new Set(remoteDeletedIds || []);
          setPurchaseNotes((prevNotes) => {
            const map = new Map<string, PurchaseNoteItem>();
            for (const n of prevNotes) {
              if (!deletedSet.has(n.id)) map.set(n.id, n);
            }
            for (const n of remoteNotes || []) {
              map.set(n.id, n);
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
            );
            storageService.savePurchaseNotesFromRemote(merged);
            return merged;
          });
        }
      );
    };

    // Ensure Firebase Auth session is active before attaching live listeners, with fast fallback
    firebaseService.ensureAuthenticated().finally(() => {
      attachLiveListeners();
    });

    return () => {
      cancelled = true;
      unsubInvoices();
      unsubProducts();
      unsubBarcodes();
      unsubCustomerDues();
      unsubCashEntries();
      unsubPurchaseTrips();
      unsubPurchaseNotes();
    };
  }, [userProfile.isLoggedIn, userProfile.email, activeStoreOwnerKey]);

  // Priority 60: If exit confirmation dialog is open, pressing Back again immediately exits
  useBackHandler(
    'appExitConfirm',
    isExitConfirmOpen,
    () => {
      backHandler.forceExit();
      return true;
    },
    60
  );

  // Priority 50: App-level overlays & modals
  useBackHandler('appEditingBill', Boolean(editingBill), () => {
    setEditingBill(null);
    return true;
  }, 50);

  useBackHandler('appReceiptBill', Boolean(receiptBill), () => {
    setReceiptBill(null);
    return true;
  }, 50);

  useBackHandler('appSettings', isSettingsOpen, () => {
    setIsSettingsOpen(false);
    return true;
  }, 50);

  useBackHandler('appCalculator', isCalculatorOpen, () => {
    setIsCalculatorOpen(false);
    return true;
  }, 50);

  useBackHandler('appDataSaver', isDataSaverOpen, () => {
    setIsDataSaverOpen(false);
    return true;
  }, 50);

  useBackHandler('appBluetoothHelp', isBluetoothHelpOpen, () => {
    setIsBluetoothHelpOpen(false);
    return true;
  }, 50);

  useBackHandler('appLogin', isLoginModalOpen, () => {
    setIsLoginModalOpen(false);
    return true;
  }, 50);

  useBackHandler('appResetPassword', isResetPasswordOpen, () => {
    setIsResetPasswordOpen(false);
    return true;
  }, 50);

  useBackHandler('appOnboarding', isOnboardingOpen, () => {
    setIsOnboardingOpen(false);
    return true;
  }, 50);

  useBackHandler('appRecycleBin', isRecycleBinOpen, () => {
    setIsRecycleBinOpen(false);
    return true;
  }, 50);

  // Priority 10: Root screen Khatabook-style Back Exit handling (active on ANY main tab when no modal is open)
  useBackHandler(
    'appRootBackExit',
    !isExitConfirmOpen,
    () => {
      if (isExitPillVisible) {
        // User pressed Back AGAIN within 3.5 seconds while pill is visible!
        // Hide the pill and open the confirmation dialog ("একবার জিজ্ঞাসা করে নে")
        setIsExitPillVisible(false);
        setIsExitConfirmOpen(true);
      } else {
        // First Back press: show Khatabook-style floating pill prompt!
        setIsExitPillVisible(true);
        try {
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(40);
          }
        } catch {}
      }
      return true;
    },
    10
  );

  const handleSaveOnboarding = async (data: {
    storeName: string;
    storePhone?: string;
    storeAddress?: string;
    ownerEmail: string;
    ownerName?: string;
    password: string;
  }) => {
    const cleanEmail = data.ownerEmail.trim().toLowerCase();
    const cleanPass = data.password.trim();
    const cleanStore = data.storeName.trim() || 'My Store';
    const cleanName = data.ownerName?.trim() || cleanEmail.split('@')[0] || 'Store Owner';

    // Prevent duplicate signup with same email
    const alreadyRegistered = await storageService.isEmailRegistered(cleanEmail);
    if (alreadyRegistered) {
      showToast(
        language === 'bn'
          ? 'এই ইমেল দিয়ে ইতোমধ্যে অ্যাকাউন্ট তৈরি করা আছে! দয়া করে লগইন করুন।'
          : 'An account already exists with this email! Please log in.',
        'error'
      );
      setIsOnboardingOpen(true);
      return;
    }

    const updated: ThermalPrinterSettings = {
      ...settings,
      storeName: cleanStore,
      storePhone: data.storePhone || settings.storePhone || '',
      storeAddress: data.storeAddress || settings.storeAddress || '',
    };
    storageService.saveSettings(updated);
    setSettings(updated);

    if (cleanEmail) {
      const loggedIn = storageService.loginUser(
        cleanEmail,
        cleanName,
        '1234',
        'Owner',
        data.storePhone || '',
        'email_password',
        true,
        cleanPass
      );
      setUserProfile(loggedIn);

      // Create new clean isolated vault and await server sync
      const freshVault: AccountVaultData = {
        identifier: cleanEmail,
        email: cleanEmail,
        phone: data.storePhone || '',
        name: cleanName,
        role: 'Owner',
        pin: '1234',
        password: cleanPass,
        isAppLockEnabled: false,
        settings: updated,
        bills: [],
        cashEntries: [],
        customerDues: [],
        purchaseTrips: [],
        products: storageService.getProducts(),
        lastActive: Date.now(),
      };
      await storageService.saveToAccountVaultAsync(freshVault);

      setBills([]);
      setCashEntries([]);
      setCustomerDues([]);
      setPurchaseTrips([]);

      // Strictly sync profile to Firebase Firestore
      const userIdent = loggedIn.email || loggedIn.phone || loggedIn.shopId || 'owner';
      firebaseService.syncProfile(
        updated,
        userIdent,
        loggedIn.shopId || userIdent,
        loggedIn.phone,
        loggedIn.email
      ).catch((e) => console.warn('Firebase onboarding profile sync notice:', e));
    } else {
      setBills([]);
      setCashEntries([]);
      setCustomerDues([]);
      setPurchaseTrips([]);
    }

    localStorage.setItem('thermal_pos_onboarding_completed', 'true');
    setIsOnboardingOpen(false);
    showToast(
      language === 'bn'
        ? `দোকান ও অ্যাকাউন্ট সেটআপ সম্পন্ন: ${cleanStore}`
        : `Shop & account setup completed: ${cleanStore}`,
      'success'
    );
  };

  const handleSkipOnboarding = () => {
    localStorage.setItem('thermal_pos_guest_mode', 'true');
    localStorage.setItem('thermal_pos_onboarding_completed', 'true');
    setIsOnboardingOpen(false);
    setIsLoginModalOpen(false);

    const prods = storageService.getProducts();
    setProducts(prods);
    setBills(storageService.getBills());
    setCashEntries(storageService.getCashEntries());
    setCustomerDues(storageService.getCustomerDues());
    setPurchaseTrips(storageService.getPurchaseTrips());
    setSettings(storageService.getSettings());

    showToast(
      language === 'bn'
        ? 'স্বাগতম! আপনি অফলাইন/গেস্ট মোডে পিওএস ব্যবহার করছেন। ক্লাউড ব্যাকআপের জন্য যেকোনো সময় লগইন করতে পারেন।'
        : 'Welcome! You are using POS in Offline/Guest mode. You can log in anytime for cloud backup.',
      'info'
    );
  };

  const handleOpenStaffLogin = () => {
    setLoginModalInitialTab('staff_login');
    setOnboardingInitialTab('staff_login');
    if (isOnboardingOpen) {
      setIsOnboardingOpen(true);
    } else {
      setIsLoginModalOpen(true);
    }
  };

  const handleOpenOwnerLogin = () => {
    setLoginModalInitialTab('login');
    setOnboardingInitialTab('login');
    if (isOnboardingOpen) {
      setIsOnboardingOpen(true);
    } else {
      setIsLoginModalOpen(true);
    }
  };

  const handleLoginExisting = async (
    email: string,
    password: string,
    _method: string = 'email_password'
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    // 1. Email validation
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        success: false,
        error:
          language === 'bn'
            ? 'সঠিক ইমেল ঠিকানা লিখুন (যেমন: name@example.com)'
            : 'Please enter a valid email address (e.g. name@example.com)',
      };
    }

    // 2. Password validation (min 6 characters)
    if (!cleanPassword || cleanPassword.length < 6) {
      return {
        success: false,
        error:
          language === 'bn'
            ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'
            : 'Password must be at least 6 characters',
      };
    }

    // 3. Primary: Firebase Firestore Multi-Device Sync & Cloud Restore:
    // When logging in with the same email on any other mobile or app, authenticate & restore all POS data from Firestore
    if (firebaseService.isConfigured()) {
      const fbRes = await firebaseService.authenticateAndRestore(cleanEmail, cleanPassword);
      if (fbRes.success && fbRes.restored) {
        const r = fbRes.restored;
        const deletedBillIds = storageService.getDeletedBillIds();
        const deletedProdIds = storageService.getDeletedProductIds();

        if (Array.isArray(r.barcodes) && r.barcodes.length > 0) {
          storageService.saveSyncedBarcodes(r.barcodes as any);
        }

        const activeBills = (r.bills || []).filter(
          (b) => !deletedBillIds.has(b.id) && !b.isDeleted
        );
        const activeProducts = mergeStoreCatalog(
          [],
          (r.products || []).filter((p) => !deletedProdIds.has(p.id)),
          deletedProdIds
        );

        setBills(activeBills);
        setProducts(activeProducts);
        setCashEntries(r.cashEntries);
        setCustomerDues(r.customerDues);
        setPurchaseTrips(r.purchaseTrips);
        if (r.settings) setSettings(r.settings);
        if (r.userProfile) setUserProfile(r.userProfile);

        storageService.saveBills(activeBills);
        storageService.saveProducts(activeProducts);
        storageService.saveCashEntries(r.cashEntries);
        storageService.saveCustomerDues(r.customerDues);
        storageService.savePurchaseTrips(r.purchaseTrips);
        if (r.settings) storageService.saveSettings(r.settings);
        if (r.userProfile) storageService.saveUserProfile(r.userProfile);

        await storageService.saveToAccountVaultAsync({
          identifier: cleanEmail,
          email: cleanEmail,
          name: r.userProfile?.name || cleanEmail.split('@')[0],
          phone: r.userProfile?.phone || '',
          role: (r.userProfile?.role as any) || 'Owner',
          pin: r.userProfile?.pin || '1234',
          password: cleanPassword,
          isAppLockEnabled: false,
          settings: r.settings || storageService.getSettings(),
          bills: activeBills,
          cashEntries: r.cashEntries,
          customerDues: r.customerDues,
          purchaseTrips: r.purchaseTrips,
          products: activeProducts,
          lastActive: Date.now(),
        });

        localStorage.setItem('thermal_pos_onboarding_completed', 'true');
        setIsOnboardingOpen(false);
        setIsLoginModalOpen(false);
        setActiveTab('invoices');

        showToast(
          language === 'bn'
            ? `স্বাগতম! ফায়ারবেস ক্লাউড থেকে আপনার সমস্ত ডাটা সফলভাবে রিস্টোর হয়েছে (${activeBills.length}টি ইনভয়েস, ${activeProducts.length}টি পণ্য)।`
            : `Welcome back! All POS data restored from Firebase Cloud (${activeBills.length} invoices, ${activeProducts.length} products).`,
          'success'
        );
        return { success: true };
      } else if (fbRes.error && fbRes.error.includes('পাসওয়ার্ড')) {
        return {
          success: false,
          error:
            language === 'bn'
              ? 'পাসওয়ার্ড সঠিক নয়! সঠিক পাসওয়ার্ড লিখুন।'
              : 'Incorrect password! Please check and try again.',
        };
      }
    }

    // 4. Fallback: Server Authoritative Authentication & Cloud Vault Restore (for offline / local users)
    // Works across all devices, browsers, and after clearing browser storage/cookies
    const serverAuth = await storageService.authenticateWithServerAsync(cleanEmail, cleanPassword);
    if (serverAuth.success && serverAuth.vault) {
      const v = serverAuth.vault;
      const isStaff = (serverAuth as any).isStaff || (serverAuth as any).staffProfile?.role === 'Staff';
      const staffProfile = (serverAuth as any).staffProfile;

      const loadedBills = Array.isArray(v.bills) ? v.bills : storageService.getBills();
      const loadedProducts = Array.isArray(v.products) ? v.products : storageService.getProducts();
      const loadedCash = Array.isArray(v.cashEntries) ? v.cashEntries : storageService.getCashEntries();
      const loadedDues = Array.isArray(v.customerDues) ? v.customerDues : storageService.getCustomerDues();
      const loadedTrips = Array.isArray(v.purchaseTrips) ? v.purchaseTrips : storageService.getPurchaseTrips();
      const loadedSettings = v.settings || storageService.getSettings();
      const effectiveProfile: UserProfile =
        isStaff && staffProfile ? staffProfile : storageService.getUserProfile();

      setBills(loadedBills);
      setProducts(loadedProducts);
      setCashEntries(loadedCash);
      setCustomerDues(loadedDues);
      setPurchaseTrips(loadedTrips);
      setSettings(loadedSettings);
      setUserProfile(effectiveProfile);
      storageService.saveUserProfile(effectiveProfile);
      localStorage.setItem('thermal_pos_onboarding_completed', 'true');
      setIsOnboardingOpen(false);
      setIsLoginModalOpen(false);
      setActiveTab(isStaff ? 'billing' : 'invoices');

      showToast(
        isStaff
          ? language === 'bn'
            ? `স্বাগতম ${effectiveProfile.name}! আপনি অনুমোদিত স্টাফ হিসেবে সফলভাবে প্রবেশ করেছেন।`
            : `Welcome ${effectiveProfile.name}! Logged in as authorized Staff.`
          : language === 'bn'
          ? `স্বাগতম! আপনার অ্যাকাউন্ট সফলভাবে লগইন হয়েছে (${loadedBills.length}টি ইনভয়েস)।`
          : `Welcome back! Account logged in successfully (${loadedBills.length} invoices).`,
        'success'
      );
      return { success: true };
    }

    if (serverAuth.error) {
      return {
        success: false,
        error: serverAuth.error,
      };
    }

    return {
      success: false,
      error:
        language === 'bn'
          ? 'এই ইমেল দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি অথবা পাসওয়ার্ড সঠিক নয়।'
          : 'No account found with this email or password is incorrect.',
    };
  };

  // Connect Bluetooth Thermal Printer
  const handleConnectBluetooth = async (forceScan = false) => {
    const res = await thermalPrinterService.connectBluetooth({ forceScan });
    if (res.success) {
      showToast(`Connected to ${res.deviceName || 'Thermal Printer'}! Silent print ready.`, 'success');
    } else if (res.isUnsupported) {
      setIsBluetoothHelpOpen(true);
      showToast(
        language === 'bn'
          ? 'ব্রাউজারে সরাসরি ব্লুটুথ সাপোর্ট করেনি — সমাধান গাইড দেখুন'
          : res.message,
        'info'
      );
    } else if (res.message && !res.message.includes('cancelled')) {
      showToast(res.message, 'info');
    }
  };

  const handleDisconnectBluetooth = (forget = false) => {
    thermalPrinterService.disconnect(forget);
    showToast(forget ? 'Printer disconnected and unpaired' : 'Printer disconnected', 'info');
  };

  const handleTestPrint = async () => {
    const res = await thermalPrinterService.printTestReceipt(settings);
    showToast(res.message, res.success ? 'success' : 'info');
  };

  // Authentication & Security Handlers
  const handleLoginUser = async (
    email: string,
    name?: string,
    pin?: string,
    role?: 'Owner' | 'Manager' | 'Cashier',
    phone?: string,
    isAppLockEnabled?: boolean,
    loginMethod?: 'email_pin' | 'otp' | 'email_password' | 'app_pin',
    _otpCode?: string,
    password?: string
  ): Promise<boolean> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password?.trim();

    // If password provided, use standard Email+Password login & restore flow
    if (cleanPass && cleanEmail) {
      const res = await handleLoginExisting(cleanEmail, cleanPass, 'email_password');
      return res.success;
    }

    // Fallback: local vault lookup
    if (cleanEmail) {
      await storageService.restoreFromAccountVaultAsync(cleanEmail);
    }

    const updated = storageService.loginUser(
      cleanEmail,
      name,
      pin || '1234',
      role,
      phone,
      'email_password',
      true,
      cleanPass
    );

    if (isAppLockEnabled !== undefined) {
      storageService.updateUserSecurity({ isAppLockEnabled });
      updated.isAppLockEnabled = isAppLockEnabled;
    }
    setUserProfile(updated);

    const restoredBills = storageService.getBills();
    const restoredCash = storageService.getCashEntries();
    const restoredDues = storageService.getCustomerDues();
    const restoredPurchases = storageService.getPurchaseTrips();
    const restoredSettings = storageService.getSettings();

    setBills(restoredBills);
    setCashEntries(restoredCash);
    setCustomerDues(restoredDues);
    setPurchaseTrips(restoredPurchases);
    setProducts(storageService.getProducts());
    setSettings(restoredSettings);
    setIsOnboardingOpen(false);

    // Sync & restore from Firebase Firestore for this email across devices
    if (cleanEmail && firebaseService.isConfigured()) {
      firebaseService.restorePOSData(cleanEmail).then((fbRes) => {
        if (fbRes && fbRes.success) {
          if (fbRes.bills.length > 0) {
            const deletedBillIds = storageService.getDeletedBillIds();
            const map = new Map<string, BillInvoice>();
            for (const b of fbRes.bills) {
              if (!deletedBillIds.has(b.id) && !b.isDeleted) map.set(b.id, b);
            }
            for (const b of storageService.getBills()) {
              if (!deletedBillIds.has(b.id) && !b.isDeleted && !map.has(b.id)) map.set(b.id, b);
            }
            const merged = Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            setBills(merged);
            storageService.saveBills(merged);
          }
          if (fbRes.products.length > 0) {
            setProducts(fbRes.products);
            storageService.saveProducts(fbRes.products);
          }
          if (fbRes.cashEntries.length > 0) {
            setCashEntries(fbRes.cashEntries);
            storageService.saveCashEntries(fbRes.cashEntries);
          }
          if (fbRes.customerDues.length > 0) {
            setCustomerDues(fbRes.customerDues);
            storageService.saveCustomerDues(fbRes.customerDues);
          }
          if (fbRes.purchaseTrips.length > 0) {
            setPurchaseTrips(fbRes.purchaseTrips);
            storageService.savePurchaseTrips(fbRes.purchaseTrips);
          }
          if (fbRes.settings) {
            setSettings(fbRes.settings);
            storageService.saveSettings(fbRes.settings);
          }
        }
      }).catch((err) => console.warn('Firebase restore notice:', err));
    }

    const welcomeMsg =
      language === 'bn'
        ? `স্বাগতম, ${updated.name}! আপনার সংরক্ষিত অ্যাকাউন্ট সক্রিয় হয়েছে।`
        : language === 'hi'
        ? `स्वागत है, ${updated.name}! आपका खाता सक्रिय हो गया है।`
        : `Welcome, ${updated.name}! Your account is now active.`;
    showToast(welcomeMsg, 'success');
    return true;
  };

  const handleUpdateSecurity = (updates: Partial<UserProfile>) => {
    const updated = storageService.updateUserSecurity(updates);
    setUserProfile(updated);
    showToast(
      language === 'bn'
        ? 'নিরাপত্তা সেটিংস আপডেট করা হয়েছে'
        : 'Security settings updated',
      'success'
    );
  };

  const handleLockApp = () => {
    setIsAppLocked(true);
    showToast(
      language === 'bn' ? 'অ্যাপ ভল্ট লক করা হয়েছে' : 'App vault has been locked',
      'info'
    );
  };

  const handleUnlockApp = () => {
    setIsAppLocked(false);
    showToast(
      language === 'bn' ? 'ভল্ট সফলভাবে আনলক হয়েছে' : 'Vault successfully unlocked',
      'success'
    );
  };

  const handleResetPin = (newPin: string) => {
    const updated = storageService.updateUserSecurity({ pin: newPin });
    setUserProfile(updated);
    showToast(
      language === 'bn' ? 'নতুন পিন সেট করা হয়েছে' : 'New PIN has been saved',
      'success'
    );
  };

  const handleLogoutUser = () => {
    const updated = storageService.logoutUser();
    setUserProfile(updated);
    setBills([]);
    setCashEntries([]);
    setCustomerDues([]);
    setPurchaseTrips([]);
    setPurchaseNotes([]);
    setSettings(storageService.getSettings());
    setIsOnboardingOpen(true);
    showToast(language === 'bn' ? 'লগআউট সফল হয়েছে' : 'Logged out successfully', 'info');
  };

  const handleRegisterUser = async (data: {
    name: string;
    phone?: string;
    email: string;
    storeName?: string;
    pin?: string;
    password: string;
    role?: 'Owner' | 'Manager' | 'Cashier';
  }): Promise<boolean> => {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanPass = data.password.trim();
    const cleanStore = data.storeName?.trim() || 'My Store';
    const cleanName = data.name.trim() || cleanEmail.split('@')[0];

    // Prevent duplicate signup with same email
    const already = await storageService.isEmailRegistered(cleanEmail);
    if (already) {
      showToast(
        language === 'bn'
          ? 'এই ইমেল দিয়ে ইতোমধ্যে অ্যাকাউন্ট খোলা আছে! লগইন করুন।'
          : 'An account with this email already exists! Please log in.',
        'error'
      );
      return false;
    }

    // Register user account and initial profile in Firebase Firestore
    if (firebaseService.isConfigured()) {
      try {
        await firebaseService.registerUserAccount({
          email: cleanEmail,
          password: cleanPass,
          name: cleanName,
          phone: data.phone || '',
          storeName: cleanStore,
          role: data.role || 'Owner',
          pin: data.pin || '1234',
        });
        await firebaseService.syncProfile(
          storageService.getSettings(),
          cleanEmail,
          undefined,
          data.phone || '',
          cleanEmail
        );
      } catch (fbErr) {
        console.warn('Firebase registration notice:', fbErr);
      }
    }

    const newProfile = storageService.registerNewUser({
      ...data,
      email: cleanEmail,
      storeName: cleanStore,
      name: cleanName,
      phone: data.phone || '',
      password: cleanPass,
    });
    setUserProfile(newProfile);

    // Persist new vault to server disk immediately
    const freshVault: AccountVaultData = {
      identifier: cleanEmail,
      email: cleanEmail,
      phone: data.phone || '',
      name: cleanName,
      role: data.role || 'Owner',
      pin: data.pin || '1234',
      password: cleanPass,
      isAppLockEnabled: false,
      settings: storageService.getSettings(),
      bills: [],
      cashEntries: [],
      customerDues: [],
      purchaseTrips: [],
      products: storageService.getProducts(),
      lastActive: Date.now(),
    };
    await storageService.saveToAccountVaultAsync(freshVault);

    // Refresh isolated states for the newly registered account
    setBills([]);
    setCashEntries([]);
    setCustomerDues([]);
    setPurchaseTrips([]);
    setSettings(storageService.getSettings());
    localStorage.setItem('thermal_pos_onboarding_completed', 'true');
    setIsOnboardingOpen(false);

    const welcomeMsg =
      language === 'bn'
        ? `অভিনন্দন ${newProfile.name}! "${cleanStore}" এর অ্যাকাউন্ট তৈরি সম্পন্ন হয়েছে।`
        : `Congratulations ${newProfile.name}! Account created for "${cleanStore}".`;
    showToast(welcomeMsg, 'success');
    return true;
  };

  // 1. BILLING HANDLERS
  const handlePrintBill = async (
    bill: BillInvoice,
    mode: 'save' | 'print' = 'print',
    isTotalOnlySlip?: boolean
  ) => {
    // 1. Save bill in history & deduct/sync product stock
    storageService.saveBill(bill);
    storageService.deductStockForBill(bill.items);
    const updatedProds = storageService.getProducts();
    setBills(storageService.getBills());
    setProducts(updatedProds);
    setSettings(storageService.getSettings());

    const effectiveTotalOnly =
      isTotalOnlySlip !== undefined ? isTotalOnlySlip : Boolean(settings.isTotalOnlySlip);
    setReceiptInitialTotalOnly(effectiveTotalOnly);

    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

    // Always queue first so an interrupted or offline bill can never be lost, and clear only once confirmed synced
    storageService.markOfflinePendingSync({ billId: bill.id, vaultPending: true });
    if (!isOfflineNow) {
      firebaseService.syncInvoice(bill).then((ok) => {
        if (ok) storageService.markOfflineItemSynced({ billId: bill.id });
      }).catch(() => {});
    }

    // Sync updated stock for sold items to Firebase Firestore
    for (const item of bill.items) {
      if (item.productId) {
        const prod = updatedProds.find((p) => p.id === item.productId);
        if (prod) {
          if (isOfflineNow) {
            storageService.markOfflinePendingSync({ productId: prod.id });
          } else {
            firebaseService.syncProduct(prod).catch(() => {
              storageService.markOfflinePendingSync({ productId: prod.id });
            });
          }
        }
      }
    }

    // 2. Automatically record Cashbook income & Customer Due balance (supports partial & split payments)
    if (bill.paymentMethod === 'split' && bill.paymentSplits && bill.paymentSplits.length > 0) {
      for (const sp of bill.paymentSplits) {
        if (sp.amount <= 0) continue;
        if (sp.method === 'due') {
          const partyName = (bill.customerName || '').trim() || `Invoice #${bill.invoiceNo}`;
          storageService.addOrUpdateCustomerDue(
            partyName,
            sp.amount,
            bill.customerPhone || '',
            `Split Due on Bill #${bill.invoiceNo}`
          );
          const freshDues = storageService.getCustomerDues();
          setCustomerDues(freshDues);
          const savedDue = freshDues.find((d) => d.name.toLowerCase() === partyName.toLowerCase());
          if (savedDue) {
            if (isOfflineNow) {
              storageService.markOfflinePendingSync({ dueId: savedDue.id });
            } else {
              firebaseService.syncCustomerDue(savedDue).catch(() => {
                storageService.markOfflinePendingSync({ dueId: savedDue.id });
              });
            }
          }
        } else {
          storageService.addCashEntry(
            'Income',
            sp.amount,
            `POS SPLIT (${sp.method.toUpperCase()}) Sale #${bill.invoiceNo}`
          );
          const freshCash = storageService.getCashEntries();
          setCashEntries(freshCash);
          if (freshCash[0]) {
            if (isOfflineNow) {
              storageService.markOfflinePendingSync({ cashId: freshCash[0].id });
            } else {
              firebaseService.syncCashEntry(freshCash[0]).catch(() => {
                storageService.markOfflinePendingSync({ cashId: freshCash[0].id });
              });
            }
          }
        }
      }
    } else if (bill.paymentMethod === 'cash' || bill.paymentMethod === 'upi' || bill.paymentMethod === 'card') {
      const dueAmt =
        bill.balance !== undefined
          ? Math.max(0, bill.balance)
          : Math.max(0, bill.grandTotal - (bill.paidAmount ?? bill.grandTotal));
      const cashReceived =
        dueAmt > 0
          ? Math.max(0, Math.min(bill.grandTotal, bill.paidAmount || 0))
          : bill.grandTotal;

      if (cashReceived > 0) {
        storageService.addCashEntry(
          'Income',
          cashReceived,
          dueAmt > 0
            ? `Advance/Part ${bill.paymentMethod.toUpperCase()} Sale #${bill.invoiceNo}`
            : `POS ${bill.paymentMethod.toUpperCase()} Sale #${bill.invoiceNo}`
        );
        const freshCash = storageService.getCashEntries();
        setCashEntries(freshCash);
        if (freshCash[0]) {
          if (isOfflineNow) {
            storageService.markOfflinePendingSync({ cashId: freshCash[0].id });
          } else {
            firebaseService.syncCashEntry(freshCash[0]).catch(() => {
              storageService.markOfflinePendingSync({ cashId: freshCash[0].id });
            });
          }
        }
      }

      if (dueAmt > 0) {
        const partyName = (bill.customerName || '').trim() || `Invoice #${bill.invoiceNo}`;
        storageService.addOrUpdateCustomerDue(
          partyName,
          dueAmt,
          bill.customerPhone || '',
          `Part-paid bill #${bill.invoiceNo} (${bill.paymentMethod.toUpperCase()})`
        );
        const freshDues = storageService.getCustomerDues();
        setCustomerDues(freshDues);
        const savedDue = freshDues.find((d) => d.name.toLowerCase() === partyName.toLowerCase());
        if (savedDue) {
          if (isOfflineNow) {
            storageService.markOfflinePendingSync({ dueId: savedDue.id });
          } else {
            firebaseService.syncCustomerDue(savedDue).catch(() => {
              storageService.markOfflinePendingSync({ dueId: savedDue.id });
            });
          }
        }
      }
    } else if (bill.paymentMethod === 'due') {
      const dueAmt =
        bill.balance !== undefined
          ? bill.balance
          : Math.max(0, bill.grandTotal - (bill.paidAmount || 0));
      const partyName = (bill.customerName || '').trim() || `Invoice #${bill.invoiceNo}`;
      if (dueAmt > 0) {
        storageService.addOrUpdateCustomerDue(
          partyName,
          dueAmt,
          bill.customerPhone || '',
          `Credit bill #${bill.invoiceNo}`
        );
        const freshDues = storageService.getCustomerDues();
        setCustomerDues(freshDues);
        const savedDue = freshDues.find((d) => d.name.toLowerCase() === partyName.toLowerCase());
        if (savedDue) {
          if (isOfflineNow) {
            storageService.markOfflinePendingSync({ dueId: savedDue.id });
          } else {
            firebaseService.syncCustomerDue(savedDue).catch(() => {
              storageService.markOfflinePendingSync({ dueId: savedDue.id });
            });
          }
        }
      }
      if (bill.paidAmount && bill.paidAmount > 0) {
        storageService.addCashEntry(
          'Income',
          bill.paidAmount,
          `Advance on Sale #${bill.invoiceNo}`
        );
        const freshCash = storageService.getCashEntries();
        setCashEntries(freshCash);
        if (freshCash[0]) {
          if (isOfflineNow) {
            storageService.markOfflinePendingSync({ cashId: freshCash[0].id });
          } else {
            firebaseService.syncCashEntry(freshCash[0]).catch(() => {
              storageService.markOfflinePendingSync({ cashId: freshCash[0].id });
            });
          }
        }
      }
    }

    // 2B. Auto-award / redeem Customer Loyalty Points
    if (!bill.isEstimate && !bill.isReturn && bill.customerPhone && settings.enableLoyaltyPoints !== false) {
      const loyaltyRes = storageService.awardAndRedeemLoyaltyPoints(
        bill.customerPhone,
        bill.customerName,
        bill.grandTotal,
        bill.loyaltyPointsRedeemed || 0,
        settings.loyaltyEarnPerAmount || 100
      );
      if (loyaltyRes.customer) {
        firebaseService.syncLoyaltyCustomer(loyaltyRes.customer);
      }
    }

    // 3. Clear current bill & auto-saved cart draft
    setBillItems([]);
    try {
      localStorage.removeItem('simple_pos_billing_cart_draft_v1');
    } catch {}

    // 4. Determine if the full receipt slip modal should automatically open
    const shouldAutoOpenModal = Boolean(settings.autoOpenReceiptAfterBill);

    // 4A. If mode is 'save', save bill, show confirmation toast and stay on billing counter
    if (mode === 'save') {
      setAutoPrintReceipt(false);
      if (shouldAutoOpenModal) {
        setReceiptBill(bill);
      }
      showToast(
        language === 'bn'
          ? `✓ বিল #${bill.invoiceNo} সফলভাবে সেভ হয়েছে!`
          : `✓ Bill #${bill.invoiceNo} saved successfully!`,
        'success',
        bill
      );
      return;
    }

    // 4B. If mode is 'print', handle printing without automatically interrupting the billing screen
    setAutoPrintReceipt(false);
    if (shouldAutoOpenModal) {
      setReceiptBill(bill);
    }

    if (thermalPrinterService.getIsConnected()) {
      setIsPrintingBill(true);
      const printResult = await thermalPrinterService.printViaBluetooth(bill, {
        ...settings,
        isTotalOnlySlip: effectiveTotalOnly,
      });
      setIsPrintingBill(false);

      if (printResult.success) {
        showToast(
          language === 'bn'
            ? `✓ বিল #${bill.invoiceNo} থার্মাল প্রিন্টারে প্রিন্ট হয়েছে!`
            : `✓ Bill #${bill.invoiceNo} printed via ${bluetoothStatus.deviceName || 'Thermal Printer'}!`,
          'success',
          bill
        );
      } else {
        showToast(`Bluetooth print failed: ${printResult.message}`, 'error', bill);
      }
    } else if (thermalPrinterService.isBluetoothSupported()) {
      setIsPrintingBill(true);
      const connectRes = await thermalPrinterService.connectBluetooth();
      if (connectRes.success && thermalPrinterService.getIsConnected()) {
        const printResult = await thermalPrinterService.printViaBluetooth(bill, {
          ...settings,
          isTotalOnlySlip: effectiveTotalOnly,
        });
        setIsPrintingBill(false);
        if (printResult.success) {
          showToast(
            language === 'bn'
              ? `✓ বিল #${bill.invoiceNo} থার্মাল প্রিন্টারে প্রিন্ট হয়েছে!`
              : `✓ Bill #${bill.invoiceNo} printed via ${connectRes.deviceName || 'Thermal Printer'}!`,
            'success',
            bill
          );
        } else {
          showToast(`Bluetooth print failed: ${printResult.message}`, 'error', bill);
        }
      } else {
        setIsPrintingBill(false);
        // Saved cleanly on billing counter
        showToast(
          language === 'bn'
            ? `✓ বিল #${bill.invoiceNo} সফলভাবে সেভ হয়েছে!`
            : `✓ Bill #${bill.invoiceNo} saved successfully!`,
          'success',
          bill
        );
      }
    } else {
      // Bluetooth not supported on device; bill is saved cleanly
      showToast(
        language === 'bn'
          ? `✓ বিল #${bill.invoiceNo} সফলভাবে সেভ হয়েছে!`
          : `✓ Bill #${bill.invoiceNo} saved successfully!`,
        'success',
        bill
      );
    }
  };

  const handleDeleteBill = (id: string) => {
    const bill = bills.find((b) => b.id === id) || storageService.getBillById(id);
    const invoiceNo = bill?.invoiceNo;

    // 1. Instant optimistic local delete & Recycle Bin backup (0ms UI response)
    storageService.deleteBill(id, invoiceNo);
    const updatedBills = storageService.getBills();
    setBills(updatedBills);
    setSettings(storageService.getSettings());

    if (receiptBill && (receiptBill.id === id || receiptBill.invoiceNo === id)) {
      setReceiptBill(null);
    }
    if (editingBill && (editingBill.id === id || editingBill.invoiceNo === id)) {
      setEditingBill(null);
    }
    showToast(
      language === 'bn'
        ? 'ইনভয়েস সফলভাবে ডিলিট করা হয়েছে'
        : 'Invoice deleted successfully',
      'info'
    );

    // 2. Non-blocking background soft delete in Firebase Firestore (for Admin single-click recovery)
    firebaseService
      .softDeleteInvoice(
        id,
        invoiceNo,
        userProfile.name || userProfile.email || 'Owner'
      )
      .catch((e) => console.warn('Background Firestore softDeleteInvoice notice:', e));
  };

  const handleUpdateBill = (updatedBill: BillInvoice) => {
    const prevBill =
      bills.find((b) => b.id === updatedBill.id) || storageService.getBillById(updatedBill.id);

    const prevDue = prevBill
      ? prevBill.balance !== undefined
        ? prevBill.balance
        : prevBill.paymentMethod === 'due'
        ? Math.max(0, prevBill.grandTotal - (prevBill.paidAmount || 0))
        : 0
      : 0;

    const newDue =
      updatedBill.balance !== undefined
        ? updatedBill.balance
        : updatedBill.paymentMethod === 'due'
        ? Math.max(0, updatedBill.grandTotal - (updatedBill.paidAmount || 0))
        : 0;

    storageService.saveBill(updatedBill);
    const freshBills = storageService.getBills();
    setBills(freshBills);

    // Sync due changes to Customer Due Ledger (বাকি খাতা)
    const partyName =
      (updatedBill.customerName || prevBill?.customerName || '').trim() ||
      `Invoice #${updatedBill.invoiceNo}`;
    if (newDue > prevDue) {
      const addedDue = Math.round((newDue - prevDue) * 100) / 100;
      storageService.addOrUpdateCustomerDue(
        partyName,
        addedDue,
        updatedBill.customerPhone || prevBill?.customerPhone || '',
        `Edited Bill #${updatedBill.invoiceNo} (Due)`
      );
      setCustomerDues(storageService.getCustomerDues());
    } else if (newDue < prevDue) {
      const reducedDue = Math.round((prevDue - newDue) * 100) / 100;
      const existingCustomer = storageService
        .getCustomerDues()
        .find((d) => d.name.trim().toLowerCase() === partyName.toLowerCase());
      if (existingCustomer) {
        storageService.recordCustomerPayment(
          existingCustomer.id,
          reducedDue,
          `Edited Bill #${updatedBill.invoiceNo} (Paid)`
        );
        setCustomerDues(storageService.getCustomerDues());
      }
    }

    // Strictly sync update to Firebase Firestore (queue first, clear only once confirmed synced)
    storageService.markOfflinePendingSync({ billId: updatedBill.id, vaultPending: true });
    if (!(typeof navigator !== 'undefined' && navigator.onLine === false)) {
      firebaseService.syncInvoice(updatedBill).then((ok) => {
        if (ok) storageService.markOfflineItemSynced({ billId: updatedBill.id });
      }).catch(() => {});
    }

    // Show the updated receipt immediately so user sees the updated Due / Paid status
    setReceiptBill(updatedBill);

    showToast(
      updatedBill.paymentMethod === 'due' && newDue > 0
        ? language === 'bn'
          ? `বিল #${updatedBill.invoiceNo} বাকি (Due: ${settings.currencySymbol}${newDue.toFixed(2)}) হিসেবে সেভ হয়েছে`
          : `Bill #${updatedBill.invoiceNo} updated as Due (${settings.currencySymbol}${newDue.toFixed(2)})`
        : language === 'bn'
        ? 'বিল সফলভাবে আপডেট হয়েছে'
        : 'Bill updated successfully',
      'success'
    );
  };

  const handleClearBill = () => {
    setBillItems([]);
    try {
      localStorage.removeItem('simple_pos_billing_cart_draft_v1');
    } catch {}
  };

  // Return / Size-Exchange & Credit Note Processor
  const handleProcessReturnExchange = (payload: {
    originalBill: BillInvoice;
    returnedItems: BillItem[];
    exchangeItems: BillItem[];
    returnReason: string;
    refundTotal: number;
    exchangeTotal: number;
    netSettlement: number;
    settlementMethod: 'cash' | 'upi' | 'card';
  }) => {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const dateFormatted = `${day}-${month}-${year}`;
    const timeFormatted = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    // 1. Auto-restore returned items to stock & deduct exchanged replacement stock
    storageService.restoreStockForReturn(payload.returnedItems);
    if (payload.exchangeItems.length > 0) {
      storageService.deductStockForBill(payload.exchangeItems);
    }
    const freshProds = storageService.getProducts();
    setProducts(freshProds);

    for (const item of [...payload.returnedItems, ...payload.exchangeItems]) {
      const matched = freshProds.find(
        (p) =>
          (item.productId && p.id === item.productId) ||
          (item.barcode && p.barcode === item.barcode)
      );
      if (matched) firebaseService.syncProduct(matched);
    }

    // 2. Build Return / Exchange Credit Note BillInvoice
    const nextNo = storageService.getNextInvoiceNumber();
    const activeCashier = storageService.getActiveCashierName(userProfile, settings);
    const refundGiven = payload.netSettlement < 0 ? Math.abs(payload.netSettlement) : 0;
    const extraPaid = payload.netSettlement > 0 ? payload.netSettlement : 0;

    const returnBill: BillInvoice = {
      id: 'ret-' + Date.now(),
      invoiceNo: nextNo,
      date: dateFormatted,
      time: timeFormatted,
      timestamp: Date.now(),
      customerName: payload.originalBill.customerName,
      customerPhone: payload.originalBill.customerPhone,
      cashierName: activeCashier,
      cashierId: userProfile.operatorCode || 'OP-01',
      counterName: undefined,
      userId: userProfile?.ownerEmail || userProfile?.email || 'uddinfahad89@gmail.com',
      storeId: userProfile?.storeId || userProfile?.shopId || 'classic-fashion',
      items: payload.returnedItems,
      exchangeItems: payload.exchangeItems.length > 0 ? payload.exchangeItems : undefined,
      isReturn: true,
      returnOfInvoiceId: payload.originalBill.id,
      returnOfInvoiceNo: payload.originalBill.invoiceNo,
      returnReason: payload.returnReason || undefined,
      refundAmount: refundGiven > 0 ? refundGiven : undefined,
      subtotal: payload.refundTotal,
      discount: 0,
      discountType: 'fixed',
      grandTotal: extraPaid,
      paymentMethod: payload.settlementMethod,
      paymentStatus: 'PAID',
      paidAmount: Math.abs(payload.netSettlement),
      changeAmount: 0,
      balance: 0,
    };

    storageService.saveBill(returnBill);
    setBills(storageService.getBills());
    setSettings(storageService.getSettings());
    storageService.markOfflinePendingSync({ billId: returnBill.id, vaultPending: true });
    if (!(typeof navigator !== 'undefined' && navigator.onLine === false)) {
      firebaseService.syncInvoice(returnBill).then((ok) => {
        if (ok) storageService.markOfflineItemSynced({ billId: returnBill.id });
      }).catch(() => {});
    }

    // 3. Record Cashbook Expense (refund out) or Income (exchange difference in)
    if (refundGiven > 0) {
      storageService.addCashEntry(
        'Expense',
        refundGiven,
        `POS Return Refund #${returnBill.invoiceNo} (Ref #${payload.originalBill.invoiceNo})`
      );
      const freshCash = storageService.getCashEntries();
      setCashEntries(freshCash);
      if (freshCash[0]) firebaseService.syncCashEntry(freshCash[0]);
    } else if (extraPaid > 0) {
      storageService.addCashEntry(
        'Income',
        extraPaid,
        `POS Exchange Diff (${payload.settlementMethod.toUpperCase()}) #${returnBill.invoiceNo}`
      );
      const freshCash = storageService.getCashEntries();
      setCashEntries(freshCash);
      if (freshCash[0]) firebaseService.syncCashEntry(freshCash[0]);
    }

    setIsReturnExchangeOpen(false);
    setReturnTargetBillId(undefined);
    setReceiptBill(returnBill);
    showToast(
      language === 'bn'
        ? `✓ রিটার্ন/এক্সচেঞ্জ স্লিপ #${returnBill.invoiceNo} সম্পন্ন ও স্টক আপডেট হয়েছে!`
        : `✓ Return/Exchange #${returnBill.invoiceNo} processed & stock updated!`,
      'success',
      returnBill
    );
  };

  const [isSyncingInvoices, setIsSyncingInvoices] = useState(false);

  const handleManualSyncInvoices = async () => {
    setIsSyncingInvoices(true);
    try {
      if (firebaseService.isConfigured()) {
        const currentProf = storageService.getUserProfile();
        const ownerEmail = currentProf.ownerEmail || (currentProf.isLoggedIn ? currentProf.email : '') || 'uddinfahad89@gmail.com';
        const fbBills = await firebaseService.fetchInvoices(ownerEmail);
        const deletedIds = storageService.getDeletedBillIds();
        const clean = fbBills.filter((b) => !deletedIds.has(b.id) && !b.isDeleted);
        if (clean.length > 0) {
          setBills((prev) => {
            const map = new Map<string, BillInvoice>();
            for (const b of clean) map.set(b.id, b);
            for (const b of prev) {
              if (!deletedIds.has(b.id) && !b.isDeleted && !map.has(b.id)) {
                map.set(b.id, b);
              }
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
            );
            storageService.saveBills(merged);
            return merged;
          });
          showToast(
            language === 'bn'
              ? `✓ ক্লাউড থেকে মোট ${clean.length}টি ইনভয়েস সিঙ্ক হয়েছে (স্টাফ বিল সহ)`
              : `✓ Synced ${clean.length} invoices from Cloud (including staff bills)`,
            'success'
          );
          return;
        }
      }
      showToast(language === 'bn' ? '✓ ইনভয়েস তালিকা আপ-টু-ডেট রয়েছে' : '✓ Invoices list is up to date', 'info');
    } catch (e: any) {
      showToast(language === 'bn' ? 'সিঙ্ক করতে সমস্যা হয়েছে' : 'Failed to sync invoices', 'error');
    } finally {
      setIsSyncingInvoices(false);
    }
  };

  // 2. CASHBOOK HANDLERS
  const handleAddCashEntry = (type: CashEntryType, amount: number, note: string) => {
    storageService.addCashEntry(type, amount, note);
    const updated = storageService.getCashEntries();
    setCashEntries(updated);

    // Strictly sync to Firebase Firestore
    if (updated[0]) {
      firebaseService.syncCashEntry(updated[0]);
    }
  };

  const handleDeleteCashEntry = (id: string) => {
    storageService.deleteCashEntry(id);
    setCashEntries(storageService.getCashEntries());
    firebaseService
      .deleteCashEntry(id)
      .catch((e) => console.warn('Background Firestore deleteCashEntry notice:', e));
  };

  // 3. CUSTOMER DUE & PAYABLE HANDLERS
  const handleAddOrUpdateDue = (
    name: string,
    amount: number,
    phone?: string,
    note?: string,
    type: DueType = 'receivable'
  ) => {
    storageService.addOrUpdateCustomerDue(name, amount, phone || '', note || '', type);
    const updatedDues = storageService.getCustomerDues();
    setCustomerDues(updatedDues);

    const found = updatedDues.find((d) => d.name === name);
    if (found) {
      firebaseService.syncCustomerDue(found);
    }

    if (type === 'payable') {
      showToast(
        language === 'bn'
          ? `কাস্টমার পাওনাদার হিসেবে ${settings.currencySymbol}${amount.toFixed(2)} যুক্ত করা হয়েছে`
          : `Added customer payable: ${settings.currencySymbol}${amount.toFixed(2)}`,
        'info'
      );
    } else {
      showToast(
        language === 'bn'
          ? `বাকি হিসেবে ${settings.currencySymbol}${amount.toFixed(2)} যুক্ত করা হয়েছে`
          : `Added customer due: ${settings.currencySymbol}${amount.toFixed(2)}`,
        'info'
      );
    }
  };

  const handleBatchImportDues = (
    rows: Array<{
      name: string;
      amount: number;
      phone?: string;
      note?: string;
      type?: DueType;
    }>
  ) => {
    const updatedDues = storageService.batchAddOrUpdateCustomerDues(rows);
    setCustomerDues(updatedDues);

    // Strictly sync to Firebase Firestore
    for (const due of updatedDues) {
      firebaseService.syncCustomerDue(due);
    }

    showToast(
      language === 'bn'
        ? `সফলভাবে ${rows.length} জন কাস্টমারের বকেয়া তথ্য সেভ হয়েছে!`
        : `Successfully imported ${rows.length} customer dues!`,
      'info'
    );
  };

  const handleRecordCustomerPayment = (id: string, amount: number, note?: string) => {
    const target = customerDues.find((d) => d.id === id);
    const isPayable = target?.type === 'payable';

    storageService.recordCustomerPayment(id, amount, note || '');
    const updatedDues = storageService.getCustomerDues();
    setCustomerDues(updatedDues);

    const updatedTarget = updatedDues.find((d) => d.id === id);
    if (updatedTarget) {
      firebaseService.syncCustomerDue(updatedTarget);
    }

    // Cashbook sync:
    // If receiving money for due -> Cashbook Income
    // If paying creditor customer back -> Cashbook Expense
    if (isPayable) {
      storageService.addCashEntry(
        'Expense',
        amount,
        language === 'bn'
          ? `পাওনাদারকে পরিশোধ: ${target?.name || 'Customer'} - ${note || 'Settlement'}`
          : `Payable settlement: ${target?.name || 'Customer'} - ${note || 'Settlement'}`
      );
      showToast(
        language === 'bn'
          ? `পাওনাদারকে ${settings.currencySymbol}${amount.toFixed(2)} পরিশোধ রেকর্ড করা হয়েছে`
          : `Recorded payment of ${settings.currencySymbol}${amount.toFixed(2)} to creditor`,
        'success'
      );
    } else {
      storageService.addCashEntry(
        'Income',
        amount,
        language === 'bn'
          ? `বাকি আদায় জমা: ${target?.name || 'Customer'} - ${note || 'Due payment'}`
          : `Due payment collection: ${target?.name || 'Customer'} - ${note || 'Due payment'}`
      );
      showToast(
        language === 'bn'
          ? `বাকি আদায় ${settings.currencySymbol}${amount.toFixed(2)} ক্যাশবুকে জমা হয়েছে`
          : `Collected ${settings.currencySymbol}${amount.toFixed(2)} due payment added to cashbook`,
        'success'
      );
    }
    const freshCash = storageService.getCashEntries();
    setCashEntries(freshCash);
    if (freshCash[0]) {
      firebaseService.syncCashEntry(freshCash[0]);
    }
  };

  const handleDeleteCustomerDue = (id: string) => {
    storageService.deleteCustomerDue(id);
    setCustomerDues(storageService.getCustomerDues());
    firebaseService
      .deleteCustomerDue(id)
      .catch((e) => console.warn('Background Firestore deleteCustomerDue notice:', e));
  };

  const handleUpdateCustomerDue = (
    id: string,
    updates: {
      name?: string;
      phone?: string;
      dueAmount?: number;
      type?: DueType;
    }
  ) => {
    const updated = storageService.updateCustomerDueDetails(id, updates);
    const updatedDues = storageService.getCustomerDues();
    setCustomerDues(updatedDues);

    if (updated) {
      firebaseService.syncCustomerDue(updated);
      showToast(
        language === 'bn'
          ? 'কাস্টমারের তথ্য সফলভাবে আপডেট হয়েছে'
          : 'Customer details updated successfully',
        'info'
      );
    }
  };

  // 4. LANGUAGE SELECT & TOGGLE HANDLER
  const handleSelectLanguage = (nextLang: Language) => {
    storageService.setLanguage(nextLang);
    setLanguage(nextLang);
    const msg =
      nextLang === 'bn'
        ? 'বাংলা ভাষা সক্রিয় করা হয়েছে'
        : nextLang === 'hi'
        ? 'हिन्दी भाषा सक्रिय की गई है'
        : 'Switched to English language';
    showToast(msg, 'info');
  };

  const handleToggleLanguage = () => {
    const nextLang: Language = language === 'bn' ? 'en' : language === 'en' ? 'hi' : 'bn';
    handleSelectLanguage(nextLang);
  };

  // 5. STOCK PURCHASE / SHOPPING TRIP HANDLERS
  const handleCreatePurchaseTrip = (
    title: string,
    initialCash: number,
    marketLocation?: string,
    note?: string
  ) => {
    const newTrip = storageService.createPurchaseTrip(title, initialCash, marketLocation, note);
    setPurchaseTrips(storageService.getPurchaseTrips());
    firebaseService.syncPurchaseTrip(newTrip);
    showToast(
      language === 'bn'
        ? `নতুন বাজার ট্রিপ "${newTrip.title}" যুক্ত হয়েছে। সাথে নেওয়া ক্যাশ: ${settings.currencySymbol}${initialCash}`
        : `Shopping trip "${newTrip.title}" started. Cash taken: ${settings.currencySymbol}${initialCash}`,
      'success'
    );
  };

  const handleAddTripExpense = (
    tripId: string,
    expense: Omit<PurchaseExpenseItem, 'id' | 'timestamp' | 'dateFormatted'>
  ) => {
    const updated = storageService.addExpenseToTrip(tripId, expense);
    if (updated) {
      const allTrips = storageService.getPurchaseTrips();
      setPurchaseTrips(allTrips);
      const curr = allTrips.find((t) => t.id === tripId);
      if (curr) firebaseService.syncPurchaseTrip(curr);
      showToast(
        language === 'bn'
          ? `খরচ যোগ হয়েছে: ${expense.title} (${settings.currencySymbol}${expense.amount})`
          : `Expense recorded: ${expense.title} (${settings.currencySymbol}${expense.amount})`,
        'success'
      );
    }
  };

  const handleDeleteTripExpense = (tripId: string, expenseId: string) => {
    storageService.deleteExpenseFromTrip(tripId, expenseId);
    const allTrips = storageService.getPurchaseTrips();
    setPurchaseTrips(allTrips);
    const curr = allTrips.find((t) => t.id === tripId);
    if (curr) firebaseService.syncPurchaseTrip(curr);
    showToast(
      language === 'bn' ? 'খরচের বিবরণ মুছে ফেলা হয়েছে' : 'Expense item removed',
      'info'
    );
  };

  const handleUpdateTripStatus = (tripId: string, status: 'active' | 'completed') => {
    storageService.updateTripStatus(tripId, status);
    const allTrips = storageService.getPurchaseTrips();
    setPurchaseTrips(allTrips);
    const curr = allTrips.find((t) => t.id === tripId);
    if (curr) firebaseService.syncPurchaseTrip(curr);
    showToast(
      status === 'completed'
        ? (language === 'bn' ? 'কেনাকাটা সম্পন্ন হিসেবে চিহ্নিত করা হয়েছে' : 'Trip completed')
        : (language === 'bn' ? 'ট্রিপ পুনরায় সক্রিয় করা হয়েছে' : 'Trip reopened'),
      'info'
    );
  };

  const handleDeletePurchaseTrip = (tripId: string) => {
    storageService.deletePurchaseTrip(tripId);
    setPurchaseTrips(storageService.getPurchaseTrips());
    firebaseService.deletePurchaseTrip(tripId);
    showToast(
      language === 'bn' ? 'কেনাকাটার ট্রিপ মুছে ফেলা হয়েছে' : 'Trip record deleted',
      'info'
    );
  };

  const handleUpdatePurchaseTrip = (
    tripId: string,
    updates: {
      title?: string;
      initialCash?: number;
      marketLocation?: string;
      note?: string;
    }
  ) => {
    const updated = storageService.updatePurchaseTrip(tripId, updates);
    if (updated) {
      setPurchaseTrips(storageService.getPurchaseTrips());
      firebaseService.syncPurchaseTrip(updated);
      showToast(
        language === 'bn'
          ? `ট্রিপ ও ক্যাশ টাকা সফলভাবে সংশোধন করা হয়েছে (${settings.currencySymbol}${updated.initialCash})`
          : `Trip & cash updated successfully (${settings.currencySymbol}${updated.initialCash})`,
        'success'
      );
    }
  };

  const handleAddCashToTrip = (tripId: string, additionalCash: number) => {
    const updated = storageService.addCashToTrip(tripId, additionalCash);
    if (updated) {
      setPurchaseTrips(storageService.getPurchaseTrips());
      firebaseService.syncPurchaseTrip(updated);
      showToast(
        language === 'bn'
          ? `ক্যাশে আরো ${settings.currencySymbol}${additionalCash} যোগ হয়েছে! বর্তমান মোট ক্যাশ: ${settings.currencySymbol}${updated.initialCash}`
          : `Added ${settings.currencySymbol}${additionalCash} cash! Total cash: ${settings.currencySymbol}${updated.initialCash}`,
        'success'
      );
    }
  };

  const handleSyncTripToCashbook = (trip: PurchaseTrip) => {
    if (trip.totalSpent <= 0) {
      showToast(
        language === 'bn'
          ? 'কোনো খরচ না থাকায় ক্যাশবুকে যোগ করার প্রয়োজন নেই'
          : 'No expenses to sync',
        'info'
      );
      return;
    }
    const entry = storageService.addCashEntry(
      'Expense',
      trip.totalSpent,
      `দোকানের মাল কেনা: ${trip.title}${trip.marketLocation ? ` (${trip.marketLocation})` : ''} [সাথে নেওয়া: ${settings.currencySymbol}${trip.initialCash}, অবশিষ্ট: ${settings.currencySymbol}${trip.remainingCash}]`
    );
    storageService.setTripSyncedCashEntry(trip.id, entry.id);
    setCashEntries(storageService.getCashEntries());
    setPurchaseTrips(storageService.getPurchaseTrips());
    showToast(
      language === 'bn'
        ? `ক্যাশবুকে ${settings.currencySymbol}${trip.totalSpent.toFixed(2)} খরচ হিসেবে যোগ করা হয়েছে!`
        : `Recorded ${settings.currencySymbol}${trip.totalSpent.toFixed(2)} as Cashbook Expense!`,
      'success'
    );
  };

  const handleSavePurchaseNote = (input: {
    id?: string;
    title: string;
    quantityNote?: string;
    note?: string;
    priority?: 'urgent' | 'normal';
    status?: 'pending' | 'bought';
  }) => {
    const saved = storageService.savePurchaseNote(input);
    setPurchaseNotes(storageService.getPurchaseNotes());
    void firebaseService.syncPurchaseNote(saved, activeStoreOwnerKey, activeStoreOwnerKey);
    showToast(
      input.id
        ? language === 'bn'
          ? 'নোট আপডেট হয়েছে'
          : 'Note updated'
        : language === 'bn'
        ? 'নতুন নোট সেভ হয়েছে'
        : 'Purchase note saved',
      'success'
    );
  };

  const handleTogglePurchaseNote = (noteId: string) => {
    const updated = storageService.togglePurchaseNoteStatus(noteId);
    if (updated) {
      setPurchaseNotes(storageService.getPurchaseNotes());
      void firebaseService.syncPurchaseNote(updated, activeStoreOwnerKey, activeStoreOwnerKey);
    }
  };

  const handleDeletePurchaseNote = (noteId: string) => {
    storageService.deletePurchaseNote(noteId);
    setPurchaseNotes(storageService.getPurchaseNotes());
    void firebaseService.softDeletePurchaseNote(noteId, activeStoreOwnerKey, userProfile.name || userProfile.email);
    showToast(language === 'bn' ? 'নোট মুছে ফেলা হয়েছে' : 'Note deleted', 'info');
  };

  // Sync screen orientation lock/unlock whenever setting changes
  useEffect(() => {
    applyScreenOrientation(settings.screenOrientation || 'auto');
  }, [settings.screenOrientation]);

  // Live viewport dimensions listener for CSS force-landscape stage fallback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let delayedTimer: number | undefined;
    const updateDims = () => {
      setViewportDims({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    const handleOrientationUpdate = () => {
      updateDims();
      window.clearTimeout(delayedTimer);
      delayedTimer = window.setTimeout(updateDims, 140);
    };
    window.addEventListener('resize', updateDims);
    window.addEventListener('orientationchange', handleOrientationUpdate);
    const screenOrientation = (window.screen as any)?.orientation;
    screenOrientation?.addEventListener?.('change', handleOrientationUpdate);
    return () => {
      window.clearTimeout(delayedTimer);
      window.removeEventListener('resize', updateDims);
      window.removeEventListener('orientationchange', handleOrientationUpdate);
      screenOrientation?.removeEventListener?.('change', handleOrientationUpdate);
    };
  }, []);

  // Settings Handlers
  const handleSaveSettings = (newSettings: ThermalPrinterSettings) => {
    storageService.saveSettings(newSettings);
    setSettings(newSettings);
    applyScreenOrientation(newSettings.screenOrientation || 'auto');

    // Strictly sync store settings/profile to Firebase Firestore
    const prof = storageService.getUserProfile();
    firebaseService.syncProfile(newSettings, undefined, undefined, prof.phone, prof.email);
  };

  const handleUpdateCashierName = (newCashierName: string) => {
    const cleanName = newCashierName.trim();
    if (userProfile.role === 'Staff') {
      const updatedProfile: UserProfile = {
        ...userProfile,
        name: cleanName || 'Counter Staff',
      };
      storageService.saveUserProfile(updatedProfile);
      setUserProfile(updatedProfile);
    } else {
      const updatedSettings: ThermalPrinterSettings = {
        ...settings,
        defaultCashierName: cleanName,
      };
      handleSaveSettings(updatedSettings);
    }
    showToast(
      language === 'bn'
        ? `ক্যাশিয়ারের নাম সেভ হয়েছে: ${cleanName || (userProfile.name || 'ডিফল্ট')}`
        : `Cashier name updated: ${cleanName || (userProfile.name || 'Default')}`,
      'success'
    );
  };

  const handleUpdatePaperWidth = (paperWidth: PaperWidth) => {
    const updated = { ...settings, paperWidth };
    storageService.saveSettings(updated);
    setSettings(updated);
  };

  const handleToggleLabelMode = (isLabelMode: boolean) => {
    const updated = { ...settings, isLabelMode };
    storageService.saveSettings(updated);
    setSettings(updated);
  };

  const handleToggleTotalOnlySlip = (isTotalOnlySlip: boolean) => {
    const updated = { ...settings, isTotalOnlySlip };
    storageService.saveSettings(updated);
    setSettings(updated);
    setReceiptInitialTotalOnly(isTotalOnlySlip);
  };

  // Product Stock Handlers
  const handleSaveProductStock = (data: {
    id?: string;
    name: string;
    price: number;
    purchasePrice?: number;
    stock?: number;
    addStockDelta?: number;
    unit?: string;
    category?: string;
    barcode?: string;
  }) => {
    const saved = storageService.addOrUpdateProduct(data);
    setProducts(storageService.getProducts());

    // Strictly sync product & barcode directly to Firebase Firestore
    firebaseService.syncProduct(saved);
    if (saved.barcode) {
      firebaseService.syncBarcode({
        id: `bc_${saved.id}`,
        barcode: saved.barcode,
        productName: saved.name,
        productId: saved.id,
        price: saved.price,
        purchasePrice: saved.purchasePrice,
        category: saved.category,
        unit: saved.unit,
      });
    }

    showToast(
      language === 'bn'
        ? `"${saved.name}" স্টকে সেভ হয়েছে (দর: ${settings.currencySymbol}${saved.price}, স্টক: ${saved.stock})`
        : `"${saved.name}" saved to stock (Price: ${settings.currencySymbol}${saved.price}, Stock: ${saved.stock})`,
      'success'
    );
  };

  // Batch Save Products from Purchase Bill Upload Modal
  const handleBatchSaveProducts = (
    items: Array<{
      id?: string;
      name: string;
      price: number;
      purchasePrice?: number;
      stock?: number;
      unit?: string;
      barcode?: string;
    }>,
    meta?: {
      recordExpenseInCashbook?: boolean;
      supplierName?: string;
      billNumber?: string;
      billDate?: string;
      billImage?: string;
    }
  ) => {
    let totalSpent = 0;

    items.forEach((item) => {
      const saved = storageService.addOrUpdateProduct({
        id: item.id,
        name: item.name,
        price: item.price,
        purchasePrice: item.purchasePrice,
        stock: item.stock || 0,
        unit: item.unit || 'Pcs',
        barcode: item.barcode,
      });

      if (item.purchasePrice && item.stock) {
        totalSpent += item.purchasePrice * item.stock;
      }

      // Sync to Firebase
      firebaseService.syncProduct(saved);
      if (saved.barcode) {
        firebaseService.syncBarcode({
          id: `bc_${saved.id}`,
          barcode: saved.barcode,
          productName: saved.name,
          productId: saved.id,
          price: saved.price,
          purchasePrice: saved.purchasePrice,
          category: saved.category,
          unit: saved.unit,
        });
      }
    });

    setProducts(storageService.getProducts());

    // Record expense in cashbook if requested
    if (meta?.recordExpenseInCashbook && totalSpent > 0) {
      const noteParts: string[] = ['মাল খরিদ (Purchase Bill)'];
      if (meta.supplierName) noteParts.push(`সাপ্লায়ার: ${meta.supplierName}`);
      if (meta.billNumber) noteParts.push(`বিল নং: ${meta.billNumber}`);
      noteParts.push(`(${items.length}টি আইটেম)`);

      const entry = storageService.addCashEntry('Expense', totalSpent, noteParts.join(' | '));
      const freshCash = storageService.getCashEntries();
      setCashEntries(freshCash);
      if (freshCash[0]) {
        firebaseService.syncCashEntry(freshCash[0]);
      }
    }

    showToast(
      language === 'bn'
        ? `✓ ${items.length}টি প্রোডাক্ট স্টকে যুক্ত ও বারকোড তৈরি সম্পন্ন হয়েছে!`
        : `✓ ${items.length} products added to inventory with barcodes generated!`,
      'success'
    );
  };

  const handleAdjustProductStock = (productId: string, delta: number) => {
    const updated = storageService.adjustProductStock(productId, delta);
    setProducts(storageService.getProducts());
    if (updated) {
      // Strictly sync to Firebase Firestore
      firebaseService.syncProduct(updated);
      showToast(
        language === 'bn'
          ? `"${updated.name}" এর বর্তমান স্টক: ${updated.stock}`
          : `"${updated.name}" stock updated to ${updated.stock}`,
        'info'
      );
    }
  };

  const handleDeleteProductStock = async (productId: string) => {
    // 1. Delete from local storage & record tombstone
    storageService.deleteProduct(productId);
    setProducts(storageService.getProducts());

    // 2. Hard delete directly from Firebase Firestore immediately
    await firebaseService.deleteProduct(productId);
    await firebaseService.deleteBarcode(`bc_${productId}`);

    showToast(
      language === 'bn' ? 'প্রোডাক্ট তালিকা থেকে মুছে ফেলা হয়েছে' : 'Product removed from stock',
      'info'
    );
  };

  const handleManualSync = async () => {
    const prof = storageService.getUserProfile();
    const syncId = prof.email || prof.phone;
    if (!syncId) return;
    try {
      showToast(
        language === 'bn'
          ? 'ক্লাউড থেকে ডেটা সিঙ্ক করা হচ্ছে...'
          : 'Syncing shop data across devices...',
        'info'
      );

      // 1. Upload current device data to Firebase Firestore first
      const targetSyncId = prof.email || prof.phone || '';
      await firebaseService.syncAllPOSData(
        {
          bills: storageService.getBills(),
          products: storageService.getProducts(),
          cashEntries: storageService.getCashEntries(),
          customerDues: storageService.getCustomerDues(),
          purchaseTrips: storageService.getPurchaseTrips(),
          settings: storageService.getSettings(),
          userProfile: prof
        },
        targetSyncId
      ).catch((fbErr) => console.warn('Firebase sync notice:', fbErr));

      // 2. Fetch and merge all data from Firebase Firestore
      const fbData = await firebaseService.restorePOSData(targetSyncId);
      if (fbData) {
        const deletedBills = storageService.getDeletedBillIds();
        const deletedProds = storageService.getDeletedProductIds();

        const localBills = storageService.getBills();
        const localProds = storageService.getProducts();

        // Merge without losing any bill
        const billMap = new Map<string, BillInvoice>();
        localBills.forEach((b) => billMap.set(b.id, b));
        (fbData.bills || []).forEach((b) => {
          if (!deletedBills.has(b.id) && !deletedBills.has(b.invoiceNo)) {
            billMap.set(b.id, b);
          }
        });
        const mergedBills = Array.from(billMap.values()).sort(
          (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
        );

        // Merge synced barcodes from Firestore
        if (fbData.barcodes && fbData.barcodes.length > 0) {
          storageService.saveSyncedBarcodes(fbData.barcodes as any);
        }

        // Merge products without losing any product or price updates
        const mergedProds = mergeStoreCatalog(localProds, fbData.products || [], deletedProds);

        storageService.saveBills(mergedBills);
        storageService.saveProducts(mergedProds);
        setBills(mergedBills);
        setProducts(mergedProds);

        if (fbData.cashEntries && fbData.cashEntries.length > 0) {
          storageService.saveCashEntries(fbData.cashEntries);
          setCashEntries(fbData.cashEntries);
        }
        if (fbData.customerDues && fbData.customerDues.length > 0) {
          storageService.saveCustomerDues(fbData.customerDues);
          setCustomerDues(fbData.customerDues);
        }
        if (fbData.purchaseTrips && fbData.purchaseTrips.length > 0) {
          storageService.savePurchaseTrips(fbData.purchaseTrips);
          setPurchaseTrips(fbData.purchaseTrips);
        }
        if (fbData.settings) {
          storageService.saveSettings(fbData.settings);
          setSettings(fbData.settings);
        }
        showToast(
          language === 'bn'
            ? `ফায়ারবেস ক্লাউড সিঙ্ক সফল! (${mergedBills.length}টি ইনভয়েস, ${mergedProds.length}টি প্রোডাক্ট)`
            : `Firebase Cloud Synced! (${mergedBills.length} Invoices, ${mergedProds.length} Products)`,
          'success'
        );
        return;
      }

      // 2. Upload current local data to server vault
      storageService.syncActiveAccountVault();

      // 3. Fetch latest merged canonical vault from server
      const norm = storageService.normalizeIdentifier(syncId);
      const res = await fetch(`/api/vault/${encodeURIComponent(norm)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.vault) {
          const serverVault = json.vault;
          storageService.applyServerVaultSilently(serverVault);
          const freshBills = storageService.getBills();
          const freshProds = storageService.getProducts();
          setBills(freshBills);
          setProducts(freshProds);
          if (Array.isArray(serverVault.cashEntries)) setCashEntries(storageService.getCashEntries());
          if (Array.isArray(serverVault.customerDues)) setCustomerDues(storageService.getCustomerDues());
          if (Array.isArray(serverVault.purchaseTrips)) setPurchaseTrips(storageService.getPurchaseTrips());
          if (serverVault.settings) setSettings(serverVault.settings);
          showToast(
            language === 'bn'
              ? `সিঙ্ক সফল! (${freshBills.length}টি ইনভয়েস, ${freshProds.length}টি প্রোডাক্ট)`
              : `Synced! (${freshBills.length} Invoices, ${freshProds.length} Products)`,
            'success'
          );
        }
      }
    } catch {
      showToast(
        language === 'bn'
          ? 'সিঙ্ক ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ চেক করুন।'
          : 'Sync failed. Please check internet connection.',
        'error'
      );
    }
  };

  const isForceLandscapeRotated =
    settings.screenOrientation === 'landscape' &&
    viewportDims.height > viewportDims.width;
  const landscapeAngle = settings.landscapeRotationAngle ?? 90;

  const isStaffUser = userProfile.role === 'Staff';
  const swipeableTabs: { id: ActiveTab; labelBn: string; labelEn: string }[] = [
    { id: 'billing', labelBn: 'বিলিং', labelEn: 'Billing' },
    { id: 'due', labelBn: 'বাকি খাতা', labelEn: 'Dues' },
    ...((isStaffUser && !userProfile.permissions?.canViewProfit)
      ? []
      : [{ id: 'cashbook' as ActiveTab, labelBn: 'ডেবুক', labelEn: 'Daybook' }]),
    { id: 'invoices', labelBn: 'ইনভয়েস', labelEn: 'Invoices' },
    ...(isStaffUser
      ? []
      : [{ id: 'purchases' as ActiveTab, labelBn: 'কেনাকাটা', labelEn: 'Purchases' }]),
    { id: 'barcode', labelBn: 'পণ্য ও বারকোড', labelEn: 'Products' },
    ...(isStaffUser
      ? []
      : [{ id: 'staff' as ActiveTab, labelBn: 'স্টাফ', labelEn: 'Staff' }]),
  ];

  const isInvoiceOverlayOpen = Boolean(receiptBill) || Boolean(editingBill);

  const captureInvoicesScrollPosition = () => {
    if (typeof window === 'undefined' || activeTab !== 'invoices') return;
    invoicesScrollPosRef.current = {
      windowY: window.scrollY || window.pageYOffset || 0,
      stageTop: scrollStageRef.current?.scrollTop || 0,
    };
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeTab !== 'invoices' || isInvoiceOverlayOpen) return;

    const handleTrackInvoicesScroll = () => {
      if (isRestoringInvoicesScrollRef.current) return;
      invoicesScrollPosRef.current = {
        windowY: window.scrollY || window.pageYOffset || 0,
        stageTop: scrollStageRef.current?.scrollTop || 0,
      };
    };

    const stageEl = scrollStageRef.current;
    window.addEventListener('scroll', handleTrackInvoicesScroll, { passive: true });
    stageEl?.addEventListener('scroll', handleTrackInvoicesScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleTrackInvoicesScroll);
      stageEl?.removeEventListener('scroll', handleTrackInvoicesScroll);
    };
  }, [activeTab, isInvoiceOverlayOpen, isForceLandscapeRotated]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeTab !== 'invoices') {
      wasInvoiceOverlayOpenRef.current = false;
      return;
    }

    if (isInvoiceOverlayOpen) {
      wasInvoiceOverlayOpenRef.current = true;
      return;
    }

    if (wasInvoiceOverlayOpenRef.current) {
      wasInvoiceOverlayOpenRef.current = false;
      const saved = invoicesScrollPosRef.current;
      isRestoringInvoicesScrollRef.current = true;

      const applyRestore = () => {
        if (scrollStageRef.current && Math.abs(scrollStageRef.current.scrollTop - saved.stageTop) > 1) {
          scrollStageRef.current.scrollTop = saved.stageTop;
        }
        if (Math.abs((window.scrollY || 0) - saved.windowY) > 1) {
          window.scrollTo({ top: saved.windowY, behavior: 'auto' });
        }
      };

      applyRestore();
      const rafId = window.requestAnimationFrame(applyRestore);
      const t1 = window.setTimeout(applyRestore, 40);
      const t2 = window.setTimeout(applyRestore, 120);
      const t3 = window.setTimeout(() => {
        applyRestore();
        isRestoringInvoicesScrollRef.current = false;
      }, 220);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
        isRestoringInvoicesScrollRef.current = false;
      };
    }
  }, [activeTab, isInvoiceOverlayOpen]);

  const isAnyModalOpen =
    isProductStockOpen ||
    isLoginModalOpen ||
    isResetPasswordOpen ||
    isAppLocked ||
    isOnboardingOpen ||
    isCalculatorOpen ||
    isDataSaverOpen ||
    isBluetoothHelpOpen ||
    Boolean(receiptBill) ||
    Boolean(editingBill) ||
    isSettingsOpen ||
    isSuperAdminOpen ||
    isRecycleBinOpen ||
    isPurchaseBillUploadOpen ||
    isExitConfirmOpen;

  const mapTouchDelta = (dx: number, dy: number) => {
    if (!isForceLandscapeRotated) return { visualDx: dx, visualDy: dy };
    if (landscapeAngle === -90) return { visualDx: -dy, visualDy: dx };
    return { visualDx: dy, visualDy: -dx };
  };

  const handleMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    const isSwipeEnabled =
      settings.enableSwipeNavigation === true &&
      typeof window !== 'undefined' &&
      localStorage.getItem('simple_pos_swipe_explicit_on_v1') === 'true';
    if (!isSwipeEnabled || isAnyModalOpen || e.touches.length !== 1) {
      swipeTouchRef.current = null;
      return;
    }

    let node = e.target as HTMLElement | null;
    while (node && node !== e.currentTarget) {
      const tag = node.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        node.isContentEditable ||
        node.dataset.noTabSwipe === 'true'
      ) {
        swipeTouchRef.current = null;
        return;
      }
      if (typeof window !== 'undefined') {
        const overflowX = window.getComputedStyle(node).overflowX;
        if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 4) {
          swipeTouchRef.current = null;
          return;
        }
      }
      node = node.parentElement;
    }

    const touch = e.touches[0];
    swipeTouchRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      startTime: Date.now(),
      lockedAxis: null,
    };
  };

  const handleMainTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const tracker = swipeTouchRef.current;
    if (!tracker || !tracker.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    tracker.lastX = touch.clientX;
    tracker.lastY = touch.clientY;

    const { visualDx, visualDy } = mapTouchDelta(
      touch.clientX - tracker.startX,
      touch.clientY - tracker.startY
    );

    if (tracker.lockedAxis === 'y') return;

    if (tracker.lockedAxis === null) {
      if (Math.abs(visualDy) > 16 && Math.abs(visualDy) > Math.abs(visualDx) * 1.15) {
        tracker.lockedAxis = 'y';
        setSwipeDrag(null);
        return;
      }
      if (Math.abs(visualDx) > 18 && Math.abs(visualDx) > Math.abs(visualDy) * 1.35) {
        tracker.lockedAxis = 'x';
      } else {
        return;
      }
    }

    const currentIdx = swipeableTabs.findIndex((t) => t.id === activeTab);
    if (currentIdx === -1) return;

    const direction: 'next' | 'prev' = visualDx < 0 ? 'next' : 'prev';
    const targetIdx = direction === 'next' ? currentIdx + 1 : currentIdx - 1;
    const targetTab = swipeableTabs[targetIdx];

    if (!targetTab) {
      // Gentle rubber-band feedback at edges
      setSwipeDrag({
        offsetX: Math.max(-22, Math.min(22, visualDx * 0.15)),
        targetLabel: '',
        direction,
        ready: false,
      });
      return;
    }

    const clampedOffset = Math.max(-72, Math.min(72, visualDx * 0.42));
    const ready = Math.abs(visualDx) >= 62;
    setSwipeDrag({
      offsetX: clampedOffset,
      targetLabel: language === 'bn' ? targetTab.labelBn : targetTab.labelEn,
      direction,
      ready,
    });
  };

  const handleMainTouchEnd = () => {
    const tracker = swipeTouchRef.current;
    swipeTouchRef.current = null;

    if (!tracker || !tracker.active || tracker.lockedAxis !== 'x') {
      setSwipeDrag(null);
      return;
    }

    const { visualDx, visualDy } = mapTouchDelta(
      tracker.lastX - tracker.startX,
      tracker.lastY - tracker.startY
    );
    const elapsed = Math.max(1, Date.now() - tracker.startTime);
    const velocity = Math.abs(visualDx) / elapsed;

    const shouldSwitch =
      (Math.abs(visualDx) >= 62 || (velocity >= 0.42 && Math.abs(visualDx) >= 36)) &&
      Math.abs(visualDx) > Math.abs(visualDy) * 1.25;

    setSwipeDrag(null);

    if (!shouldSwitch) return;

    const currentIdx = swipeableTabs.findIndex((t) => t.id === activeTab);
    if (currentIdx === -1) return;

    const nextIdx = visualDx < 0 ? currentIdx + 1 : currentIdx - 1;
    const targetTab = swipeableTabs[nextIdx];
    if (!targetTab) return;

    if (targetTab.id === 'billing') {
      setProducts(storageService.getProducts());
    }
    setTabSlideAnim(visualDx < 0 ? 'right' : 'left');
    setActiveTab(targetTab.id);

    if (scrollStageRef.current && isForceLandscapeRotated) {
      scrollStageRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (typeof window !== 'undefined' && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    window.setTimeout(() => {
      setTabSlideAnim(null);
    }, 230);
  };

  return (
    <div
      data-force-rotated={isForceLandscapeRotated ? 'true' : undefined}
      className={
        isForceLandscapeRotated
          ? 'fixed top-1/2 left-1/2 bg-stone-100/70 text-stone-900 flex flex-col font-sans overflow-hidden'
          : 'min-h-screen bg-stone-100/70 text-stone-900 flex flex-col font-sans'
      }
      style={
        isForceLandscapeRotated
          ? {
              width: `${viewportDims.height}px`,
              height: `${viewportDims.width}px`,
              transform: `translate(-50%, -50%) rotate(${landscapeAngle}deg)`,
              transformOrigin: 'center center',
            }
          : undefined
      }
    >
      <div
        ref={scrollStageRef}
        className={
          isForceLandscapeRotated
            ? 'flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden'
            : 'flex-1 flex flex-col'
        }
      >
        {/* Google Sheets / Workspace Top Header & Sub-header */}
        <Header
        settings={settings}
        bluetoothStatus={bluetoothStatus}
        onConnectBluetooth={handleConnectBluetooth}
        onDisconnectBluetooth={handleDisconnectBluetooth}
        onTestPrint={handleTestPrint}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onUpdateSettings={handleSaveSettings}
        onUpdateCashierName={handleUpdateCashierName}
        userProfile={userProfile}
        onOpenLogin={handleOpenOwnerLogin}
        onOpenStaffLogin={handleOpenStaffLogin}
        language={language}
        onToggleLanguage={handleToggleLanguage}
        onSelectLanguage={handleSelectLanguage}
        onOpenCalculator={() => setIsCalculatorOpen(true)}
        onLockApp={handleLockApp}
        onManualSync={handleManualSync}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'billing') {
            setProducts(storageService.getProducts());
          }
          setActiveTab(tab);
        }}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        sortOption={sortOption}
        onSortChange={setSortOption}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        totalInvoicesCount={bills.length}
        totalProductsCount={products.length}
        totalStockSaleValue={totalStockSaleValue}
        onOpenProductStock={() => setIsProductStockOpen(true)}
        onOpenStockReport={() => setIsStockReportOpen(true)}
        onOpenMonthlyReport={
          userProfile.role !== 'Staff' || Boolean(userProfile.permissions?.canViewProfit)
            ? () => {
                setMonthlyReportInitialMonth(undefined);
                setIsMonthlyReportOpen(true);
              }
            : undefined
        }
        networkStatus={networkStatus}
        onOpenDataSaver={() => setIsDataSaverOpen(true)}
        onOpenBluetoothHelp={() => setIsBluetoothHelpOpen(true)}
        onOpenSuperAdmin={() => setIsSuperAdminOpen(true)}
        onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
        onOpenShiftRegister={() => setIsShiftRegisterOpen(true)}
        onOpenReturnExchange={() => {
          setReturnTargetBillId(undefined);
          setIsReturnExchangeOpen(true);
        }}
        onOpenLoyaltyDirectory={() => setIsLoyaltyDirectoryOpen(true)}
      />

      {/* Active Staff Mode Reassurance Bar */}
      {userProfile.role === 'Staff' && (
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white px-4 py-2 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-bold">
              {language === 'bn' ? '👤 স্টাফ অ্যাকাউন্ট:' : '👤 Staff Mode:'}{' '}
              <span className="font-black text-blue-200">{userProfile.name}</span>
            </span>
            <span className="hidden sm:inline text-blue-200/80">|</span>
            <span className="hidden sm:inline text-[11px] text-blue-100">
              {language === 'bn'
                ? `দোকান: ${settings.storeName || 'Classic Fashion'} (সব কাজ মেইন অ্যাকাউন্টে জমা হচ্ছে)`
                : `Store: ${settings.storeName || 'Classic Fashion'} (All work saving to main account)`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLogoutUser}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] cursor-pointer transition-colors"
            >
              {language === 'bn' ? 'লগআউট' : 'Logout'}
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace (Supports horizontal finger swipe between tabs) */}
      <main
        onTouchStart={handleMainTouchStart}
        onTouchMove={handleMainTouchMove}
        onTouchEnd={handleMainTouchEnd}
        onTouchCancel={handleMainTouchEnd}
        className={`flex-1 pb-28 sm:pb-32 relative ${swipeDrag ? 'overflow-x-hidden' : ''}`}
      >
        {/* Live Swipe Target Indicator Pill */}
        {swipeDrag && swipeDrag.targetLabel && (
          <div
            className={`fixed top-1/2 -translate-y-1/2 z-40 pointer-events-none px-3.5 py-2 rounded-full text-xs font-black shadow-xl border flex items-center gap-1.5 transition-transform duration-100 ${
              swipeDrag.direction === 'next' ? 'right-3' : 'left-3'
            } ${
              swipeDrag.ready
                ? 'bg-blue-600 text-white border-blue-500 scale-105'
                : 'bg-white/95 text-stone-800 border-stone-200 scale-95'
            }`}
          >
            {swipeDrag.direction === 'prev' && <span>←</span>}
            <span>{swipeDrag.targetLabel}</span>
            {swipeDrag.direction === 'next' && <span>→</span>}
          </div>
        )}

        <div
          key={activeTab}
          className={
            tabSlideAnim === 'right'
              ? 'tab-slide-in-right'
              : tabSlideAnim === 'left'
              ? 'tab-slide-in-left'
              : undefined
          }
          style={
            swipeDrag
              ? {
                  transform: `translateX(${swipeDrag.offsetX}px)`,
                  opacity: swipeDrag.ready ? 0.9 : 0.96,
                }
              : undefined
          }
        >
        {activeTab === 'billing' && (
          <BillingTab
            billItems={billItems}
            setBillItems={setBillItems}
            settings={settings}
            bluetoothStatus={bluetoothStatus}
            isPrinting={isPrintingBill}
            onPrintBill={handlePrintBill}
            onClearBill={handleClearBill}
            language={language}
            onOpenCalculator={() => setIsCalculatorOpen(true)}
            products={products}
            onOpenProductStock={() => setIsProductStockOpen(true)}
            totalInvoicesCount={bills.length}
            onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
            userProfile={userProfile}
            onUpdateCashierName={handleUpdateCashierName}
            onOpenStaffLogin={() => {
              setLoginModalInitialTab('staff_login');
              setIsLoginModalOpen(true);
            }}
            onQuickSaveProduct={(data) => {
              const saved = storageService.addOrUpdateProduct(data);
              setProducts(storageService.getProducts());
              if (saved) {
                firebaseService.syncProduct(saved);
                if (saved.barcode) {
                  firebaseService.syncBarcode({
                    id: `bc_${saved.id}`,
                    barcode: saved.barcode,
                    productName: saved.name,
                    productId: saved.id,
                    price: saved.price,
                    purchasePrice: saved.purchasePrice,
                    category: saved.category,
                    unit: saved.unit,
                  });
                }
              }
            }}
            onOpenShiftRegister={() => setIsShiftRegisterOpen(true)}
            onOpenReturnExchange={(b) => {
              setReturnTargetBillId(b?.id);
              setIsReturnExchangeOpen(true);
            }}
            onOpenLoyaltyDirectory={() => setIsLoyaltyDirectoryOpen(true)}
            activeShift={activeShiftSession}
          />
        )}

        {activeTab === 'invoices' && (
          <InvoicesTab
            bills={bills}
            settings={settings}
            language={language}
            onViewReceipt={(bill) => {
              captureInvoicesScrollPosition();
              setReceiptInitialTotalOnly(Boolean(settings.isTotalOnlySlip));
              setReceiptBill(bill);
            }}
            onDeleteBill={handleDeleteBill}
            onUpdateBill={handleUpdateBill}
            onEditBill={(bill) => {
              captureInvoicesScrollPosition();
              setEditingBill(bill);
            }}
            onLoadIntoBilling={(bill) => {
              setBillItems(bill.items);
              setActiveTab('billing');
              showToast(
                language === 'bn'
                  ? 'আইটেমগুলো বিলিং কাউন্টারে লোড করা হয়েছে'
                  : 'Items loaded into billing counter',
                'info'
              );
            }}
            externalSearchTerm={searchTerm}
            viewMode={viewMode}
            sortOption={sortOption}
            onNavigateToBilling={() => setActiveTab('billing')}
            userProfile={userProfile}
            onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
            onSyncInvoices={handleManualSyncInvoices}
            isSyncing={isSyncingInvoices}
            onOpenMonthlyReport={
              userProfile.role !== 'Staff' || Boolean(userProfile.permissions?.canViewProfit)
                ? (monthStr?: string) => {
                    setMonthlyReportInitialMonth(monthStr);
                    setIsMonthlyReportOpen(true);
                  }
                : undefined
            }
            onOpenReturnExchange={(bill) => {
              setReturnTargetBillId(bill.id);
              setIsReturnExchangeOpen(true);
            }}
          />
        )}

        {activeTab === 'cashbook' &&
          (userProfile.role === 'Staff' && !userProfile.permissions?.canViewProfit ? (
            <div className="max-w-md mx-auto p-8 text-center space-y-3 mt-12 bg-white rounded-3xl border border-stone-200 shadow-sm mx-4 sm:mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h3 className="font-black text-stone-900 text-base">
                {language === 'bn' ? 'অ্যাক্সেস সংরক্ষিত' : 'Access Restricted'}
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                {language === 'bn'
                  ? 'নিট লাভ ও ডেবুক দেখার অনুমতি শুধুমাত্র দোকান মালিকের অ্যাকাউন্টের জন্য নির্ধারিত।'
                  : 'Daily cashbook & net profit summary is restricted to the store owner.'}
              </p>
            </div>
          ) : (
            <CashbookTab
              entries={cashEntries}
              bills={bills}
              products={products}
              settings={settings}
              language={language}
              onAddEntry={handleAddCashEntry}
              onDeleteEntry={handleDeleteCashEntry}
              onOpenStockReport={() => setIsStockReportOpen(true)}
              onOpenMonthlyReport={(monthStr?: string) => {
                setMonthlyReportInitialMonth(monthStr);
                setIsMonthlyReportOpen(true);
              }}
            />
          ))}

        {activeTab === 'due' && (
          <CustomerDueTab
            dues={customerDues}
            settings={settings}
            language={language}
            onAddOrUpdateDue={handleAddOrUpdateDue}
            onRecordPayment={handleRecordCustomerPayment}
            onDeleteDue={handleDeleteCustomerDue}
            onPrintDueSlip={(bill) => {
              setReceiptInitialTotalOnly(Boolean(settings.isTotalOnlySlip));
              setReceiptBill(bill);
            }}
            onBatchImportDues={handleBatchImportDues}
            onUpdateCustomerDue={handleUpdateCustomerDue}
            onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
          />
        )}

        {activeTab === 'purchases' &&
          (userProfile.role === 'Staff' ? (
            <div className="max-w-md mx-auto p-8 text-center space-y-3 mt-12 bg-white rounded-3xl border border-stone-200 shadow-sm mx-4 sm:mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h3 className="font-black text-stone-900 text-base">
                {language === 'bn' ? 'অ্যাক্সেস সংরক্ষিত' : 'Access Restricted'}
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                {language === 'bn'
                  ? 'পাইকারি কেনাকাটা ও ট্রিপ হিসাব শুধুমাত্র দোকান মালিকের জন্য নির্ধারিত।'
                  : 'Wholesale purchases and purchase trips are restricted to the store owner.'}
              </p>
            </div>
          ) : (
            <PurchaseTripTab
              trips={purchaseTrips}
              purchaseNotes={purchaseNotes}
              settings={settings}
              language={language}
              onOpenCalculator={() => setIsCalculatorOpen(true)}
              onCreateTrip={handleCreatePurchaseTrip}
              onUpdateTrip={handleUpdatePurchaseTrip}
              onAddCashToTrip={handleAddCashToTrip}
              onAddExpense={handleAddTripExpense}
              onDeleteExpense={handleDeleteTripExpense}
              onUpdateTripStatus={handleUpdateTripStatus}
              onDeleteTrip={handleDeletePurchaseTrip}
              onSyncTripToCashbook={handleSyncTripToCashbook}
              onSavePurchaseNote={handleSavePurchaseNote}
              onTogglePurchaseNote={handleTogglePurchaseNote}
              onDeletePurchaseNote={handleDeletePurchaseNote}
              onPrintTripSlip={(bill) => {
                setReceiptInitialTotalOnly(Boolean(settings.isTotalOnlySlip));
                setReceiptBill(bill);
              }}
              onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
              onOpenPurchaseBillUpload={() => setIsPurchaseBillUploadOpen(true)}
            />
          ))}

        {activeTab === 'barcode' && (
          <BarcodeTagStudioTab
            settings={settings}
            language={language}
            bills={bills}
            products={products}
            selectedProduct={barcodeTargetProduct}
            onOpenProductStock={() => setIsProductStockOpen(true)}
            onOpenStockReport={() => setIsStockReportOpen(true)}
            onSaveProduct={(savedProd) => {
              const fresh = storageService.getProducts();
              setProducts(fresh);
              if (savedProd) {
                setBarcodeTargetProduct(savedProd);

                // Strictly sync to Firebase Barcode collection and Product collection
                firebaseService.syncProduct(savedProd);
                if (savedProd.barcode) {
                  firebaseService.syncBarcode({
                    id: `bc_${savedProd.id}`,
                    barcode: savedProd.barcode,
                    productName: savedProd.name,
                    productId: savedProd.id,
                    price: savedProd.price,
                    purchasePrice: savedProd.purchasePrice,
                    category: savedProd.category,
                    unit: savedProd.unit,
                  });
                }
              }
            }}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'staff' &&
          (!userProfile.isLoggedIn ? (
            <div className="max-w-md mx-auto p-8 text-center space-y-4 mt-12 bg-white rounded-3xl border border-stone-200 shadow-sm mx-4 sm:mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h3 className="font-black text-stone-900 text-base">
                {language === 'bn' ? 'দোকান মালিকের লগইন প্রয়োজন' : 'Owner Login Required'}
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                {language === 'bn'
                  ? 'স্টাফদের আইডি, পাসওয়ার্ড ও বেতন সংক্রান্ত গোপনীয় তথ্য দেখতে এবং পরিচালনা করতে অনুগ্রহ করে দোকান মালিক হিসেবে লগইন করুন।'
                  : 'Please log in as Store Owner to manage staff members and salaries.'}
              </p>
              <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
                <button
                  type="button"
                  onClick={handleOpenOwnerLogin}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm cursor-pointer"
                >
                  {language === 'bn' ? '🔑 দোকান মালিক লগইন' : 'Owner Login'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenStaffLogin}
                  className="px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs border border-indigo-200 cursor-pointer"
                >
                  {language === 'bn' ? '👤 স্টাফ লগইন' : 'Staff Login'}
                </button>
              </div>
            </div>
          ) : userProfile.role === 'Staff' ? (
            <div className="max-w-md mx-auto p-8 text-center space-y-3 mt-12 bg-white rounded-3xl border border-stone-200 shadow-sm mx-4 sm:mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h3 className="font-black text-stone-900 text-base">
                {language === 'bn' ? 'অ্যাক্সেস সংরক্ষিত' : 'Access Restricted'}
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                {language === 'bn'
                  ? 'স্টাফ ম্যানেজমেন্ট ও বেতন হিস্ট্রি শুধুমাত্র দোকান মালিকের জন্য নির্ধারিত।'
                  : 'Staff management is restricted to the store owner.'}
              </p>
            </div>
          ) : (
            <StaffManagementTab
              language={language}
              onShowToast={showToast}
              printerSettings={settings}
              bluetoothDevice={bluetoothStatus}
            />
          ))}
        </div>
      </main>
      </div>

      {/* Fixed Bottom Navigation Bar (Vyapar style - Tabs only) */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        cartCount={billItems.length}
        invoicesCount={bills.length}
        purchasesCount={purchaseTrips.filter((t) => t.status === 'active').length}
        duesCount={customerDues.filter((c) => (c.dueAmount || 0) > 0).length}
        language={language}
        userProfile={userProfile}
      />

      {/* User Login & Profile Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        userProfile={userProfile}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onLogin={handleLoginUser}
        onRegister={handleRegisterUser}
        onLogout={handleLogoutUser}
        onUpdateSecurity={handleUpdateSecurity}
        onLockApp={handleLockApp}
        language={language}
        onSelectLanguage={handleSelectLanguage}
        onOpenForgotPassword={(email) => {
          setResetPasswordEmail(email || '');
          setResetPasswordMode('request_link');
          setIsResetPasswordOpen(true);
        }}
        onOpenStaffManagement={() => setActiveTab('staff')}
        onSkip={handleSkipOnboarding}
        initialTab={loginModalInitialTab}
      />

      {/* App Lock Screen (4-Digit PIN Security Vault) */}
      <AppLockScreen
        isLocked={isAppLocked}
        onUnlock={handleUnlockApp}
        userProfile={userProfile}
        settings={settings}
        language={language}
        onResetPin={handleResetPin}
      />

      {/* Thermal Receipt Print & Preview Dialog */}
      {receiptBill && (
        <PrintReceiptModal
          bill={receiptBill}
          onClose={() => {
            setAutoPrintReceipt(false);
            setReceiptBill(null);
          }}
          settings={settings}
          bluetoothStatus={bluetoothStatus}
          onConnectBluetooth={handleConnectBluetooth}
          onUpdatePaperWidth={handleUpdatePaperWidth}
          onToggleLabelMode={handleToggleLabelMode}
          onToggleTotalOnlySlip={handleToggleTotalOnlySlip}
          initialTotalOnlySlip={receiptInitialTotalOnly}
          onUpdateSettings={(updated) => setSettings(updated)}
          onEditBill={(bill) => {
            setAutoPrintReceipt(false);
            setReceiptBill(null);
            setEditingBill(bill);
          }}
          onDeleteBill={(id) => {
            setAutoPrintReceipt(false);
            handleDeleteBill(id);
            setReceiptBill(null);
          }}
          language={language}
          autoPrint={autoPrintReceipt}
          onAutoPrintComplete={() => setAutoPrintReceipt(false)}
        />
      )}

      {/* Global Edit Invoice Modal */}
      {editingBill && (
        <EditInvoiceModal
          bill={editingBill}
          isOpen={Boolean(editingBill)}
          settings={settings}
          language={language}
          onClose={() => setEditingBill(null)}
          onSave={(updated) => {
            handleUpdateBill(updated);
            setEditingBill(null);
          }}
          onDelete={(id) => {
            handleDeleteBill(id);
            setEditingBill(null);
          }}
          onLoadInBilling={(bill) => {
            setBillItems(bill.items);
            setActiveTab('billing');
            setEditingBill(null);
            showToast(
              language === 'bn'
                ? 'আইটেমগুলো বিলিং কাউন্টারে লোড করা হয়েছে'
                : 'Items loaded into billing counter',
              'info'
            );
          }}
        />
      )}

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onUpdateCashierName={handleUpdateCashierName}
        bluetoothStatus={bluetoothStatus}
        onConnectBluetooth={handleConnectBluetooth}
        onDisconnectBluetooth={handleDisconnectBluetooth}
        onTestPrint={handleTestPrint}
        onOpenBluetoothHelp={() => setIsBluetoothHelpOpen(true)}
        language={language}
        onOpenSuperAdmin={() => setIsSuperAdminOpen(true)}
        onOpenStaffManagement={() => setActiveTab('staff')}
        onDataRestored={() => {
          setBills(storageService.getBills());
          setCashEntries(storageService.getCashEntries());
          setCustomerDues(storageService.getCustomerDues());
          setProducts(storageService.getProducts());
          setSettings(storageService.getSettings());
          showToast(language === 'bn' ? 'ডাটা ব্যাকআপ সফলভাবে রিস্টোর হয়েছে!' : 'Data backup restored successfully!');
        }}
      />

      {/* Super Admin & Single-Click Data Recovery Modal */}
      <SuperAdminModal
        isOpen={isSuperAdminOpen}
        onClose={() => setIsSuperAdminOpen(false)}
        language={language}
        currentUserProfile={userProfile}
        onShowToast={(msg, type) => showToast(msg, type)}
        onRefreshLocalData={() => {
          setBills(storageService.getBills());
          setProducts(storageService.getProducts());
          setCustomerDues(storageService.getCustomerDues());
          setCashEntries(storageService.getCashEntries());
        }}
      />

      {/* Product Stock Manager Modal */}
      <ProductStockModal
        isOpen={isProductStockOpen}
        onClose={() => {
          setIsProductStockOpen(false);
          setEditingStockProduct(null);
        }}
        products={products}
        initialEditProduct={editingStockProduct}
        onSaveProduct={(data) => {
          handleSaveProductStock(data);
          setEditingStockProduct(null);
        }}
        onAdjustStock={handleAdjustProductStock}
        onDeleteProduct={handleDeleteProductStock}
        onSelectForBill={(prod, qty = 1) => {
          const newItem: BillItem = {
            id: 'item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
            name: prod.name,
            price: prod.price,
            qty,
            total: prod.price * qty,
            barcode: prod.barcode,
            productId: prod.id,
          };
          setBillItems((prev) => [...prev, newItem]);
          setActiveTab('billing');
          showToast(
            language === 'bn'
              ? `"${prod.name}" বিলে যোগ করা হয়েছে`
              : `"${prod.name}" added to bill`,
            'success'
          );
        }}
        onOpenBarcodeStudio={(prod) => {
          setBarcodeTargetProduct(prod);
          setActiveTab('barcode');
          showToast(
            language === 'bn'
              ? `"${prod.name}" (${prod.barcode}) বারকোড প্রিন্টের জন্য প্রস্তুত!`
              : `"${prod.name}" (${prod.barcode}) loaded in Barcode Studio!`,
            'info'
          );
        }}
        settings={settings}
        language={language}
        onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
        onOpenPurchaseBillUpload={() => setIsPurchaseBillUploadOpen(true)}
        onOpenStockReport={() => setIsStockReportOpen(true)}
      />

      {/* Stock Valuation Report Modal */}
      <StockReportModal
        isOpen={isStockReportOpen}
        onClose={() => setIsStockReportOpen(false)}
        products={products}
        settings={settings}
        language={language}
        userProfile={userProfile}
        onOpenProductStock={(productToEdit) => {
          setEditingStockProduct(productToEdit || null);
          setIsProductStockOpen(true);
        }}
      />

      {/* Monthly Business & Daybook Report Modal */}
      <MonthlyReportModal
        isOpen={isMonthlyReportOpen}
        onClose={() => setIsMonthlyReportOpen(false)}
        bills={bills}
        entries={cashEntries}
        purchaseTrips={purchaseTrips}
        settings={settings}
        language={language}
        userProfile={userProfile}
        initialMonth={monthlyReportInitialMonth}
      />

      {/* Cashier Shift & Cash Drawer Register Modal (Open / X-Report / Close Z-Report) */}
      <ShiftRegisterModal
        isOpen={isShiftRegisterOpen}
        onClose={() => setIsShiftRegisterOpen(false)}
        bills={bills}
        settings={settings}
        userProfile={userProfile}
        language={language}
        onShiftUpdated={(session) => {
          setActiveShiftSession(storageService.getActiveShift());
          firebaseService.syncShiftSession(session);
        }}
        onShowToast={showToast}
      />

      {/* Product Return / Size-Exchange & Credit Note Modal */}
      <ReturnExchangeModal
        isOpen={isReturnExchangeOpen}
        onClose={() => {
          setIsReturnExchangeOpen(false);
          setReturnTargetBillId(undefined);
        }}
        bills={bills}
        products={products}
        settings={settings}
        userProfile={userProfile}
        language={language}
        initialInvoiceId={returnTargetBillId}
        onProcessReturnExchange={handleProcessReturnExchange}
      />

      {/* Customer Loyalty & Membership CRM Directory Modal */}
      <LoyaltyDirectoryModal
        isOpen={isLoyaltyDirectoryOpen}
        onClose={() => setIsLoyaltyDirectoryOpen(false)}
        settings={settings}
        language={language}
        onSelectCustomerForBill={(customer) => {
          try {
            const raw = localStorage.getItem('simple_pos_billing_cart_draft_v1');
            const parsed = raw ? JSON.parse(raw) : {};
            localStorage.setItem(
              'simple_pos_billing_cart_draft_v1',
              JSON.stringify({
                ...parsed,
                customerName: customer.name,
                customerPhone: customer.phone,
                updatedAt: Date.now(),
              })
            );
          } catch {}
          setActiveTab('billing');
          window.dispatchEvent(
            new CustomEvent('pos:select-customer', {
              detail: { name: customer.name, phone: customer.phone },
            })
          );
          showToast(
            language === 'bn'
              ? `✓ লয়্যালটি মেম্বার "${customer.name}" (${customer.points} pts) সিলেক্ট করা হয়েছে`
              : `✓ Selected member "${customer.name}" (${customer.points} pts)`,
            'success'
          );
        }}
      />

      {/* Purchase Bill Upload & Automatic AI Product + Barcode Generator Modal */}
      {isPurchaseBillUploadOpen && (
        <PurchaseBillUploadModal
          isOpen={isPurchaseBillUploadOpen}
          onClose={() => setIsPurchaseBillUploadOpen(false)}
          onSaveProductsBatch={handleBatchSaveProducts}
          onOpenBarcodeStudioWithProducts={(items) => {
            if (items.length > 0) {
              const firstItem = items[0];
              const matched = products.find(
                (p) => (firstItem.barcode && p.barcode === firstItem.barcode) || p.name === firstItem.name
              );
              if (matched) {
                setBarcodeTargetProduct(matched);
              }
            }
            setActiveTab('barcode');
            showToast(
              language === 'bn'
                ? 'বারকোড স্টুডিও খোলা হয়েছে! স্টিকার প্রিন্ট করতে পারেন।'
                : 'Barcode Studio opened! Ready to print labels.',
              'info'
            );
          }}
          settings={settings}
          language={language}
          existingProducts={products}
        />
      )}

      {/* Bluetooth Setup & Troubleshooting Guide Modal */}
      <BluetoothHelpModal
        isOpen={isBluetoothHelpOpen}
        onClose={() => setIsBluetoothHelpOpen(false)}
        language={language}
        onSystemPrintFallback={() => {
          window.print();
        }}
      />

      {/* First-Time Onboarding & Multi-User Cloud Modal */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onSave={handleSaveOnboarding}
        onLoginExisting={handleLoginExisting}
        language={language}
        onSelectLanguage={handleSelectLanguage}
        onOpenForgotPassword={(email) => {
          setResetPasswordEmail(email || '');
          setResetPasswordMode('request_link');
          setIsResetPasswordOpen(true);
        }}
        onSkip={handleSkipOnboarding}
        onClose={handleSkipOnboarding}
        initialTab={onboardingInitialTab}
      />

      {/* Firebase Password Reset Modal (Standard Email link verification) */}
      <ResetPasswordModal
        isOpen={isResetPasswordOpen}
        onClose={() => setIsResetPasswordOpen(false)}
        language={language}
        prefilledEmail={resetPasswordEmail}
        onSwitchToLogin={(em) => {
          setIsResetPasswordOpen(false);
          setIsLoginModalOpen(true);
        }}
        onSuccess={(msg) => {
          try {
            const cleanPath = window.location.pathname.replace('/reset-password', '') || '/';
            window.history.replaceState(null, document.title, cleanPath);
          } catch (e) {
            console.warn('URL clean notice:', e);
          }
          setIsResetPasswordOpen(false);
          setIsLoginModalOpen(true);
          showToast(
            msg ||
              (language === 'bn'
                ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে! নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
                : 'Password updated successfully! Please log in with your new password.'),
            'success'
          );
        }}
      />

      {/* POS & Wholesale Quick Calculator Modal */}
      <CalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        settings={settings}
        language={language}
      />

      {/* Ultra Low-Data & Offline Engine Modal */}
      <DataSaverModal
        isOpen={isDataSaverOpen}
        onClose={() => setIsDataSaverOpen(false)}
        networkStatus={networkStatus}
        settings={settings}
        onUpdateSettings={handleSaveSettings}
        language={language}
        onShowToast={showToast}
      />

      {/* Recycle Bin Full-Screen Mobile Modal */}
      <RecycleBinModal
        isOpen={isRecycleBinOpen}
        onClose={() => setIsRecycleBinOpen(false)}
        language={language}
        currentUserProfile={userProfile}
        settings={settings}
        onUpdateSettings={handleSaveSettings}
        onItemRestored={() => {
          setBills(storageService.getBills());
          setProducts(storageService.getProducts());
          setCustomerDues(storageService.getCustomerDues());
          setCashEntries(storageService.getCashEntries());
          setPurchaseTrips(storageService.getPurchaseTrips());
          showToast(
            language === 'bn'
              ? 'আইটেমটি সফলভাবে রিস্টোর করা হয়েছে'
              : 'Item restored successfully',
            'success'
          );
        }}
      />

      {/* Khatabook / Vyapar style Floating Back Exit Pill */}
      <BackExitPill
        isVisible={isExitPillVisible}
        onDismiss={() => setIsExitPillVisible(false)}
        onOpenConfirm={() => {
          setIsExitPillVisible(false);
          setIsExitConfirmOpen(true);
        }}
        language={language}
        durationMs={3500}
      />

      {/* Native Mobile Exit Confirmation Bottom Sheet / Modal */}
      <ExitConfirmModal
        isOpen={isExitConfirmOpen}
        onClose={() => setIsExitConfirmOpen(false)}
        onConfirmExit={() => backHandler.forceExit()}
        language={language}
      />

      {/* Deep-Link Mobile Scanner Mode when opened via Tablet QR Code (?scanRoom=XXXXXX) */}
      {deepLinkScanRoom && (
        <RemoteScannerModal
          isOpen={Boolean(deepLinkScanRoom)}
          onClose={() => {
            setDeepLinkScanRoom('');
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('scanRoom');
              window.history.replaceState(null, document.title, url.pathname + url.search);
            } catch {}
          }}
          language={language}
          initialMode="mobile"
          initialMobileRoomCode={deepLinkScanRoom}
          tabletRoomCode={getOrCreateTabletRoomCode()}
          isTabletReceiverActive={false}
          tabletConnectionState="disconnected"
          tabletPresence={{ roomCode: deepLinkScanRoom, tabletCount: 0, mobileCount: 0 }}
          autoIncrementDuplicate={true}
          onToggleTabletReceiver={() => {}}
          onRegenerateRoomCode={() => {}}
          onToggleAutoIncrementDuplicate={() => {}}
          currencySymbol={settings.currencySymbol || 'Rs.'}
        />
      )}

      {/* Instant Notification Toast (Positioned above bottom nav bar) */}
      {toast && (
        <div
          id="ble-toast"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] sm:w-auto bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-stone-700 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <div className="flex items-center gap-2.5">
            {toast.type === 'success' ? (
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0 animate-pulse"></span>
            ) : toast.type === 'error' ? (
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400 shrink-0"></span>
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-blue-400 shrink-0"></span>
            )}
            <span className="text-xs sm:text-sm font-medium">{toast.message}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {toast.bill && (
              <button
                onClick={() => {
                  setReceiptBill(toast.bill!);
                  setToast(null);
                }}
                className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded-lg text-xs font-bold text-white transition-colors cursor-pointer"
              >
                {language === 'bn' ? 'রসিদ দেখুন' : language === 'hi' ? 'रसीद देखें' : 'View Slip'}
              </button>
            )}
            <button
              onClick={() => setToast(null)}
              className="text-stone-400 hover:text-white text-xs font-bold px-1.5 py-0.5 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Fallback QR Code Image Share Modal (Desktop / iframe when direct OS file share isn't available) */}
      <WhatsAppQrShareModal language={language} />
    </div>
  );
}
