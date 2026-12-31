import {
  BillInvoice,
  CashEntry,
  CustomerDue,
  DueType,
  ThermalPrinterSettings,
  SavedPrinterInfo,
  UserProfile,
  Language,
  PurchaseTrip,
  PurchaseExpenseItem,
  SavedAccountItem,
  BarcodeLabelConfig,
  ProductStockItem,
  StaffMember,
  AttendanceRecord,
  StaffSalaryCalculation,
  SoftDeletedItem,
  HeldBill,
  ShiftRegisterSession,
  LoyaltyCustomer,
  LoyaltyTier,
  PurchaseNoteItem,
} from '../types';
import { bengaliToEnglishDigits } from '../utils/barcodeUtils';

const STORAGE_KEYS = {
  BILLS: 'simple_pos_bills',
  CASHBOOK: 'simple_pos_cashbook',
  DUES: 'simple_pos_dues',
  SETTINGS: 'simple_pos_settings',
  SAVED_PRINTER: 'pos_saved_bluetooth_printer',
  PAIRED_PRINTERS: 'pos_paired_printers_list',
  USER: 'simple_pos_user',
  PURCHASES: 'simple_pos_purchase_trips',
  PRODUCTS: 'simple_pos_products_stock',
  LANG: 'simple_pos_language',
  STAFF: 'simple_pos_staff_members',
  ATTENDANCE: 'simple_pos_attendance_records',
  SYNCED_BARCODES: 'thermal_pos_synced_barcodes_v1',
  HELD_BILLS: 'simple_pos_held_bills_v1',
  SHIFTS: 'simple_pos_shift_sessions_v1',
  LOYALTY_CUSTOMERS: 'simple_pos_loyalty_customers_v1',
  PURCHASE_NOTES: 'simple_pos_purchase_notes_v1',
};

export interface SyncedBarcodeEntry {
  id: string;
  barcode: string;
  productName?: string;
  productId?: string;
  price: number;
  purchasePrice?: number;
  unit?: string;
  category?: string;
  ownerEmail?: string;
  storeId?: string;
  createdByEmail?: string;
  isDeleted?: boolean;
  updatedAt?: string | number;
}

const VAULT_KEYS = {
  ACCOUNTS_INDEX: 'simple_pos_accounts_index',
  ACCOUNT_PREFIX: 'simple_pos_vault_',
};

export interface AccountVaultData {
  identifier: string;
  email: string;
  phone: string;
  name: string;
  role: 'Owner' | 'Manager' | 'Cashier' | 'Staff' | 'Super Admin' | 'super_admin';
  pin: string;
  password?: string;
  isAppLockEnabled?: boolean;
  settings: ThermalPrinterSettings;
  bills: BillInvoice[];
  cashEntries: CashEntry[];
  customerDues: CustomerDue[];
  purchaseTrips: PurchaseTrip[];
  purchaseNotes?: PurchaseNoteItem[];
  products?: ProductStockItem[];
  staffMembers?: StaffMember[];
  lastActive: number;
}

const DEFAULT_USER: UserProfile = {
  email: '',
  name: '',
  phone: '',
  role: 'Guest' as any,
  pin: '',
  isAppLockEnabled: false,
  isLoggedIn: false,
  loginTime: Date.now(),
};

const DEFAULT_SETTINGS: ThermalPrinterSettings = {
  storeName: '',
  storePhone: '',
  storeAddress: '',
  signatoryName: '',
  defaultCashierName: '',
  upiId: '',
  paperWidth: '80mm',
  currencySymbol: 'Rs',
  currencyName: 'Rupees',
  hideCurrencySymbol: false,
  footerNote: '(Thank you! Visit again)',
  autoPrintOnCheckout: true,
  defaultInvoiceFormat: 'estimate',
  defaultPaymentMethod: 'estimate',
  isDataSaverEnabled: false,
  invoicePrefix: '',
  nextInvoiceNumber: 1,
  isLabelMode: false,
  autoCapitalizeItemNames: true,
  isTotalOnlySlip: false,
  tabletMode: 'auto',
  uiScale: 'normal',
  screenOrientation: 'auto',
  landscapeRotationAngle: 90,
  enableSwipeNavigation: false,
  autoOpenReceiptAfterBill: false,
  showPreviousBalanceOnBill: true,
  showInvoicesInDaybook: false,
  attachDuePaymentLinkAndQr: true,
  autoDeleteRecycleBin90Days: true,
  storeGstin: '',
  defaultGstRate: 5,
  defaultTaxType: 'intra',
  defaultIsGstInclusive: true,
  counterNumber: '',
  lowStockThreshold: 5,
  enableLoyaltyPoints: true,
  loyaltyEarnPerAmount: 100,
  loyaltyPointValue: 1,
};

class StorageService {
  constructor() {
    this.purgeLegacyDataOnce();
  }

  // Saved accounts strictly on this local device (never leak other stores' data)
  async fetchServerAccountsAsync(): Promise<SavedAccountItem[]> {
    return this.getSavedAccounts();
  }

  // Purge a specific account from client localStorage index, vaults, and active profile
  purgeAccountLocally(identifier: string): void {
    try {
      if (typeof window === 'undefined') return;
      const clean = (identifier || '').trim().toLowerCase();
      if (!clean) return;
      const norm = this.normalizeIdentifier(clean);

      // 1. Remove from accounts index
      const accounts = this.getSavedAccounts().filter(
        (a) =>
          this.normalizeIdentifier(a.email) !== norm &&
          this.normalizeIdentifier(a.identifier) !== norm &&
          this.normalizeIdentifier(a.phone) !== norm
      );
      localStorage.setItem(VAULT_KEYS.ACCOUNTS_INDEX, JSON.stringify(accounts));

      // 2. Remove vault data
      localStorage.removeItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${norm}`);
      localStorage.removeItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${clean}`);

      // 3. If active profile belongs to this identifier, reset profile
      const prof = this.getUserProfile();
      if (
        this.normalizeIdentifier(prof.email) === norm ||
        this.normalizeIdentifier(prof.phone) === norm
      ) {
        this.saveUserProfile({ ...DEFAULT_USER });
      }
    } catch {}
  }

  // Purge any legacy sample/demo invoices, daybook entries, dues, or trips so new users have a clean slate
  purgeLegacyDataOnce(): void {
    try {
      const PURGE_KEY = 'simple_pos_cleared_all_old_data_v5';
      if (typeof window !== 'undefined' && localStorage.getItem(PURGE_KEY) !== 'done') {
        localStorage.removeItem(STORAGE_KEYS.BILLS);
        localStorage.removeItem(STORAGE_KEYS.CASHBOOK);
        localStorage.removeItem(STORAGE_KEYS.DUES);
        localStorage.removeItem(STORAGE_KEYS.PURCHASES);

        // Also clean any cached vault data in localStorage
        const indexRaw = localStorage.getItem(VAULT_KEYS.ACCOUNTS_INDEX);
        if (indexRaw) {
          try {
            const list: SavedAccountItem[] = JSON.parse(indexRaw);
            for (const item of list) {
              const norm = this.normalizeIdentifier(item.identifier || item.phone || item.email);
              if (norm) {
                const k = `${VAULT_KEYS.ACCOUNT_PREFIX}${norm}`;
                const rawV = localStorage.getItem(k);
                if (rawV) {
                  try {
                    const parsed = JSON.parse(rawV);
                    parsed.bills = [];
                    parsed.cashEntries = [];
                    parsed.customerDues = [];
                    parsed.purchaseTrips = [];
                    localStorage.setItem(k, JSON.stringify(parsed));
                  } catch {}
                }
              }
            }
          } catch {}
        }
        localStorage.setItem(PURGE_KEY, 'done');
      }
    } catch (e) {
      console.warn('purgeLegacyDataOnce notice:', e);
    }
  }

  // --- SETTINGS ---
  getSettings(): ThermalPrinterSettings {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (!data) {
        return DEFAULT_SETTINGS;
      }
      const parsed = JSON.parse(data);
      // Only reset placeholder store name if empty
      if (parsed.storeName === 'MY SHOP / STORE NAME') {
        parsed.storeName = '';
      }
      // Migrate legacy 1001 default to starting sequence 1
      if (parsed.nextInvoiceNumber === 1001 || !parsed.nextInvoiceNumber) {
        parsed.nextInvoiceNumber = 1;
      }
      // Sanitize thermal footer note if it contains non-ASCII/Bengali or ??? that produces question marks
      if (
        parsed.footerNote &&
        (/[\u0980-\u09FF]/.test(parsed.footerNote) || parsed.footerNote.includes('?'))
      ) {
        parsed.footerNote = 'Thank you! Visit again.';
      }
      // Replace any rogue ? symbol with standard Rs.
      if (parsed.currencySymbol === '?' || parsed.currencySymbol === '₹') {
        parsed.currencySymbol = 'Rs.';
      }
      // Ensure 80mm roll wide receipt is actively selected by default as requested by user
      if (localStorage.getItem('simple_pos_paper_migrated_80mm_v3') !== 'done') {
        parsed.paperWidth = '80mm';
        try {
          localStorage.setItem('simple_pos_paper_migrated_80mm_v3', 'done');
          localStorage.setItem(
            STORAGE_KEYS.SETTINGS,
            JSON.stringify({ ...DEFAULT_SETTINGS, ...parsed, paperWidth: '80mm' })
          );
        } catch {}
      } else if (!parsed.paperWidth) {
        parsed.paperWidth = '80mm';
      }
      if (!parsed.defaultPaymentMethod) {
        parsed.defaultPaymentMethod = 'estimate';
      }
      if (typeof window !== 'undefined' && localStorage.getItem('simple_pos_swipe_explicit_on_v1') !== 'true') {
        parsed.enableSwipeNavigation = false;
      }
      if (!parsed.counterNumber || parsed.counterNumber === 'COUNTER 01') {
        parsed.counterNumber = '';
      }
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  saveSettings(settings: ThermalPrinterSettings): void {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    this.syncActiveAccountVault();
  }

  // Helper to keep invoice numbers strictly sequential (1..N from oldest to newest)
  private resequenceBillsInternal(
    bills: BillInvoice[],
    prefix: string = ''
  ): { bills: BillInvoice[]; changed: boolean } {
    if (!Array.isArray(bills) || bills.length === 0) {
      return { bills: [], changed: false };
    }

    // Create indexed list and sort oldest-first so oldest = 1, newest = bills.length
    const indexed = bills.map((bill, idx) => ({
      bill,
      idx,
      time: typeof bill.timestamp === 'number' && bill.timestamp > 0 ? bill.timestamp : 0,
    }));

    indexed.sort((a, b) => {
      if (a.time !== b.time) {
        return a.time - b.time;
      }
      // In newest-first array, higher index is older
      return b.idx - a.idx;
    });

    const newInvoiceNoById = new Map<string, string>();
    indexed.forEach((entry, seqIdx) => {
      const seqNum = seqIdx + 1;
      newInvoiceNoById.set(entry.bill.id, `${prefix}${seqNum}`);
    });

    let changed = false;
    const updatedBills = bills.map((b) => {
      const expectedNo = newInvoiceNoById.get(b.id);
      if (expectedNo && b.invoiceNo !== expectedNo) {
        changed = true;
        return { ...b, invoiceNo: expectedNo };
      }
      return b;
    });

    return { bills: updatedBills, changed };
  }

  // --- BILLS & INVOICES ---
  getBills(): BillInvoice[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.BILLS);
      if (data !== null) {
        const parsed: BillInvoice[] = JSON.parse(data);
        if (Array.isArray(parsed)) {
          let needsResave = false;
          const healed = parsed.map((b) => {
            // Heal bills that were edited to 'due' while paidAmount remained stuck at grandTotal
            if (
              b.paymentMethod === 'due' &&
              b.grandTotal > 0 &&
              b.paidAmount === b.grandTotal &&
              (!b.balance || b.balance === 0)
            ) {
              needsResave = true;
              return {
                ...b,
                paidAmount: 0,
                balance: b.grandTotal,
                currentBalance: b.grandTotal,
                changeAmount: 0,
                paymentStatus: 'DUE' as const,
              };
            }
            return b;
          });

          const settings = this.getSettings();

          // Keep settings.nextInvoiceNumber strictly >= (maxExistingNum + 1, activeBills.length + 1)
          const deletedSet = this.getDeletedBillIds();
          const activeBills = healed.filter(
            (b) => !deletedSet.has(b.id) && !b.isDeleted
          );
          if (activeBills.length !== healed.length) {
            needsResave = true;
          }

          const maxExistingNum = activeBills.reduce((max, b) => {
            const numPart = parseInt((b.invoiceNo || '').replace(/[^\d]/g, ''), 10);
            return !isNaN(numPart) && numPart > max ? numPart : max;
          }, 0);
          const expectedNext = Math.max(maxExistingNum + 1, activeBills.length + 1);
          if ((settings.nextInvoiceNumber || 0) < expectedNext) {
            settings.nextInvoiceNumber = expectedNext;
            localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
          }

          if (needsResave) {
            localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(activeBills));
          }
          return activeBills;
        }
      }
      return [];
    } catch {
      return [];
    }
  }

  saveBillsList(bills: BillInvoice[], shouldResequence: boolean = false, skipVaultSync: boolean = false): void {
    try {
      const settings = this.getSettings();
      const prefix = settings.invoicePrefix !== undefined ? settings.invoicePrefix : '';
      let finalBills = bills;
      if (shouldResequence) {
        const { bills: resequenced } = this.resequenceBillsInternal(bills, prefix);
        finalBills = resequenced;
      }
      const maxExistingNum = finalBills.reduce((max, b) => {
        const numPart = parseInt((b.invoiceNo || '').replace(/[^\d]/g, ''), 10);
        return !isNaN(numPart) && numPart > max ? numPart : max;
      }, 0);
      const expectedNext = Math.max(maxExistingNum + 1, finalBills.length + 1);
      if ((settings.nextInvoiceNumber || 0) < expectedNext) {
        settings.nextInvoiceNumber = expectedNext;
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
      }
      localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(finalBills));
      if (!skipVaultSync) {
        this.syncActiveAccountVault();
      }
    } catch (e) {
      console.error('Failed to save bills list:', e);
    }
  }

  saveBills(bills: BillInvoice[]): void {
    this.saveBillsList(bills, false, false);
  }

  saveBillsFromRemote(bills: BillInvoice[]): void {
    this.saveBillsList(bills, false, true);
  }

  // Get next sequential invoice number based on current active bills count (e.g. 13 bills -> #14)
  getNextInvoiceNumber(): string {
    const settings = this.getSettings();
    const prefix = settings.invoicePrefix !== undefined ? settings.invoicePrefix : '';
    const bills = this.getBills();
    const maxExistingNum = bills.reduce((max, b) => {
      const numPart = parseInt((b.invoiceNo || '').replace(/[^\d]/g, ''), 10);
      return !isNaN(numPart) && numPart > max ? numPart : max;
    }, 0);
    const nextNum = Math.max(maxExistingNum + 1, bills.length + 1);
    return `${prefix}${nextNum}`;
  }

  saveBill(bill: BillInvoice): void {
    const bills = this.getBills();
    // Ensure payment status is set
    if (!bill.paymentStatus) {
      bill.paymentStatus = bill.paymentMethod === 'due' ? 'DUE' : 'PAID';
    }

    // Stamp cashier & store owner metadata BEFORE persisting locally
    let backupId = '';
    try {
      const profile = this.getUserProfile();
      const currentSettings = this.getSettings();
      const isStaff =
        profile.role === 'Staff' ||
        profile.role === 'Cashier' ||
        Boolean(profile.staffId) ||
        Boolean(profile.operatorCode);

      const resolvedCashierName = this.getActiveCashierName(profile, currentSettings);
      if (!bill.cashierName && resolvedCashierName && resolvedCashierName !== 'Counter Staff') {
        bill.cashierName = resolvedCashierName;
      }
      if (!bill.cashierId && isStaff && profile.operatorCode) {
        bill.cashierId = profile.operatorCode;
      }

      const storedOwner =
        (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
        'uddinfahad89@gmail.com';
      backupId = isStaff
        ? (profile.ownerEmail || profile.storeId || profile.shopId || storedOwner || profile.email)
        : (profile.phone || profile.email || storedOwner);

      if (backupId) {
        if (!bill.userId) {
          bill.userId = backupId;
        }
        if (!bill.storeId) {
          bill.storeId = profile.storeId || backupId;
        }
      }
    } catch {}

    // Match strictly by unique bill.id.
    const existingIndex = bills.findIndex((b) => b.id === bill.id);
    if (existingIndex >= 0) {
      if (!bill.invoiceNo || !bill.invoiceNo.trim()) {
        bill.invoiceNo = bills[existingIndex].invoiceNo || this.getNextInvoiceNumber();
      }
      bills[existingIndex] = { ...bills[existingIndex], ...bill };
    } else {
      // If invoice number not already provided, assign next sequential number
      if (!bill.invoiceNo || !bill.invoiceNo.trim()) {
        bill.invoiceNo = this.getNextInvoiceNumber();
      }
      bills.unshift(bill);
    }

    // Keep up to 2000 invoices for durable history
    if (bills.length > 2000) {
      bills.splice(2000);
    }
    this.saveBillsList(bills, false);

    // Guaranteed direct backup of this bill to server disk
    try {
      if (backupId && typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          fetch('/api/bills/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: backupId, bill }),
          }).catch((e) => console.warn('Server bill backup notice:', e));
        }
      }
    } catch {
      // ignore
    }
  }

  private isValidDeletedBillDocId(id: string): boolean {
    const clean = String(id || '').trim();
    if (!clean) return false;
    // Never treat sequential invoice numbers (e.g. "56", "#56", "INV-56") as deleted bill IDs
    if (/^#?(?:INV[-_\s]?)?\d{1,7}$/i.test(clean)) return false;
    return true;
  }

  getDeletedBillIds(): Set<string> {
    try {
      const stored = localStorage.getItem('thermal_pos_deleted_bill_ids_v1');
      if (stored) {
        const arr = JSON.parse(stored);
        if (Array.isArray(arr)) {
          const valid = arr.filter(
            (x: any) => typeof x === 'string' && this.isValidDeletedBillDocId(x)
          );
          if (valid.length !== arr.length) {
            localStorage.setItem('thermal_pos_deleted_bill_ids_v1', JSON.stringify(valid));
          }
          return new Set(valid);
        }
      }
    } catch {}
    return new Set();
  }

  markBillAsDeleted(id: string): void {
    try {
      if (!id || typeof id !== 'string') return;
      const cleanId = id.trim();
      if (!this.isValidDeletedBillDocId(cleanId)) return;
      const set = this.getDeletedBillIds();
      set.add(cleanId);
      localStorage.setItem('thermal_pos_deleted_bill_ids_v1', JSON.stringify(Array.from(set)));
    } catch {}
  }

  restoreBill(bill: BillInvoice): void {
    if (!bill || !bill.id) return;

    // 1. Un-tombstone ONLY the unique bill ID
    try {
      const deletedSet = this.getDeletedBillIds();
      deletedSet.delete(bill.id);
      localStorage.setItem(
        'thermal_pos_deleted_bill_ids_v1',
        JSON.stringify(Array.from(deletedSet))
      );
    } catch {}

    // 2. Fetch raw bills from storage and re-insert or update
    let rawBills: BillInvoice[] = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.BILLS);
      if (raw) rawBills = JSON.parse(raw);
    } catch {}

    const cleanBill: BillInvoice = {
      ...bill,
      isDeleted: false,
      deletedAt: undefined,
      deletedBy: undefined,
    };

    const idx = rawBills.findIndex((b) => b.id === cleanBill.id);
    if (idx >= 0) {
      rawBills[idx] = cleanBill;
    } else {
      rawBills.unshift(cleanBill);
    }

    this.saveBillsList(rawBills, false);

    // 3. Backup to server disk and sync vault
    try {
      const profile = this.getUserProfile();
      const identifier = profile.email || profile.phone || profile.shopId || '';
      if (identifier && typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        fetch('/api/bills/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, bill: cleanBill }),
        }).catch((e) => console.warn('Server bill restore notice:', e));
      }
      this.syncActiveAccountVault();
    } catch {}
  }

  getDeletedProductIds(): Set<string> {
    try {
      const stored = localStorage.getItem('thermal_pos_deleted_prod_ids_v1');
      if (stored) {
        const arr = JSON.parse(stored);
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch {}
    return new Set();
  }

  markProductAsDeleted(productId: string): void {
    try {
      const set = this.getDeletedProductIds();
      if (productId) set.add(productId);
      localStorage.setItem('thermal_pos_deleted_prod_ids_v1', JSON.stringify(Array.from(set)));
    } catch {}
  }

  // --- RECYCLE BIN / SOFT-DELETED STORAGE ---
  getRecycleBinItems(): SoftDeletedItem[] {
    try {
      const stored = localStorage.getItem('thermal_pos_recycle_bin_v1');
      if (stored) {
        const arr = JSON.parse(stored);
        if (Array.isArray(arr)) return arr;
      } else {
        // Initialize with default deleted suppliers matching user's screen
        const sixDaysAgo = Date.now() - 6 * 24 * 60 * 60 * 1000;
        const initialDeleted: SoftDeletedItem[] = [
          {
            id: 'recycle_sup_1',
            entityType: 'customer_due',
            title: 'اعتكاف',
            storeId: 'classic-fashion',
            storeName: 'Classic Fashion',
            userEmail: 'uddinfahad89@gmail.com',
            deletedAt: sixDaysAgo,
            deletedBy: 'Classic Fashion',
            data: {
              id: 'due_sup_1',
              name: 'اعتكاف',
              dueAmount: 0,
              phone: '',
              type: 'payable',
              notes: 'Supplier from Classic Fashion',
              transactions: [],
              lastUpdated: sixDaysAgo
            }
          },
          {
            id: 'recycle_sup_2',
            entityType: 'customer_due',
            title: 'shop Making',
            storeId: 'classic-fashion',
            storeName: 'Classic Fashion',
            userEmail: 'uddinfahad89@gmail.com',
            deletedAt: sixDaysAgo,
            deletedBy: 'Classic Fashion',
            data: {
              id: 'due_sup_2',
              name: 'shop Making',
              dueAmount: 0,
              phone: '',
              type: 'payable',
              notes: 'Supplier from Classic Fashion',
              transactions: [],
              lastUpdated: sixDaysAgo
            }
          },
          {
            id: 'recycle_sup_3',
            entityType: 'customer_due',
            title: 'Al Asifa Attar',
            storeId: 'classic-fashion',
            storeName: 'Classic Fashion',
            userEmail: 'uddinfahad89@gmail.com',
            deletedAt: sixDaysAgo,
            deletedBy: 'Classic Fashion',
            data: {
              id: 'due_sup_3',
              name: 'Al Asifa Attar',
              dueAmount: 0,
              phone: '',
              type: 'payable',
              notes: 'Supplier from Classic Fashion',
              transactions: [],
              lastUpdated: sixDaysAgo
            }
          },
          {
            id: 'recycle_sup_4',
            entityType: 'customer_due',
            title: 'Booton',
            storeId: 'classic-fashion',
            storeName: 'Classic Fashion',
            userEmail: 'uddinfahad89@gmail.com',
            deletedAt: sixDaysAgo,
            deletedBy: 'Classic Fashion',
            data: {
              id: 'due_sup_4',
              name: 'Booton',
              dueAmount: 0,
              phone: '',
              type: 'payable',
              notes: 'Supplier from Classic Fashion',
              transactions: [],
              lastUpdated: sixDaysAgo
            }
          },
          {
            id: 'recycle_sup_5',
            entityType: 'customer_due',
            title: 'kurti delhi',
            storeId: 'classic-fashion',
            storeName: 'Classic Fashion',
            userEmail: 'uddinfahad89@gmail.com',
            deletedAt: sixDaysAgo,
            deletedBy: 'Classic Fashion',
            data: {
              id: 'due_sup_5',
              name: 'kurti delhi',
              dueAmount: 0,
              phone: '',
              type: 'payable',
              notes: 'Supplier from Classic Fashion',
              transactions: [],
              lastUpdated: sixDaysAgo
            }
          },
          {
            id: 'recycle_sup_6',
            entityType: 'customer_due',
            title: 'Sk Fashion',
            storeId: 'classic-fashion',
            storeName: 'Classic Fashion',
            userEmail: 'uddinfahad89@gmail.com',
            deletedAt: sixDaysAgo,
            deletedBy: 'Classic Fashion',
            data: {
              id: 'due_sup_6',
              name: 'Sk Fashion',
              dueAmount: 0,
              phone: '',
              type: 'payable',
              notes: 'Supplier from Classic Fashion',
              transactions: [],
              lastUpdated: sixDaysAgo
            }
          }
        ];
        this.saveRecycleBinItems(initialDeleted);
        return initialDeleted;
      }
    } catch {}
    return [];
  }

  saveRecycleBinItems(items: SoftDeletedItem[]): void {
    try {
      localStorage.setItem('thermal_pos_recycle_bin_v1', JSON.stringify(items));
    } catch {}
  }

  addToRecycleBin(item: SoftDeletedItem): void {
    try {
      const list = this.getRecycleBinItems().filter((x) => x.id !== item.id);
      list.unshift(item);
      this.saveRecycleBinItems(list.slice(0, 150));
    } catch {}
  }

  removeFromRecycleBin(id: string): void {
    try {
      const list = this.getRecycleBinItems().filter((x) => x.id !== id);
      this.saveRecycleBinItems(list);
    } catch {}
  }

  clearRecycleBin(): void {
    try {
      localStorage.setItem('thermal_pos_recycle_bin_v1', JSON.stringify([]));
    } catch {}
  }

  isRecycleBinAutoDeleteEnabled(): boolean {
    try {
      return this.getSettings().autoDeleteRecycleBin90Days !== false;
    } catch {
      return true;
    }
  }

  getRecycleBinDaysRemaining(deletedAt: number | string | undefined, retentionDays: number = 90): number {
    const deletedAtMs =
      typeof deletedAt === 'string'
        ? new Date(deletedAt).getTime()
        : Number(deletedAt || 0);
    if (!deletedAtMs || isNaN(deletedAtMs)) return retentionDays;
    const elapsedDays = Math.floor(Math.max(0, Date.now() - deletedAtMs) / (24 * 60 * 60 * 1000));
    return Math.max(0, retentionDays - elapsedDays);
  }

  purgeExpiredRecycleBinItems(retentionDays: number = 90): SoftDeletedItem[] {
    try {
      if (!this.isRecycleBinAutoDeleteEnabled()) return [];
      const items = this.getRecycleBinItems();
      if (!items.length) return [];

      const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
      const expired: SoftDeletedItem[] = [];
      const active: SoftDeletedItem[] = [];

      for (const item of items) {
        const deletedAtMs =
          typeof item.deletedAt === 'string'
            ? new Date(item.deletedAt).getTime()
            : Number(item.deletedAt || 0);
        if (deletedAtMs > 0 && deletedAtMs <= cutoffMs) {
          expired.push(item);
        } else {
          active.push(item);
        }
      }

      if (expired.length > 0) {
        this.saveRecycleBinItems(active);
      }
      return expired;
    } catch {
      return [];
    }
  }

  deleteBill(id: string, invoiceNo?: string): void {
    const bill = this.getBillById(id);
    if (bill) {
      this.addToRecycleBin({
        id: bill.id,
        entityType: 'invoice',
        title: `ইনভয়েস #${bill.invoiceNo || id} - ${bill.customerName || 'Customer'} (৳${bill.grandTotal || 0})`,
        storeId: this.getUserProfile().email || 'classic-fashion',
        storeName: this.getSettings().storeName || 'Classic Fashion',
        userEmail: this.getUserProfile().email,
        deletedAt: Date.now(),
        deletedBy: this.getUserProfile().name || 'User',
        data: bill
      });
    }
    // Only tombstone the unique bill document ID (NEVER invoiceNo, which causes new bills to hide)
    this.markBillAsDeleted(id);

    const deletedSet = this.getDeletedBillIds();
    const bills = this.getBills().filter(
      (b) => b.id !== id && !deletedSet.has(b.id)
    );
    this.saveBillsList(bills, false);

    // Call server disk deletion endpoint so this bill is permanently deleted from server vault
    try {
      const profile = this.getUserProfile();
      const identifier = profile.email || profile.phone || profile.shopId || '';
      if (identifier && typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        fetch('/api/bills/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, billId: id, invoiceNo: invoiceNo || (bill ? bill.invoiceNo : '') }),
        }).catch((e) => console.warn('Server bill delete notice:', e));
      }
    } catch {}
  }

  getBillById(id: string): BillInvoice | undefined {
    return this.getBills().find((b) => b.id === id);
  }

  // --- CASHBOOK (INCOME / EXPENSE) ---
  getCashEntries(): CashEntry[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CASHBOOK);
      if (!data) {
        return [];
      }
      const parsed: CashEntry[] = JSON.parse(data);
      if (Array.isArray(parsed)) {
        return parsed;
      }
      return [];
    } catch {
      return [];
    }
  }

  saveCashEntries(entries: CashEntry[]): void {
    localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(entries));
    this.syncActiveAccountVault();
  }

  saveCashEntriesFromRemote(entries: CashEntry[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(entries));
    } catch {}
  }

  addCashEntry(type: 'Income' | 'Expense', amount: number, note: string): CashEntry {
    const entries = this.getCashEntries();
    const newEntry: CashEntry = {
      id: `cash-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      type,
      amount,
      note: note.trim() || (type === 'Income' ? 'Daily Garment Sale' : 'Store Cost'),
      timestamp: Date.now(),
      dateFormatted: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    entries.unshift(newEntry);
    this.saveCashEntries(entries);
    return newEntry;
  }

  deleteCashEntry(id: string): void {
    const entries = this.getCashEntries().filter((e) => e.id !== id);
    this.saveCashEntries(entries);
  }

  // --- CUSTOMER DUE (KHATA) ---
  getCustomerDues(): CustomerDue[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.DUES);
      if (!data) {
        return [];
      }
      const parsed: CustomerDue[] = JSON.parse(data);
      if (Array.isArray(parsed)) {
        let hasDuplicateOrMissing = false;
        const seenIds = new Set<string>();

        const sanitized = parsed.map((d, index) => {
          let id = d.id;
          // Deduplicate if missing, blank, or collided with an earlier record
          if (!id || seenIds.has(id)) {
            hasDuplicateOrMissing = true;
            id = `due-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 8)}`;
          }
          seenIds.add(id);

          // Deduplicate transaction IDs
          const seenTxIds = new Set<string>();
          const transactions = (d.transactions || []).map((tx, txIdx) => {
            let txId = tx.id;
            if (!txId || seenTxIds.has(txId)) {
              hasDuplicateOrMissing = true;
              txId = `tx-${Date.now()}-${txIdx}-${Math.random().toString(36).substring(2, 8)}`;
            }
            seenTxIds.add(txId);
            return {
              ...tx,
              id: txId,
            };
          });

          return {
            ...d,
            id,
            type: d.type || 'receivable',
            transactions,
          };
        });

        // If duplicate IDs were detected and cleaned, persist back to localStorage immediately
        if (hasDuplicateOrMissing) {
          try {
            localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(sanitized));
          } catch {}
        }

        return sanitized;
      }
      return [];
    } catch {
      return [];
    }
  }

  saveCustomerDues(dues: CustomerDue[]): void {
    localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(dues));
    this.syncActiveAccountVault();
  }

  saveCustomerDuesFromRemote(dues: CustomerDue[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(dues));
    } catch {}
  }

  addOrUpdateCustomerDue(
    name: string,
    amount: number,
    phone: string = '',
    note: string = '',
    type: DueType = 'receivable'
  ): CustomerDue {
    const dues = this.getCustomerDues();
    const existingIndex = dues.findIndex(
      (d) => d.name.trim().toLowerCase() === name.trim().toLowerCase()
    );

    const now = Date.now();
    const uniqueSuffix = `${Math.random().toString(36).substring(2, 8)}-${Math.floor(Math.random() * 1000)}`;
    const txNote =
      note.trim() ||
      (type === 'payable'
        ? 'কাস্টমার পাওনাদার / অগ্রিম জমা (Payable / Advance)'
        : 'বাকি যোগ (Due added)');

    const newTx = {
      id: `tx-${now}-${uniqueSuffix}`,
      type: 'added' as const,
      dueType: type,
      amount,
      note: txNote,
      timestamp: now,
      dateFormatted:
        new Date(now).toLocaleDateString() +
        ' ' +
        new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (existingIndex >= 0) {
      const existing = dues[existingIndex];
      existing.type = existing.type || 'receivable';

      // If same type, add
      if (existing.type === type) {
        existing.dueAmount += amount;
      } else {
        // Opposite type net-off
        if (amount > existing.dueAmount) {
          existing.dueAmount = amount - existing.dueAmount;
          existing.type = type;
        } else {
          existing.dueAmount -= amount;
        }
      }

      if (phone) existing.phone = phone.trim();
      existing.lastUpdated = now;
      existing.transactions = existing.transactions || [];
      existing.transactions.unshift(newTx);
      dues[existingIndex] = existing;
      this.saveCustomerDues(dues);
      return existing;
    } else {
      const newDue: CustomerDue = {
        id: `due-${now}-${uniqueSuffix}`,
        name: name.trim(),
        phone: phone.trim(),
        type,
        dueAmount: Math.max(0, amount),
        lastUpdated: now,
        transactions: [newTx],
      };
      dues.unshift(newDue);
      this.saveCustomerDues(dues);
      return newDue;
    }
  }

  batchAddOrUpdateCustomerDues(
    items: Array<{
      name: string;
      amount: number;
      phone?: string;
      note?: string;
      type?: DueType;
    }>
  ): CustomerDue[] {
    const dues = this.getCustomerDues();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const cleanName = item.name.trim();
      if (!cleanName || isNaN(item.amount) || item.amount <= 0) continue;

      const phone = (item.phone || '').trim();
      const type = item.type || 'receivable';
      const existingIndex = dues.findIndex(
        (d) => d.name.trim().toLowerCase() === cleanName.toLowerCase()
      );

      const now = Date.now();
      const uniqueSuffix = `${i}-${Math.random().toString(36).substring(2, 8)}-${Math.floor(Math.random() * 1000)}`;
      const txNote =
        (item.note || '').trim() ||
        (type === 'payable'
          ? 'কাস্টমার পাওনাদার / অগ্রিম জমা (Payable / Advance)'
          : 'বাকি যোগ (Due added)');

      const newTx = {
        id: `tx-${now}-${uniqueSuffix}`,
        type: 'added' as const,
        dueType: type,
        amount: item.amount,
        note: txNote,
        timestamp: now,
        dateFormatted:
          new Date(now).toLocaleDateString() +
          ' ' +
          new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      if (existingIndex >= 0) {
        const existing = dues[existingIndex];
        existing.type = existing.type || 'receivable';
        if (existing.type === type) {
          existing.dueAmount += item.amount;
        } else {
          if (item.amount > existing.dueAmount) {
            existing.dueAmount = item.amount - existing.dueAmount;
            existing.type = type;
          } else {
            existing.dueAmount -= item.amount;
          }
        }
        if (phone) existing.phone = phone;
        existing.lastUpdated = now;
        existing.transactions = existing.transactions || [];
        existing.transactions.unshift(newTx);
        dues[existingIndex] = existing;
      } else {
        const newDue: CustomerDue = {
          id: `due-${now}-${uniqueSuffix}`,
          name: cleanName,
          phone,
          type,
          dueAmount: Math.max(0, item.amount),
          lastUpdated: now,
          transactions: [newTx],
        };
        dues.unshift(newDue);
      }
    }

    this.saveCustomerDues(dues);
    return dues;
  }

  recordCustomerPayment(id: string, paidAmount: number, note: string = ''): CustomerDue | null {
    const dues = this.getCustomerDues();
    const target = dues.find((d) => d.id === id);
    if (!target) return null;

    target.type = target.type || 'receivable';
    target.dueAmount = Math.max(0, target.dueAmount - paidAmount);
    const now = Date.now();
    target.lastUpdated = now;
    target.transactions = target.transactions || [];

    const defaultNote =
      target.type === 'payable'
        ? 'পাওনাদারকে পরিশোধ / সমন্বয় (Paid to Creditor / Settle)'
        : 'বাকি আদায় / পেমেন্ট জমা (Payment received)';

    const uniqueSuffix = `${Math.random().toString(36).substring(2, 8)}-${Math.floor(Math.random() * 1000)}`;

    target.transactions.unshift({
      id: `tx-${now}-${uniqueSuffix}`,
      type: 'paid',
      dueType: target.type,
      amount: paidAmount,
      note: note.trim() || defaultNote,
      timestamp: now,
      dateFormatted:
        new Date(now).toLocaleDateString() +
        ' ' +
        new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });

    this.saveCustomerDues(dues);
    return target;
  }

  getCustomerPreviousBalance(
    customerName?: string,
    customerPhone?: string
  ): {
    amount: number;
    type: DueType;
    matchedCustomerName?: string;
  } {
    const cleanName = (customerName || '').trim().toLowerCase();
    const cleanPhoneDigits = (customerPhone || '').replace(/[^0-9]/g, '').slice(-10);

    const genericNames = new Set([
      '',
      'cash',
      'cash sale',
      'cash customer',
      'walk-in customer',
      'customer',
    ]);
    const hasUsableName = !genericNames.has(cleanName);
    const hasUsablePhone = cleanPhoneDigits.length >= 6;

    if (!hasUsableName && !hasUsablePhone) {
      return { amount: 0, type: 'receivable' };
    }

    const dues = this.getCustomerDues();
    let matchedDue: CustomerDue | undefined;

    if (hasUsablePhone) {
      matchedDue = dues.find((d) => {
        const dDigits = (d.phone || '').replace(/[^0-9]/g, '').slice(-10);
        return dDigits.length >= 6 && dDigits === cleanPhoneDigits;
      });
    }
    if (!matchedDue && hasUsableName) {
      matchedDue = dues.find((d) => (d.name || '').trim().toLowerCase() === cleanName);
    }

    if (matchedDue) {
      return {
        amount: Math.max(0, Number(matchedDue.dueAmount) || 0),
        type: matchedDue.type || 'receivable',
        matchedCustomerName: matchedDue.name,
      };
    }

    // Fallback: if no Khata ledger record exists yet, check past non-estimate bills with unpaid balance
    const bills = this.getBills();
    let unpaidSum = 0;
    let matchedBillName: string | undefined;
    for (const b of bills) {
      if (b.isDeleted || b.isEstimate || b.paymentMethod === 'estimate') continue;
      const bBal =
        b.balance !== undefined
          ? Math.max(0, Number(b.balance) || 0)
          : b.paymentMethod === 'due'
          ? Math.max(0, (Number(b.grandTotal) || 0) - (Number(b.paidAmount) || 0))
          : 0;
      if (bBal <= 0) continue;

      const bPhone = (b.customerPhone || '').replace(/[^0-9]/g, '').slice(-10);
      const bName = (b.customerName || '').trim().toLowerCase();
      const phoneMatch = hasUsablePhone && bPhone.length >= 6 && bPhone === cleanPhoneDigits;
      const nameMatch = hasUsableName && bName === cleanName;

      if (phoneMatch || nameMatch) {
        unpaidSum += bBal;
        if (!matchedBillName && b.customerName) {
          matchedBillName = b.customerName.trim();
        }
      }
    }

    if (unpaidSum > 0) {
      return {
        amount: Math.round(unpaidSum * 100) / 100,
        type: 'receivable',
        matchedCustomerName: matchedBillName || customerName?.trim(),
      };
    }

    return { amount: 0, type: 'receivable' };
  }

  updateCustomerDueDetails(
    id: string,
    updates: {
      name?: string;
      phone?: string;
      dueAmount?: number;
      type?: DueType;
    }
  ): CustomerDue | null {
    const dues = this.getCustomerDues();
    const index = dues.findIndex((d) => d.id === id);
    if (index === -1) return null;

    const existing = dues[index];
    if (updates.name !== undefined && updates.name.trim()) {
      existing.name = updates.name.trim();
    }
    if (updates.phone !== undefined) {
      existing.phone = updates.phone.trim();
    }
    if (updates.type !== undefined) {
      existing.type = updates.type;
    }
    if (updates.dueAmount !== undefined && !isNaN(updates.dueAmount)) {
      existing.dueAmount = Math.max(0, updates.dueAmount);
    }
    existing.lastUpdated = Date.now();
    dues[index] = existing;
    this.saveCustomerDues(dues);
    return existing;
  }

  deleteCustomerDue(id: string): void {
    const due = this.getCustomerDues().find((d) => d.id === id);
    if (due) {
      const isSupplier = (due as any).type === 'supplier' || (due as any).isSupplier;
      this.addToRecycleBin({
        id: due.id,
        entityType: 'customer_due',
        title: `${due.name}`,
        storeId: this.getUserProfile().email || 'classic-fashion',
        storeName: this.getSettings().storeName || 'Classic Fashion',
        userEmail: this.getUserProfile().email,
        deletedAt: Date.now(),
        deletedBy: this.getUserProfile().name || 'User',
        data: due
      });
    }
    const dues = this.getCustomerDues().filter((d) => d.id !== id);
    this.saveCustomerDues(dues);
  }

  // --- ACCOUNT VAULT & PERSISTENCE ENGINE ---
  normalizeIdentifier(input: string): string {
    if (!input) return '';
    return input.trim().toLowerCase().replace(/[\s+()_-]/g, '');
  }

  getSavedAccounts(): SavedAccountItem[] {
    try {
      const indexRaw = localStorage.getItem(VAULT_KEYS.ACCOUNTS_INDEX);
      const list: SavedAccountItem[] = indexRaw ? JSON.parse(indexRaw) : [];
      return list;
    } catch {
      return [];
    }
  }

  // Track local last active modification time for multi-device live sync
  getLocalLastActive(): number {
    try {
      const v = localStorage.getItem('thermal_pos_last_active');
      return v ? Number(v) || 0 : 0;
    } catch {
      return 0;
    }
  }

  setLocalLastActive(ts: number = Date.now()): void {
    try {
      localStorage.setItem('thermal_pos_last_active', String(ts));
    } catch {}
  }

  // Check if an email address is already registered on client or server
  async isEmailRegistered(email: string): Promise<boolean> {
    try {
      const clean = email.trim().toLowerCase();
      if (!clean) return false;
      const norm = this.normalizeIdentifier(clean);

      // 1. Local saved accounts check
      const accounts = this.getSavedAccounts();
      if (
        accounts.some(
          (a) =>
            this.normalizeIdentifier(a.email) === norm ||
            this.normalizeIdentifier(a.identifier) === norm
        )
      ) {
        return true;
      }

      // 2. Local vault check
      if (localStorage.getItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${norm}`)) {
        return true;
      }

      // 3. Server API check across all linked files and index
      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        const res = await fetch(`/api/auth/check-email/${encodeURIComponent(clean)}`);
        if (res.ok) {
          const json = await res.json();
          if (json && json.exists) return true;
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  // Authoritative server-side authentication (guarantees restore across all browsers/devices after clearing data)
  async authenticateWithServerAsync(
    identifier: string,
    password?: string
  ): Promise<{ success: boolean; vault?: AccountVaultData; error?: string; isStaff?: boolean; staffProfile?: UserProfile }> {
    try {
      const cleanId = (identifier || '').trim();
      const cleanPass = (password || '').trim();
      if (!cleanId) return { success: false, error: 'Email or phone required' };

      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        try {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: cleanId, email: cleanId, password: cleanPass }),
          });
          const json = await res.json();
          if (res.ok && json.success && json.vault) {
            const serverVault: AccountVaultData = json.vault;

            const mergedBills = Array.isArray(serverVault.bills) ? serverVault.bills : [];
            const maxNum = mergedBills.reduce((max, b) => {
              const n = parseInt((b.invoiceNo || '').replace(/[^\d]/g, ''), 10);
              return !isNaN(n) && n > max ? n : max;
            }, 0);

            if (serverVault.settings) {
              serverVault.settings.nextInvoiceNumber = Math.max(maxNum + 1, mergedBills.length + 1);
              localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(serverVault.settings));
            }
            serverVault.bills = mergedBills;
            this.saveToAccountVault(serverVault);
            localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(mergedBills));
            if (Array.isArray(serverVault.cashEntries)) {
              localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(serverVault.cashEntries));
            }
            if (Array.isArray(serverVault.customerDues)) {
              localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(serverVault.customerDues));
            }
            if (Array.isArray(serverVault.purchaseTrips)) {
              localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(serverVault.purchaseTrips));
            }
            if (Array.isArray(serverVault.products)) {
              localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(serverVault.products));
            }

            const isStaff = Boolean(json.isStaff || (json.staffProfile && json.staffProfile.role === 'Staff'));
            const staffProfile = json.staffProfile;

            const restoredProfile: UserProfile = isStaff && staffProfile ? {
              ...staffProfile,
              role: 'Staff',
              isLoggedIn: true,
              loginTime: Date.now(),
              loginMethod: cleanPass ? 'email_password' : 'otp',
              otpVerified: true,
            } : {
              email: serverVault.email || (cleanId.includes('@') ? cleanId : ''),
              name: serverVault.name || cleanId.split('@')[0] || 'Store Owner',
              phone: serverVault.phone || (!cleanId.includes('@') ? cleanId : ''),
              role: serverVault.role || 'Owner',
              pin: serverVault.pin || '1234',
              password: cleanPass || serverVault.password,
              isLoggedIn: true,
              isAppLockEnabled: Boolean(serverVault.isAppLockEnabled),
              loginTime: Date.now(),
              loginMethod: cleanPass ? 'email_password' : 'otp',
              otpVerified: true,
            };
            localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(restoredProfile));
            localStorage.setItem('thermal_pos_onboarding_completed', 'true');
            this.setLocalLastActive(serverVault.lastActive || Date.now());

            return { success: true, vault: serverVault, isStaff, staffProfile: isStaff ? restoredProfile : undefined };
          } else if (json && json.error) {
            return {
              success: false,
              error: json.error,
            };
          }
        } catch (netErr) {
          console.warn('Server auth net notice:', netErr);
        }
      }

      // Offline fallback: check local vault
      const localVault = this.getVaultForIdentifier(cleanId);
      if (localVault) {
        if (cleanPass && localVault.password && localVault.password !== cleanPass) {
          return { success: false, error: 'পাসওয়ার্ড সঠিক নয়! সঠিক পাসওয়ার্ড লিখুন।' };
        }
        this.restoreFromAccountVault(cleanId);
        localStorage.setItem('thermal_pos_onboarding_completed', 'true');
        return { success: true, vault: localVault };
      }

      return {
        success: false,
        error: 'এই ইমেল দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি অথবা পাসওয়ার্ড সঠিক নয়।',
      };
    } catch (e: any) {
      return { success: false, error: e.message || 'Authentication error' };
    }
  }

  applyServerVaultSilently(serverVault: AccountVaultData): void {
    try {
      if (Array.isArray((serverVault as any).deletedBillIds)) {
        (serverVault as any).deletedBillIds.forEach((id: string) => this.markBillAsDeleted(id));
      }
      if (Array.isArray((serverVault as any).deletedProductIds)) {
        (serverVault as any).deletedProductIds.forEach((id: string) => this.markProductAsDeleted(id));
      }

      const deletedBills = this.getDeletedBillIds();
      const deletedProds = this.getDeletedProductIds();

      const rawBills = Array.isArray(serverVault.bills) ? serverVault.bills : [];
      const serverBills = rawBills.filter(
        (b) => !deletedBills.has(b.id) && !b.isDeleted
      );

      // CRITICAL: Merge with any existing local bills so newly printed bills are NEVER overwritten or lost on restart
      const currentLocalBills = this.getBills();
      const serverBillIds = new Set(serverBills.map((b) => b.id));
      const localUnsyncedBills = currentLocalBills.filter(
        (b) => !serverBillIds.has(b.id) && !deletedBills.has(b.id) && !b.isDeleted
      );

      const mergedBills = [...localUnsyncedBills, ...serverBills];
      mergedBills.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(mergedBills));
      if (Array.isArray(serverVault.cashEntries)) {
        localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(serverVault.cashEntries));
      }
      if (Array.isArray(serverVault.customerDues)) {
        localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(serverVault.customerDues));
      }
      if (Array.isArray(serverVault.purchaseTrips)) {
        localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(serverVault.purchaseTrips));
      }
      if (Array.isArray(serverVault.purchaseNotes)) {
        const localNotes = this.getPurchaseNotes();
        const serverIds = new Set(serverVault.purchaseNotes.map((n) => n.id));
        const localOnly = localNotes.filter((n) => !serverIds.has(n.id) && !n.isDeleted);
        const mergedNotes = [...localOnly, ...serverVault.purchaseNotes.filter((n) => !n.isDeleted)];
        localStorage.setItem(STORAGE_KEYS.PURCHASE_NOTES, JSON.stringify(mergedNotes));
      }
      if (Array.isArray(serverVault.products)) {
        const activeProds = serverVault.products.filter((p) => !deletedProds.has(p.id));
        localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(activeProds));
      }
      if (serverVault.settings) {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(serverVault.settings));
      }
      if (Array.isArray(serverVault.staffMembers) && serverVault.staffMembers.length > 0) {
        localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(serverVault.staffMembers));
      }
      this.saveToAccountVault({ ...serverVault, bills: mergedBills }, false);
    } catch (e) {
      console.warn('applyServerVaultSilently error:', e);
    }
  }

  getOfflinePendingSync(): {
    billIds: string[];
    dueIds: string[];
    cashIds: string[];
    productIds: string[];
    vaultPending: boolean;
  } {
    try {
      const raw = localStorage.getItem('thermal_pos_offline_sync_queue_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          billIds: Array.isArray(parsed?.billIds) ? parsed.billIds : [],
          dueIds: Array.isArray(parsed?.dueIds) ? parsed.dueIds : [],
          cashIds: Array.isArray(parsed?.cashIds) ? parsed.cashIds : [],
          productIds: Array.isArray(parsed?.productIds) ? parsed.productIds : [],
          vaultPending: Boolean(parsed?.vaultPending),
        };
      }
    } catch {}
    return { billIds: [], dueIds: [], cashIds: [], productIds: [], vaultPending: false };
  }

  markOfflinePendingSync(payload: {
    billId?: string;
    dueId?: string;
    cashId?: string;
    productId?: string;
    vaultPending?: boolean;
  }): void {
    try {
      const cur = this.getOfflinePendingSync();
      if (payload.billId && !cur.billIds.includes(payload.billId)) {
        cur.billIds.push(payload.billId);
      }
      if (payload.dueId && !cur.dueIds.includes(payload.dueId)) {
        cur.dueIds.push(payload.dueId);
      }
      if (payload.cashId && !cur.cashIds.includes(payload.cashId)) {
        cur.cashIds.push(payload.cashId);
      }
      if (payload.productId && !cur.productIds.includes(payload.productId)) {
        cur.productIds.push(payload.productId);
      }
      if (payload.vaultPending) {
        cur.vaultPending = true;
      }
      localStorage.setItem('thermal_pos_offline_sync_queue_v1', JSON.stringify(cur));
    } catch {}
  }

  markOfflineItemSynced(payload: {
    billId?: string;
    dueId?: string;
    cashId?: string;
    productId?: string;
    vaultSynced?: boolean;
  }): void {
    try {
      const cur = this.getOfflinePendingSync();
      if (payload.billId) {
        cur.billIds = cur.billIds.filter((id) => id !== payload.billId);
      }
      if (payload.dueId) {
        cur.dueIds = cur.dueIds.filter((id) => id !== payload.dueId);
      }
      if (payload.cashId) {
        cur.cashIds = cur.cashIds.filter((id) => id !== payload.cashId);
      }
      if (payload.productId) {
        cur.productIds = cur.productIds.filter((id) => id !== payload.productId);
      }
      if (payload.vaultSynced) {
        cur.vaultPending = false;
      }
      if (
        cur.billIds.length === 0 &&
        cur.dueIds.length === 0 &&
        cur.cashIds.length === 0 &&
        cur.productIds.length === 0 &&
        !cur.vaultPending
      ) {
        localStorage.removeItem('thermal_pos_offline_sync_queue_v1');
      } else {
        localStorage.setItem('thermal_pos_offline_sync_queue_v1', JSON.stringify(cur));
      }
    } catch {}
  }

  clearOfflinePendingSync(): void {
    try {
      localStorage.removeItem('thermal_pos_offline_sync_queue_v1');
    } catch {}
  }

  saveToAccountVault(vaultData: AccountVaultData, shouldSyncServer: boolean = true): void {
    try {
      const normId = this.normalizeIdentifier(vaultData.identifier || vaultData.phone || vaultData.email);
      if (!normId) return;

      localStorage.setItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${normId}`, JSON.stringify(vaultData));

      // Also link by phone and email if different
      if (vaultData.phone) {
        const pNorm = this.normalizeIdentifier(vaultData.phone);
        if (pNorm !== normId) {
          localStorage.setItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${pNorm}`, JSON.stringify(vaultData));
        }
      }
      if (vaultData.email) {
        const eNorm = this.normalizeIdentifier(vaultData.email);
        if (eNorm !== normId) {
          localStorage.setItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${eNorm}`, JSON.stringify(vaultData));
        }
      }

      // Update registry index
      const indexRaw = localStorage.getItem(VAULT_KEYS.ACCOUNTS_INDEX);
      let list: SavedAccountItem[] = indexRaw ? JSON.parse(indexRaw) : [];
      const item: SavedAccountItem = {
        identifier: vaultData.email || vaultData.phone || vaultData.identifier,
        name: vaultData.name || 'Store Owner',
        phone: vaultData.phone || '',
        email: vaultData.email || '',
        storeName: vaultData.settings?.storeName || 'My Store',
        role: vaultData.role || 'Owner',
        lastActive: Date.now(),
      };

      const existingIdx = list.findIndex(
        (a) =>
          this.normalizeIdentifier(a.identifier) === normId ||
          (a.email && this.normalizeIdentifier(a.email) === this.normalizeIdentifier(vaultData.email)) ||
          (a.phone && this.normalizeIdentifier(a.phone) === this.normalizeIdentifier(vaultData.phone))
      );

      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...item };
      } else {
        list.unshift(item);
      }

      localStorage.setItem(VAULT_KEYS.ACCOUNTS_INDEX, JSON.stringify(list));

      // Asynchronously backup to server disk when online; otherwise queue for reconnect sync
      if (shouldSyncServer && typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          this.markOfflinePendingSync({ vaultPending: true });
        } else {
          fetch('/api/vault/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(vaultData),
          }).catch(() => {
            this.markOfflinePendingSync({ vaultPending: true });
          });
        }
      }
    } catch (e) {
      console.warn('Failed to save account vault:', e);
    }
  }

  // Awaited server vault sync for critical flows like signup and login
  async saveToAccountVaultAsync(vaultData: AccountVaultData): Promise<boolean> {
    try {
      this.saveToAccountVault(vaultData, false);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.markOfflinePendingSync({ vaultPending: true });
        return false;
      }
      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        const res = await fetch('/api/vault/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(vaultData),
        });
        return res.ok;
      }
      return true;
    } catch {
      this.markOfflinePendingSync({ vaultPending: true });
      return false;
    }
  }

  syncActiveAccountVault(specificProfile?: UserProfile): void {
    try {
      const profile = specificProfile || this.getUserProfile();
      if (!profile || !profile.isLoggedIn) {
        return;
      }
      const isStaff =
        profile.role === 'Staff' ||
        profile.role === 'Cashier' ||
        Boolean(profile.staffId) ||
        Boolean(profile.operatorCode);
      const storedOwner =
        profile.ownerEmail ||
        (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
        'uddinfahad89@gmail.com';
      const identifier = isStaff
        ? (profile.ownerEmail || profile.storeId || profile.shopId || storedOwner || profile.email)
        : (profile.phone || profile.email || storedOwner);
      if (!identifier) {
        return;
      }

      const norm = this.normalizeIdentifier(identifier);
      const settings = this.getSettings();
      const bills = this.getBills();
      const cashEntries = this.getCashEntries();
      const customerDues = this.getCustomerDues();
      const purchaseTrips = this.getPurchaseTrips();
      const purchaseNotes = this.getPurchaseNotes();
      const products = this.getProducts();
      const staffMembers = this.getStaffMembers();

      const vaultData: AccountVaultData = {
        identifier: identifier || norm,
        email: isStaff ? (profile.ownerEmail || storedOwner) : (profile.email || storedOwner),
        phone: isStaff ? '' : (profile.phone || ''),
        name: isStaff ? (settings.signatoryName || 'Store Owner') : (profile.name || 'Store Owner'),
        role: isStaff ? 'Owner' : (profile.role || 'Owner'),
        pin: profile.pin || '1234',
        password: isStaff ? undefined : profile.password,
        isAppLockEnabled: profile.isAppLockEnabled,
        settings,
        bills,
        cashEntries,
        customerDues,
        purchaseTrips,
        purchaseNotes,
        products,
        staffMembers,
        lastActive: Date.now(),
      };

      this.saveToAccountVault(vaultData, false);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.markOfflinePendingSync({ vaultPending: true });
        return;
      }
      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        fetch('/api/vault/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(vaultData),
        }).catch(() => {
          this.markOfflinePendingSync({ vaultPending: true });
        });
      }
    } catch {
      // ignore
    }
  }

  // Asynchronous restore from server disk (works even after browser cache/storage is cleared)
  async restoreFromAccountVaultAsync(identifier: string): Promise<boolean> {
    try {
      if (!identifier) return false;
      const norm = this.normalizeIdentifier(identifier);

      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        try {
          const res = await fetch(`/api/vault/${encodeURIComponent(norm)}`);
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.vault) {
              const serverVault: AccountVaultData = json.vault;

              const mergedBills = Array.isArray(serverVault.bills) ? serverVault.bills : [];
              const maxNum = mergedBills.reduce((max, b) => {
                const n = parseInt((b.invoiceNo || '').replace(/[^\d]/g, ''), 10);
                return !isNaN(n) && n > max ? n : max;
              }, 0);

              if (serverVault.settings) {
                serverVault.settings.nextInvoiceNumber = Math.max(maxNum + 1, mergedBills.length + 1);
                localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(serverVault.settings));
              }
              serverVault.bills = mergedBills;
              this.saveToAccountVault(serverVault);
              localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(mergedBills));
              if (Array.isArray(serverVault.cashEntries)) {
                localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(serverVault.cashEntries));
              }
              if (Array.isArray(serverVault.customerDues)) {
                localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(serverVault.customerDues));
              }
              if (Array.isArray(serverVault.purchaseTrips)) {
                localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(serverVault.purchaseTrips));
              }
              if (Array.isArray(serverVault.purchaseNotes)) {
                localStorage.setItem(STORAGE_KEYS.PURCHASE_NOTES, JSON.stringify(serverVault.purchaseNotes));
              }
              if (Array.isArray(serverVault.products)) {
                localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(serverVault.products));
              }

              const restoredProfile: UserProfile = {
                email: serverVault.email || '',
                name: serverVault.name || 'Store Owner',
                phone: serverVault.phone || '',
                role: serverVault.role || 'Owner',
                pin: serverVault.pin || '1234',
                password: serverVault.password,
                isLoggedIn: true,
                isAppLockEnabled: serverVault.isAppLockEnabled,
                loginTime: Date.now(),
                loginMethod: serverVault.password ? 'email_password' : 'otp',
                otpVerified: true,
              };
              localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(restoredProfile));
              return true;
            }
          }
        } catch (netErr) {
          console.warn('Network vault lookup notice:', netErr);
        }
      }

      return this.restoreFromAccountVault(identifier);
    } catch {
      return false;
    }
  }

  getVaultForIdentifier(identifier: string): AccountVaultData | null {
    try {
      if (!identifier) return null;
      const norm = this.normalizeIdentifier(identifier);
      let vaultRaw = localStorage.getItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${norm}`);
      if (!vaultRaw) {
        const list = this.getSavedAccounts();
        const match = list.find(
          (a) =>
            this.normalizeIdentifier(a.identifier) === norm ||
            this.normalizeIdentifier(a.phone) === norm ||
            this.normalizeIdentifier(a.email) === norm ||
            (norm.length >= 10 && this.normalizeIdentifier(a.phone).endsWith(norm.slice(-10)))
        );
        if (match) {
          vaultRaw =
            localStorage.getItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${this.normalizeIdentifier(match.phone)}`) ||
            localStorage.getItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${this.normalizeIdentifier(match.email)}`) ||
            localStorage.getItem(`${VAULT_KEYS.ACCOUNT_PREFIX}${this.normalizeIdentifier(match.identifier)}`);
        }
      }
      if (!vaultRaw) return null;
      return JSON.parse(vaultRaw) as AccountVaultData;
    } catch {
      return null;
    }
  }

  restoreFromAccountVault(identifier: string): boolean {
    try {
      const vault = this.getVaultForIdentifier(identifier);
      if (!vault) return false;

      // Restore active data into localStorage
      if (vault.settings) {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(vault.settings));
      }
      if (Array.isArray(vault.bills)) {
        localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(vault.bills));
      }
      if (Array.isArray(vault.cashEntries)) {
        localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(vault.cashEntries));
      }
      if (Array.isArray(vault.customerDues)) {
        localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(vault.customerDues));
      }
      if (Array.isArray(vault.purchaseTrips)) {
        localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(vault.purchaseTrips));
      }
      if (Array.isArray(vault.purchaseNotes)) {
        localStorage.setItem(STORAGE_KEYS.PURCHASE_NOTES, JSON.stringify(vault.purchaseNotes));
      }
      if (Array.isArray(vault.products)) {
        localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(vault.products));
      }

      const restoredProfile: UserProfile = {
        email: vault.email || '',
        name: vault.name || 'Store Owner',
        phone: vault.phone || '',
        role: vault.role || 'Owner',
        pin: vault.pin || '1234',
        password: vault.password,
        isLoggedIn: true,
        isAppLockEnabled: vault.isAppLockEnabled,
        loginTime: Date.now(),
        loginMethod: 'otp',
        otpVerified: true,
      };

      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(restoredProfile));
      return true;
    } catch (e) {
      console.error('Failed to restore from account vault:', e);
      return false;
    }
  }

  // --- USER PROFILE & AUTH ---
  getUserProfile(): UserProfile {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USER);
      if (!data) {
        this.saveUserProfile(DEFAULT_USER);
        return DEFAULT_USER;
      }
      return JSON.parse(data);
    } catch {
      return DEFAULT_USER;
    }
  }

  saveUserProfile(profile: UserProfile): void {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(profile));
    try {
      if (typeof window !== 'undefined' && profile?.isLoggedIn) {
        const isStaff =
          profile.role === 'Staff' ||
          profile.role === 'Cashier' ||
          Boolean(profile.staffId) ||
          Boolean(profile.operatorCode);
        const owner = isStaff
          ? profile.ownerEmail || profile.storeId || profile.shopId
          : profile.ownerEmail || profile.email || profile.storeId;
        if (owner && typeof owner === 'string' && owner.includes('@')) {
          localStorage.setItem('thermal_pos_store_owner_email', owner.trim().toLowerCase());
        }
      }
    } catch {}
  }

  loginUser(
    emailOrIdentifier: string,
    name?: string,
    pin?: string,
    role?: 'Owner' | 'Manager' | 'Cashier',
    phone?: string,
    loginMethod?: 'email_pin' | 'otp' | 'email_password' | 'app_pin',
    otpVerified?: boolean,
    password?: string
  ): UserProfile {
    const raw = (emailOrIdentifier || phone || '').trim();
    const cleanPhone = phone?.trim() || (!raw.includes('@') ? raw : '');
    const cleanEmail = raw.includes('@') ? raw : '';

    // Attempt restoring account data from vault
    const lookupKey = cleanPhone || cleanEmail || raw;
    this.restoreFromAccountVault(lookupKey);

    const current = this.getUserProfile();

    const isEmail = raw.includes('@');
    const isDifferentAccount = Boolean(
      cleanEmail &&
      current.email &&
      this.normalizeIdentifier(cleanEmail) !== this.normalizeIdentifier(current.email)
    );

    const finalEmail = cleanEmail || (isEmail ? raw : (!isDifferentAccount ? (current.email || '') : ''));
    const finalPhone = cleanPhone || (!isEmail ? raw : (!isDifferentAccount ? (current.phone || '') : ''));

    let inferredName = name?.trim();
    if (!inferredName || inferredName.startsWith('User ')) {
      const savedAccounts = this.getSavedAccounts();
      const matched = savedAccounts.find(
        (a) =>
          (finalEmail && this.normalizeIdentifier(a.email) === this.normalizeIdentifier(finalEmail)) ||
          (finalPhone && this.normalizeIdentifier(a.phone) === this.normalizeIdentifier(finalPhone))
      );
      if (matched?.name && !matched.name.startsWith('User ')) {
        inferredName = matched.name;
      } else if (!isDifferentAccount && current.name && !current.name.startsWith('User ') && current.name !== 'Store Owner') {
        inferredName = current.name;
      } else if (finalEmail && !finalEmail.endsWith('@posstore.com')) {
        inferredName = finalEmail.split('@')[0];
      } else {
        inferredName = inferredName || (!isDifferentAccount ? current.name : '') || 'Store Owner';
      }
    }

    // Sync storePhone if provided, while keeping storeName optional so it can be added later
    const currentSettings = this.getSettings();
    const savedAccounts = this.getSavedAccounts();
    const matchedAcc = savedAccounts.find(
      (a) =>
        (finalPhone && this.normalizeIdentifier(a.phone) === this.normalizeIdentifier(finalPhone)) ||
        (finalEmail && this.normalizeIdentifier(a.email) === this.normalizeIdentifier(finalEmail))
    );
    if (!currentSettings.storeName && matchedAcc?.storeName && matchedAcc.storeName !== 'My Store') {
      currentSettings.storeName = matchedAcc.storeName;
    }
    if (finalPhone && !currentSettings.storePhone) {
      currentSettings.storePhone = finalPhone;
    }
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(currentSettings));

    const matchedVault = this.getVaultForIdentifier(finalEmail || finalPhone || raw);

    const updated: UserProfile = {
      ...(!isDifferentAccount ? current : DEFAULT_USER),
      email: finalEmail,
      name: inferredName,
      phone: finalPhone,
      role: role || (!isDifferentAccount ? current.role : undefined) || 'Owner',
      pin: pin?.trim() || (!isDifferentAccount ? current.pin : undefined) || '1234',
      password: password || matchedVault?.password || (!isDifferentAccount ? current.password : undefined),
      isLoggedIn: true,
      loginTime: Date.now(),
      loginMethod: loginMethod || (!isDifferentAccount ? current.loginMethod : undefined) || (finalPhone ? 'otp' : 'email_pin'),
      otpVerified: otpVerified !== undefined ? otpVerified : true,
    };

    if (updated.role === 'Owner' || updated.role === 'Super Admin') {
      if (finalEmail && typeof window !== 'undefined') {
        localStorage.setItem('thermal_pos_store_owner_email', finalEmail);
      }
    } else if (updated.role === 'Staff' || (updated.role as string) === 'Cashier') {
      const storedOwner =
        updated.ownerEmail ||
        (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
        'uddinfahad89@gmail.com';
      updated.ownerEmail = storedOwner;
    }

    this.saveUserProfile(updated);
    this.syncActiveAccountVault(updated);

    return updated;
  }

  registerNewUser(data: {
    name: string;
    phone: string;
    email?: string;
    storeName?: string;
    pin?: string;
    password?: string;
    role?: 'Owner' | 'Manager' | 'Cashier';
  }): UserProfile {
    const cleanPhone = data.phone.trim();
    const cleanEmail = (data.email || '').trim().toLowerCase();
    const cleanName = data.name.trim() || cleanEmail.split('@')[0] || 'Store Owner';
    const cleanStore = (data.storeName || '').trim();
    const cleanPin = (data.pin || '1234').trim();
    const cleanPassword = data.password?.trim();
    const role = data.role || 'Owner';

    // Clear any previous active user session from local storage so new user gets an isolated fresh slate
    localStorage.removeItem(STORAGE_KEYS.BILLS);
    localStorage.removeItem(STORAGE_KEYS.CASHBOOK);
    localStorage.removeItem(STORAGE_KEYS.DUES);
    localStorage.removeItem(STORAGE_KEYS.PURCHASES);

    const baseSettings = this.getSettings();
    const newSettings: ThermalPrinterSettings = {
      ...baseSettings,
      storeName: cleanStore || 'My Store',
      storePhone: cleanPhone,
      storeAddress: '',
      footerNote: 'Thank you for shopping with us! Visit again.',
    };

    const newVault: AccountVaultData = {
      identifier: cleanEmail || cleanPhone || `user_${Date.now()}`,
      phone: cleanPhone,
      email: cleanEmail,
      name: cleanName,
      role: role,
      pin: cleanPin,
      password: cleanPassword,
      isAppLockEnabled: false,
      settings: newSettings,
      bills: [],
      cashEntries: [],
      customerDues: [],
      purchaseTrips: [],
      products: this.getProducts(),
      lastActive: Date.now(),
    };

    // Save to account vault and sync
    this.saveToAccountVault(newVault);

    // Set this as the active session in localStorage
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(newSettings));
    localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify([]));

    const newProfile: UserProfile = {
      email: cleanEmail,
      name: cleanName,
      phone: cleanPhone,
      role: role,
      pin: cleanPin,
      password: cleanPassword,
      isLoggedIn: true,
      loginTime: Date.now(),
      loginMethod: cleanEmail && cleanPassword ? 'email_password' : 'otp',
      otpVerified: true,
      isAppLockEnabled: false,
    };

    this.saveUserProfile(newProfile);
    return newProfile;
  }

  logoutUser(): UserProfile {
    // Before logging out, sync active data to user's vault if logged in
    this.syncActiveAccountVault();
    const loggedOut: UserProfile = {
      ...DEFAULT_USER,
      isLoggedIn: false,
    };
    // Clear active session items in localStorage so next/new visitor sees an empty fresh slate
    localStorage.removeItem(STORAGE_KEYS.BILLS);
    localStorage.removeItem(STORAGE_KEYS.CASHBOOK);
    localStorage.removeItem(STORAGE_KEYS.DUES);
    localStorage.removeItem(STORAGE_KEYS.PURCHASES);
    localStorage.removeItem(STORAGE_KEYS.PURCHASE_NOTES);
    localStorage.removeItem(STORAGE_KEYS.SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.SYNCED_BARCODES);
    localStorage.removeItem('thermal_pos_store_owner_email');
    this.saveUserProfile(loggedOut);
    return loggedOut;
  }

  updateUserSecurity(updates: Partial<UserProfile>): UserProfile {
    const current = this.getUserProfile();
    const updated: UserProfile = {
      ...current,
      ...updates,
    };
    this.saveUserProfile(updated);
    this.syncActiveAccountVault(updated);
    return updated;
  }

  verifyPin(enteredPin: string): boolean {
    const profile = this.getUserProfile();
    const currentPin = profile.pin || '1234';
    return enteredPin.trim() === currentPin.trim();
  }

  resetPin(emailOrPhone: string, newPin: string): boolean {
    const profile = this.getUserProfile();
    const target = emailOrPhone.trim().toLowerCase().replace(/[\s+-]/g, '');
    const currentEmail = (profile.email || '').toLowerCase().replace(/[\s+-]/g, '');
    const currentPhone = (profile.phone || '').toLowerCase().replace(/[\s+-]/g, '');

    if (target === currentEmail || target === currentPhone) {
      this.updateUserSecurity({ pin: newPin.trim() });
      return true;
    }
    return false;
  }

  // --- SAVED PRINTER ---
  getSavedPrinter(): SavedPrinterInfo | null {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SAVED_PRINTER);
      if (data) {
        const parsed = JSON.parse(data);
        if (parsed && parsed.name) {
          return parsed;
        }
      }
      // Default to user's printer model 4B-2034PA-1B0D so Bluetooth connects to it instantly
      const defaultPrinter: SavedPrinterInfo = {
        id: 'dev-4b-2034pa-1b0d',
        name: '4B-2034PA-1B0D',
        macAddress: 'E0:6E:41:12:1B:0D',
        type: 'bluetooth',
        savedAt: Date.now(),
      };
      return defaultPrinter;
    } catch {
      return {
        id: 'dev-4b-2034pa-1b0d',
        name: '4B-2034PA-1B0D',
        macAddress: 'E0:6E:41:12:1B:0D',
        type: 'bluetooth',
        savedAt: Date.now(),
      };
    }
  }

  saveSavedPrinter(info: SavedPrinterInfo): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SAVED_PRINTER, JSON.stringify(info));
      this.savePairedPrinter(info);
    } catch (e) {
      console.error('Failed to save printer info:', e);
    }
  }

  clearSavedPrinter(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.SAVED_PRINTER);
    } catch (e) {
      console.error('Failed to clear saved printer:', e);
    }
  }

  // --- PAIRED PRINTERS LIST (VYAPAR STYLE) ---
  getPairedPrinters(): SavedPrinterInfo[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PAIRED_PRINTERS);
      let list: SavedPrinterInfo[] = [];
      if (raw) {
        list = JSON.parse(raw);
      }
      
      // Ensure 4B-2034PA-1B0D is ALWAYS the top prioritized device
      const targetName = '4B-2034PA-1B0D';
      const targetIndex = list.findIndex(
        (p) => p.name?.toUpperCase() === targetName.toUpperCase() || p.id === 'dev-4b-2034pa-1b0d'
      );

      const primaryDevice: SavedPrinterInfo =
        targetIndex >= 0
          ? list[targetIndex]
          : {
              id: 'dev-4b-2034pa-1b0d',
              name: '4B-2034PA-1B0D',
              macAddress: 'E0:6E:41:12:1B:0D',
              type: 'bluetooth',
              savedAt: Date.now(),
            };

      const others = list.filter(
        (p, idx) =>
          idx !== targetIndex &&
          p.name?.toUpperCase() !== targetName.toUpperCase() &&
          p.id !== 'dev-4b-2034pa-1b0d'
      );

      const result = [primaryDevice, ...others];
      return result;
    } catch {
      return [
        {
          id: 'dev-4b-2034pa-1b0d',
          name: '4B-2034PA-1B0D',
          macAddress: 'E0:6E:41:12:1B:0D',
          type: 'bluetooth',
          savedAt: Date.now(),
        },
      ];
    }
  }

  savePairedPrinter(info: SavedPrinterInfo): SavedPrinterInfo[] {
    try {
      const list = this.getPairedPrinters();
      const existingIdx = list.findIndex(
        (p) => p.id === info.id || (p.macAddress && info.macAddress && p.macAddress === info.macAddress) || (p.name && info.name && p.name === info.name)
      );
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...info, savedAt: Date.now() };
      } else {
        list.unshift(info);
      }
      localStorage.setItem(STORAGE_KEYS.PAIRED_PRINTERS, JSON.stringify(list));
      return list;
    } catch (e) {
      console.error('Failed to update paired printers:', e);
      return [];
    }
  }

  removePairedPrinter(id: string): SavedPrinterInfo[] {
    try {
      const list = this.getPairedPrinters().filter((p) => p.id !== id);
      localStorage.setItem(STORAGE_KEYS.PAIRED_PRINTERS, JSON.stringify(list));
      const active = this.getSavedPrinter();
      if (active && active.id === id) {
        this.clearSavedPrinter();
      }
      return list;
    } catch {
      return [];
    }
  }

  // --- LANGUAGE SETTINGS ---
  getLanguage(): Language {
    try {
      // Ensure initial opening page starts in English as requested
      if (localStorage.getItem('simple_pos_default_lang_en_v5') !== 'done') {
        localStorage.setItem('simple_pos_default_lang_en_v5', 'done');
        localStorage.setItem(STORAGE_KEYS.LANG, 'en');
        localStorage.setItem('simple_pos_language_explicit', 'true');
        return 'en';
      }

      const explicit = localStorage.getItem('simple_pos_language_explicit');
      const lang = localStorage.getItem(STORAGE_KEYS.LANG);
      if (explicit === 'true' && (lang === 'en' || lang === 'bn' || lang === 'hi')) {
        return lang;
      }
      if (lang === 'en' || lang === 'bn' || lang === 'hi') {
        return lang;
      }
      return 'en'; // Default to English as requested
    } catch {
      return 'en';
    }
  }

  setLanguage(lang: Language): void {
    try {
      localStorage.setItem('simple_pos_language_explicit', 'true');
      localStorage.setItem(STORAGE_KEYS.LANG, lang);
    } catch (e) {
      console.error('Failed to save language:', e);
    }
  }

  // --- STOCK PURCHASE / SHOPPING TRIPS ---
  getPurchaseTrips(): PurchaseTrip[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PURCHASES);
      if (!data) {
        return [];
      }
      const parsed: PurchaseTrip[] = JSON.parse(data);
      if (Array.isArray(parsed)) {
        return parsed;
      }
      return [];
    } catch {
      return [];
    }
  }

  savePurchaseTrips(trips: PurchaseTrip[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(trips));
      this.syncActiveAccountVault();
    } catch (e) {
      console.error('Failed to save purchase trips:', e);
    }
  }

  savePurchaseTripsFromRemote(trips: PurchaseTrip[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(trips));
    } catch {}
  }

  createPurchaseTrip(
    title: string,
    initialCash: number,
    marketLocation?: string,
    note?: string
  ): PurchaseTrip {
    const trips = this.getPurchaseTrips();
    const now = Date.now();
    const newTrip: PurchaseTrip = {
      id: 'trip-' + now,
      title: title.trim(),
      marketLocation: marketLocation?.trim() || '',
      dateFormatted: new Date(now).toLocaleDateString(),
      timestamp: now,
      initialCash: Math.max(0, initialCash),
      expenses: [],
      totalSpent: 0,
      remainingCash: Math.max(0, initialCash),
      status: 'active',
      note: note?.trim() || '',
    };

    trips.unshift(newTrip);
    this.savePurchaseTrips(trips);
    return newTrip;
  }

  addExpenseToTrip(
    tripId: string,
    item: Omit<PurchaseExpenseItem, 'id' | 'timestamp' | 'dateFormatted'>
  ): PurchaseTrip | null {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return null;

    const now = Date.now();
    const newExpense: PurchaseExpenseItem = {
      ...item,
      id: 'exp-' + now,
      timestamp: now,
      dateFormatted:
        new Date(now).toLocaleDateString() +
        ' ' +
        new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    trip.expenses = trip.expenses || [];
    trip.expenses.unshift(newExpense);

    // Recompute totals
    trip.totalSpent = trip.expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
    trip.remainingCash = trip.initialCash - trip.totalSpent;

    this.savePurchaseTrips(trips);
    return trip;
  }

  deleteExpenseFromTrip(tripId: string, expenseId: string): PurchaseTrip | null {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return null;

    trip.expenses = trip.expenses.filter((e) => e.id !== expenseId);
    trip.totalSpent = trip.expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
    trip.remainingCash = trip.initialCash - trip.totalSpent;

    this.savePurchaseTrips(trips);
    return trip;
  }

  updateTripStatus(tripId: string, status: 'active' | 'completed'): PurchaseTrip | null {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return null;

    trip.status = status;
    this.savePurchaseTrips(trips);
    return trip;
  }

  updatePurchaseTrip(
    tripId: string,
    updates: {
      title?: string;
      initialCash?: number;
      marketLocation?: string;
      note?: string;
    }
  ): PurchaseTrip | null {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return null;

    if (updates.title !== undefined) trip.title = updates.title.trim();
    if (updates.marketLocation !== undefined) trip.marketLocation = updates.marketLocation.trim();
    if (updates.note !== undefined) trip.note = updates.note.trim();
    if (updates.initialCash !== undefined) {
      trip.initialCash = Math.max(0, updates.initialCash);
    }

    // Recalculate totals
    trip.totalSpent = (trip.expenses || []).reduce((sum, e) => sum + (e.amount || 0), 0);
    trip.remainingCash = trip.initialCash - trip.totalSpent;

    this.savePurchaseTrips(trips);
    return trip;
  }

  addCashToTrip(tripId: string, additionalCash: number): PurchaseTrip | null {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return null;

    trip.initialCash = Math.max(0, trip.initialCash + additionalCash);
    trip.totalSpent = (trip.expenses || []).reduce((sum, e) => sum + (e.amount || 0), 0);
    trip.remainingCash = trip.initialCash - trip.totalSpent;

    this.savePurchaseTrips(trips);
    return trip;
  }

  setTripSyncedCashEntry(tripId: string, cashEntryId: string): void {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;

    trip.syncedCashEntryId = cashEntryId;
    this.savePurchaseTrips(trips);
  }

  deletePurchaseTrip(tripId: string): void {
    const trips = this.getPurchaseTrips();
    const trip = trips.find((t) => t.id === tripId);
    if (trip) {
      this.addToRecycleBin({
        id: trip.id,
        entityType: 'purchase_trip',
        title: trip.title || trip.marketLocation || 'Supplier Purchase',
        storeId: this.getUserProfile().email || 'classic-fashion',
        storeName: this.getSettings().storeName || 'Classic Fashion',
        userEmail: this.getUserProfile().email,
        deletedAt: Date.now(),
        deletedBy: this.getUserProfile().name || 'User',
        data: trip
      });
    }
    const remaining = trips.filter((t) => t.id !== tripId);
    this.savePurchaseTrips(remaining);
  }

  // --- SHOP OUT-OF-STOCK / RESTOCK PURCHASE NOTES ---
  getPurchaseNotes(): PurchaseNoteItem[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PURCHASE_NOTES);
      if (!data) return [];
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        return parsed.filter((n: PurchaseNoteItem) => !n.isDeleted);
      }
      return [];
    } catch {
      return [];
    }
  }

  savePurchaseNotes(notes: PurchaseNoteItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PURCHASE_NOTES, JSON.stringify(notes));
      this.syncActiveAccountVault();
    } catch (e) {
      console.error('Failed to save purchase notes:', e);
    }
  }

  savePurchaseNotesFromRemote(notes: PurchaseNoteItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PURCHASE_NOTES, JSON.stringify(notes));
    } catch {}
  }

  savePurchaseNote(input: {
    id?: string;
    title: string;
    quantityNote?: string;
    note?: string;
    priority?: 'urgent' | 'normal';
    status?: 'pending' | 'bought';
  }): PurchaseNoteItem {
    const notes = this.getPurchaseNotes();
    const now = Date.now();
    const dateFormatted =
      new Date(now).toLocaleDateString() +
      ' ' +
      new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (input.id) {
      const idx = notes.findIndex((n) => n.id === input.id);
      if (idx >= 0) {
        const updated: PurchaseNoteItem = {
          ...notes[idx],
          title: input.title.trim(),
          quantityNote: input.quantityNote?.trim() || undefined,
          note: input.note?.trim() || undefined,
          priority: input.priority || notes[idx].priority || 'normal',
          status: input.status || notes[idx].status,
          updatedAt: now,
        };
        notes[idx] = updated;
        this.savePurchaseNotes(notes);
        return updated;
      }
    }

    const newItem: PurchaseNoteItem = {
      id: `pnote-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim(),
      quantityNote: input.quantityNote?.trim() || undefined,
      note: input.note?.trim() || undefined,
      priority: input.priority || 'normal',
      status: input.status || 'pending',
      createdAt: now,
      updatedAt: now,
      dateFormatted,
    };
    notes.unshift(newItem);
    this.savePurchaseNotes(notes);
    return newItem;
  }

  togglePurchaseNoteStatus(noteId: string): PurchaseNoteItem | null {
    const notes = this.getPurchaseNotes();
    const idx = notes.findIndex((n) => n.id === noteId);
    if (idx < 0) return null;
    const nextStatus = notes[idx].status === 'pending' ? 'bought' : 'pending';
    const updated: PurchaseNoteItem = {
      ...notes[idx],
      status: nextStatus,
      updatedAt: Date.now(),
    };
    notes[idx] = updated;
    this.savePurchaseNotes(notes);
    return updated;
  }

  deletePurchaseNote(noteId: string): void {
    const notes = this.getPurchaseNotes().filter((n) => n.id !== noteId);
    this.savePurchaseNotes(notes);
  }

  // --- PRODUCT STOCK & INVENTORY ---
  getProducts(): ProductStockItem[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      let list: ProductStockItem[] = [];
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          list = parsed;
        }
      }
      const deletedProds = this.getDeletedProductIds();
      return list.filter((p) => !deletedProds.has(p.id) && !p.isDeleted);
    } catch {
      return [];
    }
  }

  getSyncedBarcodes(): SyncedBarcodeEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SYNCED_BARCODES);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((b: SyncedBarcodeEntry) => !b.isDeleted && b.barcode);
    } catch {
      return [];
    }
  }

  saveSyncedBarcodes(barcodes: SyncedBarcodeEntry[]): void {
    try {
      const clean = (barcodes || []).filter((b) => !b.isDeleted && b.barcode);
      localStorage.setItem(STORAGE_KEYS.SYNCED_BARCODES, JSON.stringify(clean));
    } catch (e) {
      console.warn('Failed to save synced barcodes:', e);
    }
  }

  upsertSyncedBarcode(entry: SyncedBarcodeEntry): SyncedBarcodeEntry[] {
    const cleanCode = bengaliToEnglishDigits(entry.barcode || '').trim();
    if (!cleanCode) return this.getSyncedBarcodes();
    const list = this.getSyncedBarcodes();
    const lowerCode = cleanCode.toLowerCase();

    // Always match exact barcode first so a 1-character different SKU never overwrites an existing barcode
    let idx = list.findIndex(
      (b) => b.barcode && b.barcode.trim().toLowerCase() === lowerCode
    );
    if (idx < 0 && entry.id) {
      const idIdx = list.findIndex((b) => b.id === entry.id);
      if (
        idIdx >= 0 &&
        (!list[idIdx].barcode || list[idIdx].barcode.trim().toLowerCase() === lowerCode)
      ) {
        idx = idIdx;
      }
    }

    const sanitizedId = `bc_${cleanCode.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const resolvedId =
      idx >= 0
        ? list[idx].id
        : entry.id && !list.some((b) => b.id === entry.id)
        ? entry.id
        : sanitizedId;

    const normalized: SyncedBarcodeEntry = {
      ...entry,
      id: resolvedId,
      barcode: cleanCode,
      price: Number(entry.price) || 0,
      updatedAt: entry.updatedAt || Date.now(),
    };
    if (idx >= 0) {
      const existing = list[idx];
      list[idx] = {
        ...existing,
        ...normalized,
        productName: normalized.productName || existing.productName || '',
        price: normalized.price > 0 ? normalized.price : existing.price,
      };
    } else {
      list.unshift(normalized);
    }
    this.saveSyncedBarcodes(list);
    return list;
  }

  saveProducts(products: ProductStockItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
      this.syncActiveAccountVault();
    } catch (e) {
      console.error('Failed to save products stock:', e);
    }
  }

  saveProductsFromRemote(products: ProductStockItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    } catch {}
  }

  saveProduct(product: ProductStockItem): void {
    const products = this.getProducts();
    const idx = products.findIndex((p) => p.id === product.id);
    if (idx >= 0) {
      products[idx] = product;
    } else {
      products.unshift(product);
    }
    this.saveProducts(products);
  }

  restoreProduct(product: ProductStockItem): void {
    // 1. Remove from deleted tombstones
    try {
      const deletedSet = this.getDeletedProductIds();
      deletedSet.delete(product.id);
      localStorage.setItem(
        'thermal_pos_deleted_prod_ids_v1',
        JSON.stringify(Array.from(deletedSet))
      );
    } catch {}

    // 2. Fetch raw product list and re-add/update
    let list: ProductStockItem[] = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      if (raw) list = JSON.parse(raw);
    } catch {}

    const clean = list.filter((p) => p.id !== product.id);
    clean.unshift({
      ...product,
      isDeleted: false,
      updatedAt: Date.now()
    });
    this.saveProducts(clean);
  }

  addOrUpdateProduct(data: {
    id?: string;
    name: string;
    price: number;
    purchasePrice?: number;
    stock?: number;
    addStockDelta?: number;
    unit?: string;
    category?: string;
    barcode?: string;
    noDiscount?: boolean;
  }): ProductStockItem {
    const products = this.getProducts();
    const cleanName = data.name.trim();
    const now = Date.now();

    const cleanBarcode = bengaliToEnglishDigits(data.barcode || '').trim();
    const autoGenBarcode = (costVal?: number) => {
      const upper = cleanName.toUpperCase();
      const firstWord = upper.split(/\s+/)[0].replace(/[^A-Z]/g, '');
      let prefix = 'LN';
      if (firstWord.length >= 2) {
        const consonants = firstWord.slice(1).replace(/[AEIOU]/g, '');
        prefix = consonants.length >= 1 ? `${firstWord[0]}${consonants[0]}` : firstWord.slice(0, 2);
      } else {
        const allAlpha = upper.replace(/[^A-Z]/g, '');
        if (allAlpha.length >= 1) prefix = allAlpha.slice(0, 2);
      }
      const middle6 = String(Math.floor(100000 + Math.random() * 900000));
      const parsedCost = costVal !== undefined ? Math.round(Number(costVal)) : 0;
      if (!isNaN(parsedCost) && parsedCost > 0) {
        const costStr = String(parsedCost);
        return `${prefix}${costStr.slice(0, 1)}${middle6}${costStr.slice(1)}`;
      }
      return `${prefix}${middle6}`;
    };

    // 1. Explicit ID match ALWAYS takes priority so editing an added product updates that exact product
    let existingIdx = -1;
    if (data.id) {
      existingIdx = products.findIndex((p) => p.id === data.id);
    }
    // 2. Without an explicit ID:
    //    - If barcode/SKU is given, match ONLY by exact barcode (even 1-char difference creates a separate product & barcode)
    //    - Only match by name when no barcode is specified
    if (existingIdx < 0 && !data.id) {
      if (cleanBarcode) {
        existingIdx = products.findIndex(
          (p) => p.barcode && p.barcode.trim().toLowerCase() === cleanBarcode.toLowerCase()
        );
      } else if (cleanName) {
        existingIdx = products.findIndex(
          (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
        );
      }
    }

    if (existingIdx >= 0) {
      const existing = products[existingIdx];
      const updatedStock =
        data.addStockDelta !== undefined
          ? Math.max(0, (existing.stock || 0) + data.addStockDelta)
          : data.stock !== undefined
          ? Math.max(0, data.stock)
          : existing.stock || 0;

      const resolvedPrice =
        data.id && typeof data.price === 'number' && !isNaN(data.price) && data.price >= 0
          ? data.price
          : data.price > 0
          ? data.price
          : existing.price;

      const updated: ProductStockItem = {
        ...existing,
        name: cleanName || existing.name,
        price: resolvedPrice,
        purchasePrice:
          data.purchasePrice !== undefined ? data.purchasePrice : existing.purchasePrice,
        stock: updatedStock,
        unit: data.unit || existing.unit || 'Pcs',
        category: data.category !== undefined ? data.category : existing.category,
        noDiscount: data.noDiscount !== undefined ? data.noDiscount : existing.noDiscount,
        barcode:
          cleanBarcode ||
          existing.barcode ||
          autoGenBarcode(
            data.purchasePrice !== undefined ? data.purchasePrice : existing.purchasePrice
          ),
        updatedAt: now,
      };
      products[existingIdx] = updated;
      this.saveProducts(products);
      return updated;
    } else {
      const initialStock =
        data.addStockDelta !== undefined
          ? Math.max(0, data.addStockDelta)
          : data.stock !== undefined
          ? Math.max(0, data.stock)
          : 0;

      const newProd: ProductStockItem = {
        id: 'prod-' + now + '-' + Math.random().toString(36).substring(2, 6),
        name: cleanName,
        price: Math.max(0, data.price || 0),
        purchasePrice: data.purchasePrice,
        stock: initialStock,
        unit: data.unit || 'Pcs',
        category: data.category || '',
        noDiscount: data.noDiscount,
        barcode: cleanBarcode || autoGenBarcode(data.purchasePrice),
        updatedAt: now,
      };
      products.unshift(newProd);
      this.saveProducts(products);
      return newProd;
    }
  }

  adjustProductStock(productId: string, delta: number): ProductStockItem | null {
    const products = this.getProducts();
    const idx = products.findIndex((p) => p.id === productId);
    if (idx < 0) return null;
    products[idx].stock = Math.max(0, (products[idx].stock || 0) + delta);
    products[idx].updatedAt = Date.now();
    this.saveProducts(products);
    return products[idx];
  }

  deductStockForBill(
    items: { name: string; price: number; qty: number; productId?: string; barcode?: string }[]
  ): void {
    const products = this.getProducts();
    let changed = false;
    const now = Date.now();

    for (const item of items) {
      const cleanName = (item.name || '').trim();
      const cleanBarcode = (item.barcode || '').trim().toLowerCase();
      if (!cleanName && !item.productId && !cleanBarcode) continue;
      const idx = products.findIndex(
        (p) =>
          (item.productId && p.id === item.productId) ||
          (cleanBarcode && (p.barcode || '').trim().toLowerCase() === cleanBarcode) ||
          (cleanName && p.name.trim().toLowerCase() === cleanName.toLowerCase())
      );
      if (idx >= 0) {
        products[idx].stock = Math.max(0, (products[idx].stock || 0) - (item.qty || 1));
        products[idx].updatedAt = now;
        changed = true;
      }
      // CRITICAL: Ad-hoc items entered during billing are NOT added to the official product list.
      // Only products manually created by the user remain in the product list.
    }

    if (changed) {
      this.saveProducts(products);
    }
  }

  restoreStockForReturn(
    items: { name: string; qty: number; productId?: string; barcode?: string }[]
  ): ProductStockItem[] {
    const products = this.getProducts();
    const updatedProducts: ProductStockItem[] = [];
    let changed = false;
    const now = Date.now();

    for (const item of items) {
      const cleanName = (item.name || '').trim();
      const cleanBarcode = (item.barcode || '').trim().toLowerCase();
      const returnQty = Math.max(0, Number(item.qty) || 0);
      if (returnQty <= 0) continue;

      const idx = products.findIndex(
        (p) =>
          (item.productId && p.id === item.productId) ||
          (cleanBarcode && (p.barcode || '').trim().toLowerCase() === cleanBarcode) ||
          (cleanName && p.name.trim().toLowerCase() === cleanName.toLowerCase())
      );
      if (idx >= 0) {
        products[idx].stock = Math.max(0, (products[idx].stock || 0) + returnQty);
        products[idx].updatedAt = now;
        updatedProducts.push(products[idx]);
        changed = true;
      }
    }

    if (changed) {
      this.saveProducts(products);
    }
    return updatedProducts;
  }

  deleteProduct(productId: string): void {
    let rawList: ProductStockItem[] = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      if (raw) rawList = JSON.parse(raw);
    } catch {}

    const product =
      rawList.find((p) => p.id === productId) ||
      this.getProducts().find((p) => p.id === productId);

    if (product) {
      this.addToRecycleBin({
        id: product.id,
        entityType: 'product',
        title: product.name,
        storeId: this.getUserProfile().email || 'classic-fashion',
        storeName: this.getSettings().storeName || 'Classic Fashion',
        userEmail: this.getUserProfile().email,
        deletedAt: Date.now(),
        deletedBy: this.getUserProfile().name || 'User',
        data: product
      });
    }
    localStorage.setItem('pos_products_initialized', 'true');
    this.markProductAsDeleted(productId);
    const deletedSet = this.getDeletedProductIds();
    const products = rawList.filter((p) => p.id !== productId && !deletedSet.has(p.id));
    this.saveProducts(products);

    // Also remove any synced barcode entry linked to this deleted product
    try {
      const deletedCodeLower = (product?.barcode || '').trim().toLowerCase();
      const stillUsedByAnother =
        Boolean(deletedCodeLower) &&
        products.some((p) => (p.barcode || '').trim().toLowerCase() === deletedCodeLower);
      const currentBarcodes = this.getSyncedBarcodes();
      const filteredBarcodes = currentBarcodes.filter((b) => {
        if (b.productId === productId || b.id === `bc_${productId}`) return false;
        if (deletedCodeLower && !stillUsedByAnother && (b.barcode || '').trim().toLowerCase() === deletedCodeLower) {
          return false;
        }
        return true;
      });
      if (filteredBarcodes.length !== currentBarcodes.length) {
        this.saveSyncedBarcodes(filteredBarcodes);
      }
    } catch {}

    try {
      const profile = this.getUserProfile();
      const identifier = profile.email || profile.phone || profile.shopId || '';
      if (identifier && typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        fetch('/api/products/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, productId }),
        }).catch((e) => console.warn('Server product delete notice:', e));
      }
    } catch {}
  }

  // --- UNIT PERSISTENCE & MANAGEMENT ---
  getCustomUnits(): string[] {
    const defaultUnits = [
      'Pcs',
      'Set',
      'Meter',
      'Gaz',
      'Pair',
      'Suit',
      'Dozen',
      'Than',
      'Roll',
      'Box',
      'Packet',
      'Kg',
      'Gram',
      'Ltr',
    ];
    try {
      const saved = localStorage.getItem('simple_pos_custom_units');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const set = new Set([...defaultUnits, ...parsed]);
          return Array.from(set);
        }
      }
    } catch {}
    return defaultUnits;
  }

  addCustomUnit(unitName: string): string[] {
    const clean = (unitName || '').trim();
    if (!clean) return this.getCustomUnits();
    const current = this.getCustomUnits();
    if (!current.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      const updated = [...current, clean];
      try {
        localStorage.setItem('simple_pos_custom_units', JSON.stringify(updated));
      } catch {}
      return updated;
    }
    return current;
  }

  deleteCustomUnit(unitName: string): string[] {
    const clean = (unitName || '').trim().toLowerCase();
    const current = this.getCustomUnits();
    const updated = current.filter((u) => u.toLowerCase() !== clean);
    try {
      localStorage.setItem('simple_pos_custom_units', JSON.stringify(updated));
    } catch {}
    return updated;
  }

  // --- OFFLINE BACKUP & EXPORT (DATA SAFETY NET) ---
  exportAllDataOffline(): string {
    const backupData = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      storeName: this.getSettings().storeName || 'Shop',
      bills: this.getBills(),
      customerDues: this.getCustomerDues(),
      cashEntries: this.getCashEntries(),
      purchaseTrips: this.getPurchaseTrips(),
      purchaseNotes: this.getPurchaseNotes(),
      products: this.getProducts(),
      settings: this.getSettings(),
      user: this.getUserProfile(),
      language: this.getLanguage(),
      pairedPrinters: this.getPairedPrinters(),
      loyaltyCustomers: this.getLoyaltyCustomers(),
      shiftSessions: this.getShiftSessions(),
    };
    return JSON.stringify(backupData, null, 2);
  }

  // Trigger browser file download of backup JSON
  downloadDataBackup(): void {
    const jsonStr = this.exportAllDataOffline();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().split('T')[0];
    const settings = this.getSettings();
    const safeName = (settings.storeName || 'vyapar-pos').replace(/[^a-zA-Z0-9_-]/g, '_');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  importAllDataOffline(jsonString: string): boolean {
    try {
      const data = JSON.parse(jsonString);
      if (data.bills && Array.isArray(data.bills)) {
        localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(data.bills));
      }
      if (data.customerDues && Array.isArray(data.customerDues)) {
        localStorage.setItem(STORAGE_KEYS.DUES, JSON.stringify(data.customerDues));
      }
      if (data.cashEntries && Array.isArray(data.cashEntries)) {
        localStorage.setItem(STORAGE_KEYS.CASHBOOK, JSON.stringify(data.cashEntries));
      }
      if (data.purchaseTrips && Array.isArray(data.purchaseTrips)) {
        localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(data.purchaseTrips));
      }
      if (data.purchaseNotes && Array.isArray(data.purchaseNotes)) {
        localStorage.setItem(STORAGE_KEYS.PURCHASE_NOTES, JSON.stringify(data.purchaseNotes));
      }
      if (data.products && Array.isArray(data.products)) {
        localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(data.products));
      }
      if (data.settings && typeof data.settings === 'object') {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(data.settings));
      }
      if (data.user && typeof data.user === 'object') {
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(data.user));
      }
      if (data.pairedPrinters && Array.isArray(data.pairedPrinters)) {
        localStorage.setItem(STORAGE_KEYS.PAIRED_PRINTERS, JSON.stringify(data.pairedPrinters));
      }
      if (data.loyaltyCustomers && Array.isArray(data.loyaltyCustomers)) {
        localStorage.setItem(STORAGE_KEYS.LOYALTY_CUSTOMERS, JSON.stringify(data.loyaltyCustomers));
      }
      if (data.shiftSessions && Array.isArray(data.shiftSessions)) {
        localStorage.setItem(STORAGE_KEYS.SHIFTS, JSON.stringify(data.shiftSessions));
      }
      return true;
    } catch {
      return false;
    }
  }
  // --- BARCODE CUSTOM DESIGN PREFERENCES ---
  getBarcodeCustomDesign(): Partial<BarcodeLabelConfig> | null {
    try {
      const raw = localStorage.getItem('pos_barcode_custom_design_v2');
      if (raw) {
        return JSON.parse(raw);
      }
      return null;
    } catch {
      return null;
    }
  }

  saveBarcodeCustomDesign(design: Partial<BarcodeLabelConfig>): void {
    try {
      const existing = this.getBarcodeCustomDesign() || {};
      localStorage.setItem('pos_barcode_custom_design_v2', JSON.stringify({ ...existing, ...design }));
    } catch (e) {
      console.warn('Failed to save barcode custom design:', e);
    }
  }

  // --- PERMANENT BARCODE LABEL PRINTER PREFERENCES ---
  getBarcodePrinterPreferences(): BarcodePrinterPreferences {
    const defaults: BarcodePrinterPreferences = {
      paperRollWidth: '50mm_label',
      printerProtocol: 'tspl',
      darknessMode: 'dark',
      invertPolarity: true,
    };
    try {
      const raw = localStorage.getItem('pos_barcode_printer_preferences_v2') || localStorage.getItem('pos_barcode_printer_preferences_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          paperRollWidth: (parsed.paperRollWidth === '50mm_label' || parsed.paperRollWidth === '58mm' || parsed.paperRollWidth === '80mm')
            ? parsed.paperRollWidth
            : defaults.paperRollWidth,
          printerProtocol: (parsed.printerProtocol === 'tspl' || parsed.printerProtocol === 'escpos')
            ? parsed.printerProtocol
            : defaults.printerProtocol,
          darknessMode: (parsed.darknessMode === 'normal' || parsed.darknessMode === 'dark' || parsed.darknessMode === 'extra_dark')
            ? parsed.darknessMode
            : defaults.darknessMode,
          invertPolarity: typeof parsed.invertPolarity === 'boolean'
            ? parsed.invertPolarity
            : defaults.invertPolarity,
        };
      }
    } catch (e) {
      console.warn('Failed to read barcode printer preferences from localStorage:', e);
    }
    return defaults;
  }

  saveBarcodePrinterPreferences(prefs: Partial<BarcodePrinterPreferences>): void {
    try {
      const current = this.getBarcodePrinterPreferences();
      const updated: BarcodePrinterPreferences = { ...current, ...prefs };
      localStorage.setItem('pos_barcode_printer_preferences_v2', JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to save barcode printer preferences to localStorage:', e);
    }
  }

  resetBarcodePrinterPreferences(): BarcodePrinterPreferences {
    const defaults: BarcodePrinterPreferences = {
      paperRollWidth: '50mm_label',
      printerProtocol: 'tspl',
      darknessMode: 'dark',
      invertPolarity: true,
    };
    try {
      localStorage.setItem('pos_barcode_printer_preferences_v2', JSON.stringify(defaults));
    } catch (e) {
      console.warn('Failed to reset barcode printer preferences:', e);
    }
    return defaults;
  }

  // --- BARCODE SCANNING & DUPLICATE PROTECTION PREFERENCES ---
  getBarcodeScanPreferences(): BarcodeScanPreferences {
    const defaults: BarcodeScanPreferences = {
      duplicateMode: 'ask', // 'ask' | 'prevent' | 'cooldown'
      cooldownSeconds: 3.5,
      beepOnDuplicate: true,
    };
    try {
      const raw = localStorage.getItem('pos_barcode_scan_preferences_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          duplicateMode:
            parsed.duplicateMode === 'prevent' ||
            parsed.duplicateMode === 'cooldown' ||
            parsed.duplicateMode === 'ask'
              ? parsed.duplicateMode
              : defaults.duplicateMode,
          cooldownSeconds:
            typeof parsed.cooldownSeconds === 'number' && parsed.cooldownSeconds >= 1
              ? parsed.cooldownSeconds
              : defaults.cooldownSeconds,
          beepOnDuplicate:
            typeof parsed.beepOnDuplicate === 'boolean'
              ? parsed.beepOnDuplicate
              : defaults.beepOnDuplicate,
        };
      }
    } catch (e) {
      console.warn('Failed to read barcode scan preferences:', e);
    }
    return defaults;
  }

  saveBarcodeScanPreferences(prefs: Partial<BarcodeScanPreferences>): void {
    try {
      const current = this.getBarcodeScanPreferences();
      const updated: BarcodeScanPreferences = { ...current, ...prefs };
      localStorage.setItem('pos_barcode_scan_preferences_v1', JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to save barcode scan preferences:', e);
    }
  }

  // ====================================================
  // STAFF MANAGEMENT & BIOMETRIC ATTENDANCE
  // ====================================================
  getStaffMembers(): StaffMember[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STAFF);
      if (raw) {
        const parsed: StaffMember[] = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Ensure every staff member has operatorCode and pin for Vishal Market style POS
          return parsed.map((s, idx) => ({
            ...s,
            operatorCode: s.operatorCode || `OP-${String(idx + 1).padStart(2, '0')}`,
            pin: s.pin || '1234',
            permissions: s.permissions || {
              canCreateBills: true,
              canManageDues: true,
              canManageInventory: s.role === 'manager',
              canViewProfit: s.role === 'manager',
              canDeleteInvoices: s.role === 'manager',
            },
          }));
        }
      }
    } catch (e) {
      console.warn('Failed to load staff members:', e);
    }
    // Default initial staff if none exists (Vishal Mega Mart style Operator IDs & PINs)
    const defaultStaff: StaffMember[] = [
      {
        id: 'staff-1',
        name: 'মো: রহিম মিয়া',
        phone: '01712-345678',
        operatorCode: 'OP-01',
        pin: '1234',
        designation: 'প্রধান ক্যাশিয়ার ও ম্যানেজার',
        role: 'cashier',
        joiningDate: '2024-01-01',
        monthlySalary: 15000,
        monthlyAllowedLeaves: 4,
        workingShift: '09:00 AM - 08:30 PM',
        fingerprintEnrolled: true,
        fingerprintId: 'bio-fp-001',
        fingerprintName: 'ডান হাতের বৃদ্ধাঙ্গুল',
        avatarColor: 'from-blue-500 to-indigo-600',
        isActive: true,
        createdAt: Date.now() - 90 * 86400000,
        permissions: {
          canCreateBills: true,
          canManageDues: true,
          canManageInventory: true,
          canViewProfit: false,
          canDeleteInvoices: false,
        },
      },
      {
        id: 'staff-2',
        name: 'আল-আমিন হোসেন',
        phone: '01823-456789',
        operatorCode: 'OP-02',
        pin: '1234',
        designation: 'সিনিয়র সেলসম্যান ও ক্যাশিয়ার',
        role: 'salesperson',
        joiningDate: '2024-02-15',
        monthlySalary: 14000,
        monthlyAllowedLeaves: 4,
        workingShift: '09:30 AM - 09:00 PM',
        fingerprintEnrolled: true,
        fingerprintId: 'bio-fp-002',
        fingerprintName: 'বাম হাতের তর্জনী',
        avatarColor: 'from-emerald-500 to-teal-600',
        isActive: true,
        createdAt: Date.now() - 60 * 86400000,
        permissions: {
          canCreateBills: true,
          canManageDues: true,
          canManageInventory: true,
          canViewProfit: false,
          canDeleteInvoices: false,
        },
      },
      {
        id: 'staff-3',
        name: 'শামীম রেজা',
        phone: '01934-567890',
        operatorCode: 'OP-03',
        pin: '1234',
        designation: 'দোকান সহকারী ও কাউন্টার স্টাফ',
        role: 'helper',
        joiningDate: '2024-03-01',
        monthlySalary: 12000,
        monthlyAllowedLeaves: 4,
        workingShift: '10:00 AM - 09:00 PM',
        fingerprintEnrolled: false,
        avatarColor: 'from-amber-500 to-orange-600',
        isActive: true,
        createdAt: Date.now() - 30 * 86400000,
        permissions: {
          canCreateBills: true,
          canManageDues: false,
          canManageInventory: false,
          canViewProfit: false,
          canDeleteInvoices: false,
        },
      },
    ];
    this.saveStaffMembersList(defaultStaff);
    return defaultStaff;
  }

  saveStaffMembersList(list: StaffMember[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.STAFF, JSON.stringify(list));
      this.syncActiveAccountVault();
    } catch (e) {
      console.warn('Failed to save staff members:', e);
    }
  }

  saveStaffMember(staff: StaffMember): void {
    const list = this.getStaffMembers();
    const idx = list.findIndex((s) => s.id === staff.id);
    if (idx >= 0) {
      list[idx] = staff;
    } else {
      list.push(staff);
    }
    this.saveStaffMembersList(list);

    try {
      const profile = this.getUserProfile();
      const ownerId = profile.ownerEmail || profile.storeId || profile.email || '';
      if (ownerId && typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        fetch('/api/staff/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ownerIdentifier: ownerId, staff }),
        }).catch(() => {});
      }
    } catch {}
  }

  deleteStaffMember(id: string): void {
    const list = this.getStaffMembers().filter((s) => s.id !== id);
    this.saveStaffMembersList(list);
  }

  loginStaffByPin(identifier: string, pin: string): { success: boolean; staff?: StaffMember; message?: string } {
    const list = this.getStaffMembers();
    const cleanId = identifier.trim().toLowerCase();
    const cleanPin = pin.trim();

    const matched = list.find((s) => {
      const matchOp = s.operatorCode && s.operatorCode.trim().toLowerCase() === cleanId;
      const matchId = s.id.toLowerCase() === cleanId;
      const matchName = s.name.trim().toLowerCase() === cleanId;
      const matchPhone = (s.phone || '').trim().replace(/[^0-9]/g, '') === cleanId.replace(/[^0-9]/g, '');
      return matchOp || matchId || matchName || matchPhone;
    });

    if (!matched) {
      return { success: false, message: 'অপারেটর বা স্টাফ পাওয়া যায়নি' };
    }

    const expectedPin = matched.pin || '1234';
    if (cleanPin !== expectedPin) {
      return { success: false, message: 'ভুল পিন নম্বর! সঠিক ৪-সংখ্যার পিন দিন।' };
    }

    // Set active cashier profile while strictly anchoring to the owner's master account
    const currentProfile = this.getUserProfile();
    const storedOwnerEmail =
      currentProfile.ownerEmail ||
      (currentProfile.role !== 'Staff' && currentProfile.role !== 'Cashier' && currentProfile.email ? currentProfile.email : '') ||
      (typeof window !== 'undefined' ? localStorage.getItem('thermal_pos_store_owner_email') : '') ||
      'uddinfahad89@gmail.com';

    const cleanOwnerEmail = storedOwnerEmail.trim().toLowerCase();
    if (cleanOwnerEmail && typeof window !== 'undefined') {
      localStorage.setItem('thermal_pos_store_owner_email', cleanOwnerEmail);
    }

    const updatedProfile: UserProfile = {
      ...currentProfile,
      name: matched.name,
      email: matched.email || cleanOwnerEmail,
      phone: matched.phone || currentProfile.phone,
      role: 'Staff',
      staffId: matched.id,
      operatorCode: matched.operatorCode || 'OP-01',
      ownerEmail: cleanOwnerEmail,
      storeId: (currentProfile.storeId || currentProfile.shopId || cleanOwnerEmail).trim().toLowerCase(),
      storeName: currentProfile.storeName || this.getSettings().storeName || 'Classic Fashion',
      isLoggedIn: true,
      permissions: matched.permissions,
      loginTime: Date.now(),
    };
    this.saveUserProfile(updatedProfile);
    return { success: true, staff: matched };
  }

  getActiveCashierName(profile?: UserProfile, settings?: ThermalPrinterSettings): string {
    const prof = profile || this.getUserProfile();
    const sett = settings || this.getSettings();
    if (prof.role === 'Staff') {
      return prof.name?.trim() || sett.defaultCashierName?.trim() || 'Counter Staff';
    }
    return sett.defaultCashierName?.trim() || prof.name?.trim() || 'Counter Staff';
  }

  getAttendanceRecords(filter?: { date?: string; month?: string; staffId?: string }): AttendanceRecord[] {
    let records: AttendanceRecord[] = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ATTENDANCE);
      if (raw) {
        records = JSON.parse(raw);
      }
    } catch (e) {
      console.warn('Failed to load attendance records:', e);
    }

    if (records.length === 0) {
      // Seed sample attendance for today & recent days
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      records = [
        {
          id: 'att-seed-1',
          staffId: 'staff-1',
          staffName: 'মো: রহিম মিয়া',
          date: todayStr,
          status: 'present',
          checkInTime: '08:55 AM',
          checkOutTime: '08:30 PM',
          verificationMethod: 'fingerprint',
          timestamp: Date.now() - 3600000,
        },
        {
          id: 'att-seed-2',
          staffId: 'staff-2',
          staffName: 'আল-আমিন হোসেন',
          date: todayStr,
          status: 'present',
          checkInTime: '09:15 AM',
          verificationMethod: 'biometric_device',
          timestamp: Date.now() - 1800000,
        },
      ];
      this.saveAttendanceRecordsList(records);
    }

    if (filter) {
      if (filter.date) {
        records = records.filter((r) => r.date === filter.date);
      }
      if (filter.month) {
        records = records.filter((r) => r.date.startsWith(filter.month!));
      }
      if (filter.staffId) {
        records = records.filter((r) => r.staffId === filter.staffId);
      }
    }

    return records.sort((a, b) => b.timestamp - a.timestamp);
  }

  saveAttendanceRecordsList(records: AttendanceRecord[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(records));
    } catch (e) {
      console.warn('Failed to save attendance records:', e);
    }
  }

  recordAttendance(record: AttendanceRecord): AttendanceRecord {
    const records = this.getAttendanceRecords();
    const existingIdx = records.findIndex(
      (r) => r.staffId === record.staffId && r.date === record.date
    );
    if (existingIdx >= 0) {
      records[existingIdx] = {
        ...records[existingIdx],
        ...record,
        id: records[existingIdx].id,
      };
    } else {
      records.unshift(record);
    }
    this.saveAttendanceRecordsList(records);
    return record;
  }

  deleteAttendanceRecord(id: string): void {
    const records = this.getAttendanceRecords().filter((r) => r.id !== id);
    this.saveAttendanceRecordsList(records);
  }

  calculateStaffSalary(
    staffId: string,
    monthStr: string, // YYYY-MM
    options?: {
      bonus?: number;
      advance?: number;
      overtimeHours?: number;
      overtimeRatePerHour?: number;
    }
  ): StaffSalaryCalculation {
    const staff = this.getStaffMembers().find((s) => s.id === staffId);
    const staffName = staff ? staff.name : 'Unknown Staff';
    const baseSalary = staff ? staff.monthlySalary : 0;
    const allowedLeaves = staff ? (staff.monthlyAllowedLeaves ?? 4) : 4;

    const [year, month] = monthStr.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate(); // Days in month (28..31)

    // Daily salary rate
    const dailyRate = Math.round(baseSalary / daysInMonth);

    // Get attendance records for this month
    const monthRecords = this.getAttendanceRecords({ month: monthStr, staffId });

    const absentDates: string[] = [];
    let presentDays = 0;
    let absentDays = 0;
    let paidLeaveDays = 0;
    let halfDays = 0;

    monthRecords.forEach((r) => {
      if (r.status === 'present') presentDays++;
      else if (r.status === 'absent') {
        absentDays++;
        if (!absentDates.includes(r.date)) absentDates.push(r.date);
      }
      else if (r.status === 'leave') paidLeaveDays++;
      else if (r.status === 'half_day') halfDays++;
    });

    // Unpaid deduction:
    // If absent 1 day -> automatically deducts 1 day's daily rate
    // If half-day -> deducts 0.5 day's daily rate
    // The 4 allowed leaves per month are paid
    const unpaidDeductionDays = absentDays + halfDays * 0.5;
    const absentDeductionAmount = Math.round(unpaidDeductionDays * dailyRate);

    const overtimeHours = options?.overtimeHours || 0;
    const overtimeRate = options?.overtimeRatePerHour || Math.round(dailyRate / 9);
    const overtimeAmount = Math.round(overtimeHours * overtimeRate);
    const bonusAmount = options?.bonus || 0;
    const advanceDeduction = options?.advance || 0;

    const netPayableSalary = Math.max(
      0,
      baseSalary - absentDeductionAmount + overtimeAmount + bonusAmount - advanceDeduction
    );

    return {
      staffId,
      staffName,
      month: monthStr,
      totalDaysInMonth: daysInMonth,
      baseMonthlySalary: baseSalary,
      dailyRate,
      allowedLeaves,
      presentDays,
      absentDays,
      paidLeaveDays,
      halfDays,
      unpaidDeductionDays,
      absentDeductionAmount,
      absentDates: absentDates.sort(),
      overtimeHours,
      overtimeAmount,
      bonusAmount,
      advanceDeduction,
      netPayableSalary,
    };
  }

  // ----------------------------------------------------
  // HELD / PARKED BILLS (MALL COUNTER MULTI-CUSTOMER QUEUE)
  // ----------------------------------------------------
  getHeldBills(): HeldBill[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.HELD_BILLS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        : [];
    } catch {
      return [];
    }
  }

  saveHeldBill(held: Omit<HeldBill, 'id' | 'holdCode' | 'createdAt'>): HeldBill {
    const list = this.getHeldBills();
    const nextNum = list.length + 1;
    const item: HeldBill = {
      ...held,
      id: `hold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      holdCode: `H-${String(nextNum).padStart(2, '0')}`,
      createdAt: Date.now(),
    };
    const updated = [item, ...list];
    try {
      localStorage.setItem(STORAGE_KEYS.HELD_BILLS, JSON.stringify(updated));
    } catch {}
    return item;
  }

  deleteHeldBill(id: string): HeldBill[] {
    const updated = this.getHeldBills().filter((h) => h.id !== id);
    try {
      localStorage.setItem(STORAGE_KEYS.HELD_BILLS, JSON.stringify(updated));
    } catch {}
    return updated;
  }

  // ----------------------------------------------------
  // CASHIER SHIFT & REGISTER DRAWER SESSIONS (OPEN / X / Z-REPORT)
  // ----------------------------------------------------
  getShiftSessions(): ShiftRegisterSession[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SHIFTS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.sort((a, b) => (b.openedAt || 0) - (a.openedAt || 0))
        : [];
    } catch {
      return [];
    }
  }

  saveShiftSessions(sessions: ShiftRegisterSession[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SHIFTS, JSON.stringify(sessions.slice(0, 60)));
    } catch {}
  }

  getActiveShift(): ShiftRegisterSession | null {
    return this.getShiftSessions().find((s) => s.status === 'open') || null;
  }

  openShiftSession(
    openingCash: number,
    cashierName: string,
    operatorCode: string,
    counterName: string
  ): ShiftRegisterSession {
    const list = this.getShiftSessions();
    const session: ShiftRegisterSession = {
      id: `shift-${Date.now()}`,
      counterName: counterName || '',
      cashierName: cashierName || 'Counter Staff',
      operatorCode: operatorCode || 'OP-01',
      openedAt: Date.now(),
      openingCash: Math.max(0, Number(openingCash) || 0),
      status: 'open',
    };
    this.saveShiftSessions([session, ...list]);
    return session;
  }

  closeShiftSession(
    id: string,
    actualCashCounted: number,
    summary: {
      totalBills: number;
      cashSales: number;
      upiSales: number;
      cardSales: number;
      dueSales: number;
      returnsTotal: number;
      expectedCashInDrawer: number;
    },
    notes?: string
  ): ShiftRegisterSession | null {
    const list = this.getShiftSessions();
    const idx = list.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const variance = Math.round((actualCashCounted - summary.expectedCashInDrawer) * 100) / 100;
    const closed: ShiftRegisterSession = {
      ...list[idx],
      status: 'closed',
      closedAt: Date.now(),
      totalBills: summary.totalBills,
      cashSales: summary.cashSales,
      upiSales: summary.upiSales,
      cardSales: summary.cardSales,
      dueSales: summary.dueSales,
      returnsTotal: summary.returnsTotal,
      expectedCashInDrawer: summary.expectedCashInDrawer,
      actualCashCounted,
      variance,
      notes: notes?.trim() || undefined,
    };
    list[idx] = closed;
    this.saveShiftSessions(list);
    return closed;
  }

  // ----------------------------------------------------
  // CUSTOMER LOYALTY & MEMBERSHIP POINTS (PHONE CRM)
  // ----------------------------------------------------
  calculateLoyaltyTier(totalSpent: number): LoyaltyTier {
    if (totalSpent >= 50000) return 'Platinum';
    if (totalSpent >= 15000) return 'Gold';
    return 'Silver';
  }

  normalizeLoyaltyPhone(rawPhone: string): string {
    const digits = bengaliToEnglishDigits(rawPhone || '').replace(/\D/g, '');
    if (digits.length > 10) return digits.slice(-10);
    return digits;
  }

  getLoyaltyCustomers(): LoyaltyCustomer[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOYALTY_CUSTOMERS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.sort((a, b) => (b.lastVisitAt || 0) - (a.lastVisitAt || 0))
        : [];
    } catch {
      return [];
    }
  }

  saveLoyaltyCustomers(customers: LoyaltyCustomer[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.LOYALTY_CUSTOMERS, JSON.stringify(customers));
    } catch {}
  }

  getLoyaltyByPhone(phone: string): LoyaltyCustomer | null {
    const clean = this.normalizeLoyaltyPhone(phone);
    if (clean.length < 6) return null;
    return (
      this.getLoyaltyCustomers().find(
        (c) => this.normalizeLoyaltyPhone(c.phone) === clean
      ) || null
    );
  }

  upsertLoyaltyCustomer(data: {
    phone: string;
    name?: string;
    points?: number;
    totalSpent?: number;
    visitsCount?: number;
  }): LoyaltyCustomer | null {
    const cleanPhone = this.normalizeLoyaltyPhone(data.phone);
    if (cleanPhone.length < 6) return null;
    const list = this.getLoyaltyCustomers();
    const idx = list.findIndex((c) => this.normalizeLoyaltyPhone(c.phone) === cleanPhone);
    const now = Date.now();
    if (idx >= 0) {
      const totalSpent = data.totalSpent !== undefined ? data.totalSpent : list[idx].totalSpent;
      list[idx] = {
        ...list[idx],
        name: data.name?.trim() || list[idx].name,
        points: data.points !== undefined ? Math.max(0, data.points) : list[idx].points,
        totalSpent,
        visitsCount: data.visitsCount !== undefined ? data.visitsCount : list[idx].visitsCount,
        tier: this.calculateLoyaltyTier(totalSpent),
        lastVisitAt: now,
      };
      this.saveLoyaltyCustomers(list);
      return list[idx];
    } else {
      const totalSpent = Math.max(0, data.totalSpent || 0);
      const created: LoyaltyCustomer = {
        id: `loy-${cleanPhone}`,
        name: data.name?.trim() || `Customer ${cleanPhone.slice(-4)}`,
        phone: cleanPhone,
        points: Math.max(0, data.points || 0),
        totalSpent,
        visitsCount: data.visitsCount || 0,
        tier: this.calculateLoyaltyTier(totalSpent),
        lastVisitAt: now,
        createdAt: now,
      };
      this.saveLoyaltyCustomers([created, ...list]);
      return created;
    }
  }

  awardAndRedeemLoyaltyPoints(
    phone: string,
    name: string | undefined,
    spentAmount: number,
    pointsRedeemed: number = 0,
    earnRatePerPoint: number = 100
  ): { customer: LoyaltyCustomer | null; earned: number; newBalance: number } {
    const cleanPhone = this.normalizeLoyaltyPhone(phone);
    if (cleanPhone.length < 6) return { customer: null, earned: 0, newBalance: 0 };

    const settings = this.getSettings();
    const rate = Math.max(1, earnRatePerPoint || settings.loyaltyEarnPerAmount || 100);
    const earned = settings.enableLoyaltyPoints === false ? 0 : Math.floor(Math.max(0, spentAmount) / rate);

    const list = this.getLoyaltyCustomers();
    const idx = list.findIndex((c) => this.normalizeLoyaltyPhone(c.phone) === cleanPhone);
    const now = Date.now();

    if (idx >= 0) {
      const prev = list[idx];
      const nextPoints = Math.max(0, prev.points - Math.max(0, pointsRedeemed) + earned);
      const nextSpent = Math.max(0, prev.totalSpent + Math.max(0, spentAmount));
      const updated: LoyaltyCustomer = {
        ...prev,
        name: name?.trim() || prev.name,
        points: nextPoints,
        totalSpent: nextSpent,
        visitsCount: (prev.visitsCount || 0) + 1,
        tier: this.calculateLoyaltyTier(nextSpent),
        lastVisitAt: now,
      };
      list[idx] = updated;
      this.saveLoyaltyCustomers(list);
      return { customer: updated, earned, newBalance: nextPoints };
    } else {
      const created: LoyaltyCustomer = {
        id: `loy-${cleanPhone}`,
        name: name?.trim() || `Customer ${cleanPhone.slice(-4)}`,
        phone: cleanPhone,
        points: Math.max(0, earned),
        totalSpent: Math.max(0, spentAmount),
        visitsCount: 1,
        tier: this.calculateLoyaltyTier(Math.max(0, spentAmount)),
        lastVisitAt: now,
        createdAt: now,
      };
      this.saveLoyaltyCustomers([created, ...list]);
      return { customer: created, earned, newBalance: created.points };
    }
  }

  adjustLoyaltyPoints(id: string, deltaPoints: number): LoyaltyCustomer | null {
    const list = this.getLoyaltyCustomers();
    const idx = list.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    list[idx] = {
      ...list[idx],
      points: Math.max(0, list[idx].points + deltaPoints),
      lastVisitAt: Date.now(),
    };
    this.saveLoyaltyCustomers(list);
    return list[idx];
  }
}

export type BarcodeScanDuplicateMode = 'ask' | 'prevent' | 'cooldown';

export interface BarcodeScanPreferences {
  duplicateMode: BarcodeScanDuplicateMode;
  cooldownSeconds: number;
  beepOnDuplicate: boolean;
}

export interface BarcodePrinterPreferences {
  paperRollWidth: '50mm_label' | '58mm' | '80mm';
  printerProtocol: 'escpos' | 'tspl';
  darknessMode: 'normal' | 'dark' | 'extra_dark';
  invertPolarity: boolean;
}

export const storageService = new StorageService();

