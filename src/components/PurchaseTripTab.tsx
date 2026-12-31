import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ShoppingBag,
  Plus,
  Trash2,
  Printer,
  ChevronDown,
  ChevronUp,
  Store,
  MapPin,
  Clock,
  CheckCircle2,
  ArrowRight,
  TrendingDown,
  DollarSign,
  Wallet,
  AlertCircle,
  Truck,
  Coffee,
  Package,
  Layers,
  FileSpreadsheet,
  Edit2,
  Coins,
  Calculator,
  Search,
  X,
  FileText,
  Tag,
  ArrowUpRight,
  Check,
  MoreVertical,
  Camera,
  StickyNote,
  Share2,
  AlertTriangle,
} from 'lucide-react';
import {
  PurchaseTrip,
  PurchaseExpenseItem,
  PurchaseExpenseCategory,
  PurchaseNoteItem,
  ThermalPrinterSettings,
  Language,
  BillInvoice,
} from '../types';
import { translations, getCategoryBadge } from '../utils/i18n';
import { KhatabookEntryModal, KhatabookEntryPayload } from './KhatabookEntryModal';
import { useBackHandler } from '../utils/useBackHandler';
import { openExternalUrlSafe } from '../utils/whatsappHelper';
import { thermalPrinterService } from '../services/thermalPrinterService';
import { storageService } from '../services/storageService';

interface PurchaseTripTabProps {
  trips: PurchaseTrip[];
  purchaseNotes?: PurchaseNoteItem[];
  settings: ThermalPrinterSettings;
  language: Language;
  onOpenCalculator?: () => void;
  onCreateTrip: (
    title: string,
    initialCash: number,
    marketLocation?: string,
    note?: string
  ) => void;
  onUpdateTrip?: (
    tripId: string,
    updates: {
      title?: string;
      initialCash?: number;
      marketLocation?: string;
      note?: string;
    }
  ) => void;
  onAddCashToTrip?: (tripId: string, additionalCash: number) => void;
  onAddExpense: (
    tripId: string,
    expense: Omit<PurchaseExpenseItem, 'id' | 'timestamp' | 'dateFormatted'>
  ) => void;
  onDeleteExpense: (tripId: string, expenseId: string) => void;
  onUpdateTripStatus: (tripId: string, status: 'active' | 'completed') => void;
  onDeleteTrip: (tripId: string) => void;
  onSyncTripToCashbook: (trip: PurchaseTrip) => void;
  onSavePurchaseNote?: (input: {
    id?: string;
    title: string;
    quantityNote?: string;
    note?: string;
    priority?: 'urgent' | 'normal';
    status?: 'pending' | 'bought';
  }) => void;
  onTogglePurchaseNote?: (noteId: string) => void;
  onDeletePurchaseNote?: (noteId: string) => void;
  onPrintTripSlip: (bill: BillInvoice) => void;
  onOpenRecycleBin?: () => void;
  onOpenPurchaseBillUpload?: () => void;
}

export const PurchaseTripTab: React.FC<PurchaseTripTabProps> = ({
  trips,
  purchaseNotes = [],
  settings,
  language,
  onOpenCalculator,
  onCreateTrip,
  onUpdateTrip,
  onAddCashToTrip,
  onAddExpense,
  onDeleteExpense,
  onUpdateTripStatus,
  onDeleteTrip,
  onSyncTripToCashbook,
  onSavePurchaseNote,
  onTogglePurchaseNote,
  onDeletePurchaseNote,
  onPrintTripSlip,
  onOpenRecycleBin,
  onOpenPurchaseBillUpload,
}) => {
  const t = translations[language];
  const isBn = language === 'bn';
  const sym = settings.currencySymbol || '₹';

  // Filters & Views
  const [searchTerm, setSearchTerm] = useState('');
  const [activeView, setActiveView] = useState<'purchases' | 'trips' | 'notes'>('purchases');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Shop Out-of-Stock / Purchase Note Composer State
  const [noteTitleInput, setNoteTitleInput] = useState('');
  const [noteQtyInput, setNoteQtyInput] = useState('');
  const [noteExtraInput, setNoteExtraInput] = useState('');
  const [notePriority, setNotePriority] = useState<'normal' | 'urgent'>('normal');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteStatusFilter, setNoteStatusFilter] = useState<'pending' | 'bought' | 'all'>('pending');
  const noteInputRef = useRef<HTMLInputElement>(null);

  // Print Restock Notes List Modal & Print State
  const [isNotesPrintModalOpen, setIsNotesPrintModalOpen] = useState(false);
  const [isPrintingNotesSheet, setIsPrintingNotesSheet] = useState(false);
  const [isThermalPrintingNotes, setIsThermalPrintingNotes] = useState(false);
  const [thermalNotesPrintStatus, setThermalNotesPrintStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Modals state
  const [isAddPurchaseModalOpen, setIsAddPurchaseModalOpen] = useState(false);
  const [isNewTripModalOpen, setIsNewTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<PurchaseTrip | null>(null);
  const [addCashTrip, setAddCashTrip] = useState<PurchaseTrip | null>(null);

  // 3-Dot More Menu State (Recycle Bin, Calculator, etc.)
  const [showTripMoreMenu, setShowTripMoreMenu] = useState(false);
  const tripMoreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (tripMoreMenuRef.current && !tripMoreMenuRef.current.contains(e.target as Node)) {
        setShowTripMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isPrintingNotesSheet) return;
    const cleanup = () => setIsPrintingNotesSheet(false);
    window.addEventListener('afterprint', cleanup);
    const timer = window.setTimeout(() => {
      window.print();
    }, 80);
    const fallbackTimer = window.setTimeout(() => {
      setIsPrintingNotesSheet(false);
    }, 60000);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      window.clearTimeout(timer);
      window.clearTimeout(fallbackTimer);
    };
  }, [isPrintingNotesSheet]);

  useBackHandler('purchaseNotesPrintModal', isNotesPrintModalOpen, () => {
    setIsNotesPrintModalOpen(false);
    return true;
  }, 40);

  useBackHandler('purchaseAddExpenseModal', isAddPurchaseModalOpen, () => {
    setIsAddPurchaseModalOpen(false);
    return true;
  }, 35);

  useBackHandler('purchaseNewTripModal', isNewTripModalOpen, () => {
    setIsNewTripModalOpen(false);
    return true;
  }, 35);

  useBackHandler('purchaseEditTripModal', Boolean(editingTrip), () => {
    setEditingTrip(null);
    return true;
  }, 35);

  useBackHandler('purchaseAddCashModal', Boolean(addCashTrip), () => {
    setAddCashTrip(null);
    return true;
  }, 35);

  // Target trip selector
  const [targetTripId, setTargetTripId] = useState<string>(
    trips.find((t) => t.status === 'active')?.id || trips[0]?.id || ''
  );

  const targetTrip =
    trips.find((t) => t.id === targetTripId) ||
    trips.find((t) => t.status === 'active') ||
    trips[0];

  // New Trip form inside Modal
  const [newTripTitle, setNewTripTitle] = useState('');
  const [newTripMarket, setNewTripMarket] = useState('');
  const [newTripInitialCash, setNewTripInitialCash] = useState('');
  const [newTripNote, setNewTripNote] = useState('');

  // Edit trip form
  const [editTripTitle, setEditTripTitle] = useState('');
  const [editTripMarket, setEditTripMarket] = useState('');
  const [editTripInitialCash, setEditTripInitialCash] = useState('');
  const [editTripNote, setEditTripNote] = useState('');

  // Expanded Trip Accordion in trips view
  const [expandedTripId, setExpandedTripId] = useState<string | null>(
    trips.find((t) => t.status === 'active')?.id || trips[0]?.id || null
  );

  // Sync feedback
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Active trips
  const activeTrips = trips.filter((t) => t.status === 'active');
  const completedTrips = trips.filter((t) => t.status === 'completed');

  // Overall Totals
  const totalInitialAll = trips.reduce((sum, t) => sum + t.initialCash, 0);
  const totalSpentAll = trips.reduce((sum, t) => sum + t.totalSpent, 0);
  const totalRemainingAll = trips.reduce((sum, t) => sum + t.remainingCash, 0);

  // Flat list of all stock purchases across trips
  interface FlattenedPurchase extends PurchaseExpenseItem {
    tripId: string;
    tripTitle: string;
    tripStatus: 'active' | 'completed';
  }

  const allPurchases: FlattenedPurchase[] = useMemo(() => {
    const list: FlattenedPurchase[] = [];
    trips.forEach((trip) => {
      trip.expenses.forEach((exp) => {
        list.push({
          ...exp,
          tripId: trip.id,
          tripTitle: trip.title,
          tripStatus: trip.status,
        });
      });
    });
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [trips]);

  // Filtered purchases
  const filteredPurchases = useMemo(() => {
    return allPurchases.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase().trim();
      return (
        p.title.toLowerCase().includes(q) ||
        (p.vendorOrPlace && p.vendorOrPlace.toLowerCase().includes(q)) ||
        (p.note && p.note.toLowerCase().includes(q)) ||
        p.tripTitle.toLowerCase().includes(q)
      );
    });
  }, [allPurchases, categoryFilter, searchTerm]);

  // Total amount of filtered purchases
  const filteredPurchasesTotal = useMemo(() => {
    return filteredPurchases.reduce((sum, p) => sum + p.amount, 0);
  }, [filteredPurchases]);

  // Shop Purchase Notes Helpers
  const pendingNotesCount = useMemo(
    () => purchaseNotes.filter((n) => n.status === 'pending').length,
    [purchaseNotes]
  );
  const boughtNotesCount = useMemo(
    () => purchaseNotes.filter((n) => n.status === 'bought').length,
    [purchaseNotes]
  );

  const filteredNotes = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return purchaseNotes
      .filter((n) => {
        if (noteStatusFilter !== 'all' && n.status !== noteStatusFilter) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          (n.quantityNote && n.quantityNote.toLowerCase().includes(q)) ||
          (n.note && n.note.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        if (b.priority === 'urgent' && a.priority !== 'urgent') return 1;
        return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
      });
  }, [purchaseNotes, noteStatusFilter, searchTerm]);

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = noteTitleInput.trim();
    if (!cleanTitle || !onSavePurchaseNote) return;
    onSavePurchaseNote({
      id: editingNoteId || undefined,
      title: cleanTitle,
      quantityNote: noteQtyInput.trim() || undefined,
      note: noteExtraInput.trim() || undefined,
      priority: notePriority,
      status: 'pending',
    });
    setNoteTitleInput('');
    setNoteQtyInput('');
    setNoteExtraInput('');
    setNotePriority('normal');
    setEditingNoteId(null);
  };

  const handleShareNotesOnWhatsApp = () => {
    const pending = purchaseNotes.filter((n) => n.status === 'pending');
    if (pending.length === 0) return;
    const storeName = settings.storeName?.trim() || (isBn ? 'আমার দোকান' : 'My Store');
    const lines = pending.map((n, idx) => {
      const urg = n.priority === 'urgent' ? '🔥 ' : '';
      const qty = n.quantityNote ? ` (${n.quantityNote})` : '';
      const extra = n.note ? ` — ${n.note}` : '';
      return `${idx + 1}. ${urg}${n.title}${qty}${extra}`;
    });
    const text =
      `📝 *${storeName} — ${isBn ? 'দোকানের শেষ হওয়া মাল / কেনার লিস্ট' : 'Shop Restock List'}*\n` +
      `----------------------------------\n` +
      `${lines.join('\n')}\n` +
      `----------------------------------\n` +
      `${isBn ? 'মোট আইটেম' : 'Total Items'}: ${pending.length}`;
    openExternalUrlSafe(`https://wa.me/?text=${encodeURIComponent(text)}`);
  };

  // Thermal Bitmap Print for Restock Notes List (supports both Bengali & English cleanly)
  const handleThermalPrintNotesList = async () => {
    if (filteredNotes.length === 0 || isThermalPrintingNotes) return;
    setIsThermalPrintingNotes(true);
    setThermalNotesPrintStatus(null);

    try {
      // Ensure Bluetooth printer is connected (or prompt user to pair)
      if (!thermalPrinterService.getIsConnected()) {
        const reconnected = await thermalPrinterService.autoReconnect();
        if (!reconnected) {
          const connectRes = await thermalPrinterService.connectBluetooth();
          if (!connectRes.success) {
            setThermalNotesPrintStatus({
              type: 'error',
              message:
                connectRes.message ||
                (isBn
                  ? 'ব্লুটুথ প্রিন্টার কানেক্ট করা যায়নি। নিচের "PDF / পেজ প্রিন্ট" ব্যবহার করুন।'
                  : 'Could not connect Bluetooth printer. Use "Print / Save PDF" instead.'),
            });
            setIsThermalPrintingNotes(false);
            return;
          }
        }
      }

      const paperWidth = settings.paperWidth === '80mm' ? '80mm' : '58mm';
      const canvasWidth = paperWidth === '80mm' ? 576 : 384;
      const paddingX = 12;
      const maxTextWidth = canvasWidth - paddingX * 2;
      const storeName = settings.storeName?.trim() || (isBn ? 'আমার দোকান' : 'MY STORE');
      const nowStr = `${new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

      // Measure canvas lines using helper context
      const measureCanvas = document.createElement('canvas');
      measureCanvas.width = canvasWidth;
      measureCanvas.height = 100;
      const mCtx = measureCanvas.getContext('2d');
      if (!mCtx) {
        setIsThermalPrintingNotes(false);
        return;
      }

      const wrapTextLines = (text: string, font: string, maxW: number): string[] => {
        mCtx.font = font;
        const words = text.split(/\s+/);
        const lines: string[] = [];
        let current = '';
        for (const w of words) {
          const test = current ? `${current} ${w}` : w;
          if (mCtx.measureText(test).width <= maxW) {
            current = test;
          } else {
            if (current) lines.push(current);
            current = w;
          }
        }
        if (current) lines.push(current);
        return lines.length > 0 ? lines : [''];
      };

      const titleFont = paperWidth === '80mm' ? 'bold 26px sans-serif' : 'bold 21px sans-serif';
      const subFont = paperWidth === '80mm' ? 'bold 18px sans-serif' : 'bold 15px sans-serif';
      const itemFont = paperWidth === '80mm' ? 'bold 21px sans-serif' : 'bold 17px sans-serif';
      const metaFont = paperWidth === '80mm' ? '17px sans-serif' : '14px sans-serif';
      const lineStep = paperWidth === '80mm' ? 28 : 22;
      const metaStep = paperWidth === '80mm' ? 22 : 18;

      const listHeading =
        noteStatusFilter === 'pending'
          ? isBn
            ? 'মাল কেনার লিস্ট (বাকি)'
            : 'RESTOCK LIST (PENDING)'
          : noteStatusFilter === 'bought'
          ? isBn
            ? 'কেনা হয়ে যাওয়া তালিকা'
            : 'BOUGHT ITEMS LIST'
          : isBn
          ? 'দোকানের সব মালের নোট'
          : 'ALL RESTOCK NOTES';

      interface RenderBlock {
        primaryLines: string[];
        metaLines: string[];
        isUrgent: boolean;
        isBought: boolean;
      }

      const blocks: RenderBlock[] = filteredNotes.map((item, idx) => {
        const prefix = `${idx + 1}. ${item.status === 'bought' ? '[✓]' : '[ ]'} `;
        const urgTag = item.priority === 'urgent' && item.status !== 'bought' ? ' [জরুরি]' : '';
        const qtyTag = item.quantityNote ? ` — ${item.quantityNote}` : '';
        const primaryLines = wrapTextLines(
          `${prefix}${item.title}${qtyTag}${urgTag}`,
          itemFont,
          maxTextWidth
        );
        const metaParts: string[] = [];
        if (item.note) metaParts.push(item.note);
        const metaLines =
          metaParts.length > 0
            ? wrapTextLines(`   ↳ ${metaParts.join(' | ')}`, metaFont, maxTextWidth)
            : [];
        return {
          primaryLines,
          metaLines,
          isUrgent: item.priority === 'urgent' && item.status !== 'bought',
          isBought: item.status === 'bought',
        };
      });

      // Calculate exact height needed
      let totalHeight = 20;
      totalHeight += 34; // Store Name
      totalHeight += 26; // Heading
      totalHeight += 24; // Date
      totalHeight += 18; // Divider
      for (const b of blocks) {
        totalHeight += b.primaryLines.length * lineStep;
        totalHeight += b.metaLines.length * metaStep;
        totalHeight += 10; // row gap
      }
      totalHeight += 18; // bottom divider
      totalHeight += 32; // total count
      totalHeight += 36; // feed margin

      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = totalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setIsThermalPrintingNotes(false);
        return;
      }

      // Pure white background + crisp black ink
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasWidth, totalHeight);
      ctx.fillStyle = '#000000';
      ctx.strokeStyle = '#000000';

      let y = 26;
      ctx.textAlign = 'center';
      ctx.font = titleFont;
      ctx.fillText(storeName.slice(0, 28), canvasWidth / 2, y);
      y += 28;

      ctx.font = subFont;
      ctx.fillText(listHeading, canvasWidth / 2, y);
      y += 24;

      ctx.font = metaFont;
      ctx.fillText(nowStr, canvasWidth / 2, y);
      y += 14;

      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(paddingX, y);
      ctx.lineTo(canvasWidth - paddingX, y);
      ctx.stroke();
      y += 24;

      ctx.textAlign = 'left';
      for (const b of blocks) {
        ctx.font = itemFont;
        for (const l of b.primaryLines) {
          ctx.fillText(l, paddingX, y);
          y += lineStep;
        }
        if (b.metaLines.length > 0) {
          ctx.font = metaFont;
          for (const ml of b.metaLines) {
            ctx.fillText(ml, paddingX, y);
            y += metaStep;
          }
        }
        // Subtle dashed separator line
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(paddingX, y - 8);
        ctx.lineTo(canvasWidth - paddingX, y - 8);
        ctx.stroke();
        ctx.restore();
        y += 10;
      }

      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(paddingX, y);
      ctx.lineTo(canvasWidth - paddingX, y);
      ctx.stroke();
      y += 26;

      ctx.textAlign = 'center';
      ctx.font = subFont;
      ctx.fillText(
        `${isBn ? 'মোট আইটেম' : 'Total Items'}: ${filteredNotes.length}`,
        canvasWidth / 2,
        y
      );

      const printerPrefs = storageService.getBarcodePrinterPreferences();
      const darknessThreshold =
        printerPrefs.darknessMode === 'extra_dark'
          ? 215
          : printerPrefs.darknessMode === 'dark'
          ? 190
          : 165;
      const result = await thermalPrinterService.printLabelBitmapViaBluetooth(
        canvas,
        1,
        paperWidth,
        darknessThreshold,
        'escpos',
        paperWidth === '80mm' ? 80 : 58,
        Math.round(totalHeight / 8),
        printerPrefs.invertPolarity !== false
      );

      setThermalNotesPrintStatus({
        type: result.success ? 'success' : 'error',
        message: result.success
          ? isBn
            ? 'থার্মাল প্রিন্টারে লিস্ট প্রিন্ট সম্পন্ন হয়েছে!'
            : 'Restock list printed on thermal printer!'
          : result.message,
      });
    } catch (err: any) {
      setThermalNotesPrintStatus({
        type: 'error',
        message:
          err?.message ||
          (isBn ? 'থার্মাল প্রিন্ট করতে সমস্যা হয়েছে' : 'Failed to print via thermal printer'),
      });
    } finally {
      setIsThermalPrintingNotes(false);
    }
  };

  // Handle Create Trip submit
  const handleCreateTripSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const initialCash = parseFloat(newTripInitialCash);
    if (!newTripTitle.trim() || isNaN(initialCash) || initialCash < 0) {
      alert(isBn ? 'সঠিক ট্রিপের নাম ও টাকার পরিমাণ লিখুন' : 'Please enter valid title and initial cash');
      return;
    }

    onCreateTrip(
      newTripTitle.trim(),
      initialCash,
      newTripMarket.trim() || undefined,
      newTripNote.trim() || undefined
    );

    setNewTripTitle('');
    setNewTripMarket('');
    setNewTripInitialCash('');
    setNewTripNote('');
    setIsNewTripModalOpen(false);
  };

  // Handle Edit Trip
  const handleEditTripSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrip) return;
    const cash = parseFloat(editTripInitialCash);
    if (!editTripTitle.trim() || isNaN(cash) || cash < 0) return;

    if (onUpdateTrip) {
      onUpdateTrip(editingTrip.id, {
        title: editTripTitle.trim(),
        initialCash: cash,
        marketLocation: editTripMarket.trim() || undefined,
        note: editTripNote.trim() || undefined,
      });
    }
    setEditingTrip(null);
  };

  // Print Trip Receipt
  const handlePrintSlip = (trip: PurchaseTrip) => {
    const invoiceNo = 'PUR-' + String(Date.now()).slice(-5);
    const now = new Date();
    const dateFormatted = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

    const items = trip.expenses.map((exp) => ({
      id: exp.id,
      name: `${exp.title}${exp.vendorOrPlace ? ` (${exp.vendorOrPlace})` : ''}`,
      price: exp.amount,
      qty: 1,
      total: exp.amount,
    }));

    if (items.length === 0) {
      items.push({
        id: 'no-exp',
        name: isBn ? 'কোনো খরচ এন্ট্রি নেই' : 'No expenses recorded',
        price: 0,
        qty: 1,
        total: 0,
      });
    }

    const bill: BillInvoice = {
      id: 'trip-slip-' + trip.id,
      invoiceNo,
      date: dateFormatted,
      timestamp: Date.now(),
      customerName: `${trip.title}${trip.marketLocation ? ` [${trip.marketLocation}]` : ''}`,
      customerPhone: `Cash Taken: ${sym}${trip.initialCash} | Left: ${sym}${trip.remainingCash}`,
      items,
      subtotal: trip.totalSpent,
      discount: 0,
      grandTotal: trip.totalSpent,
      paymentMethod: 'cash',
      paidAmount: trip.totalSpent,
      changeAmount: trip.remainingCash,
    };

    onPrintTripSlip(bill);
  };

  // Sync to Daybook handler
  const handleSyncToCashbook = (trip: PurchaseTrip) => {
    onSyncTripToCashbook(trip);
    setSyncFeedback(trip.id);
    setTimeout(() => setSyncFeedback(null), 2500);
  };

  // Category Icon & Label helper
  const getCatMeta = (cat: PurchaseExpenseCategory) => {
    switch (cat) {
      case 'goods':
        return { label: isBn ? 'মাল / কাপড়' : 'Goods / Stock', color: 'bg-blue-100 text-blue-800' };
      case 'transport':
        return { label: isBn ? 'পরিবহন / গাড়ি' : 'Transport', color: 'bg-amber-100 text-amber-800' };
      case 'labour':
        return { label: isBn ? 'কুলি / লেবার' : 'Labour', color: 'bg-purple-100 text-purple-800' };
      case 'food':
        return { label: isBn ? 'খাবার / নাস্তা' : 'Food / Meal', color: 'bg-rose-100 text-rose-800' };
      case 'packing':
        return { label: isBn ? 'প্যাকিং / বস্তা' : 'Packaging', color: 'bg-emerald-100 text-emerald-800' };
      default:
        return { label: isBn ? 'অন্যান্য খরচ' : 'Other', color: 'bg-stone-100 text-stone-800' };
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-3 sm:py-5 space-y-3.5 pb-28">
      {/* 1. KHATABOOK / VYAPAR TOP SUMMARY CARDS */}
      <div className="bg-white rounded-3xl p-3.5 sm:p-4 shadow-sm border border-stone-200/90 space-y-3">
        {/* Header & Calculator Button */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-stone-900">
                {isBn ? 'সাপ্লায়ার ও মাল কেনাকাটা লেজার' : 'Supplier & Stock Purchases'}
              </h2>
              <p className="text-[11px] text-stone-400">
                {isBn ? 'পাইকারি কেনাকাটা ও খরচের হিসাব' : 'Stock purchases and supplier payments'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenPurchaseBillUpload && (
              <button
                type="button"
                onClick={onOpenPurchaseBillUpload}
                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title={isBn ? 'বিল আপলোড করে স্বয়ংক্রিয় প্রোডাক্ট ও বারকোড যোগ (AI)' : 'Upload Purchase Bill & Generate Barcodes'}
              >
                <Camera className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isBn ? 'বিল স্ক্যান' : 'Scan Bill'}</span>
              </button>
            )}

            {onOpenCalculator && (
              <button
                type="button"
                onClick={onOpenCalculator}
                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title={isBn ? 'ক্যালকুলেটর খুলুন (পাইকারি ও ডজন হিসাব)' : 'Open Wholesale Calculator'}
              >
                <Calculator className="w-3.5 h-3.5 text-amber-700" />
                <span>{isBn ? 'ক্যালকুলেটর' : 'Calc'}</span>
              </button>
            )}

            {/* 3-Dot More Menu for Purchase/Supplier Tab */}
            <div className="relative shrink-0" ref={tripMoreMenuRef}>
              <button
                id="btn-purchase-trip-more-dots"
                type="button"
                onClick={() => setShowTripMoreMenu((prev) => !prev)}
                className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer border border-stone-200"
                title={isBn ? 'রিসাইকেল বিন ও অন্যান্য অপশন (৩ ডট)' : 'Recycle Bin & Options (3-dots)'}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showTripMoreMenu && (
                <div className="absolute right-0 top-9 w-56 bg-white rounded-2xl shadow-xl border border-stone-200 py-1.5 z-40 animate-in fade-in zoom-in-95 duration-150 divide-y divide-stone-100">
                  {onOpenRecycleBin && (
                    <div className="p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowTripMoreMenu(false);
                          onOpenRecycleBin();
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs font-bold text-rose-700 bg-rose-50/70 hover:bg-rose-100 rounded-xl flex items-center justify-between cursor-pointer transition-colors border border-rose-200/60 shadow-2xs"
                      >
                        <span className="flex items-center gap-2.5">
                          <Trash2 className="w-4 h-4 text-rose-600 stroke-[2.3]" />
                          <span>{isBn ? 'রিসাইকেল বিন (Recycle Bin)' : 'Recycle Bin'}</span>
                        </span>
                        <span className="text-[10px] font-mono font-black bg-rose-600 text-white px-2 py-0.5 rounded-full shadow-2xs">
                          Bin
                        </span>
                      </button>
                    </div>
                  )}

                  <div className="py-1">
                    {onOpenPurchaseBillUpload && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowTripMoreMenu(false);
                          onOpenPurchaseBillUpload();
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-emerald-600" />
                        <span>{isBn ? '📷 বিল আপলোড ও বারকোড যোগ' : '📷 Upload Bill & Barcode'}</span>
                      </button>
                    )}

                    {onOpenCalculator && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowTripMoreMenu(false);
                          onOpenCalculator();
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Calculator className="w-4 h-4 text-amber-600" />
                        <span>{isBn ? 'পাইকারি ক্যালকুলেটর' : 'Wholesale Calculator'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowTripMoreMenu(false);
                        setIsNewTripModalOpen(true);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-blue-600" />
                      <span>{isBn ? '+ নতুন মার্কেট ট্রিপ' : '+ New Market Trip'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3 Compact Metric Cards */}
        <div className="grid grid-cols-3 gap-2 text-center">
          {/* Total Purchases */}
          <div className="p-2.5 rounded-2xl bg-stone-50 border border-stone-200">
            <span className="block text-[10px] uppercase font-bold text-stone-500">
              {isBn ? 'মোট কেনাকাটা' : 'Total Spent'}
            </span>
            <span className="text-xs sm:text-base font-black text-stone-900 font-mono block mt-0.5">
              {sym}{totalSpentAll.toFixed(0)}
            </span>
            <span className="text-[9px] text-stone-400 font-medium">
              {allPurchases.length} {isBn ? 'টি এন্ট্রি' : 'items'}
            </span>
          </div>

          {/* Total Cash Carried / Allocated */}
          <div className="p-2.5 rounded-2xl bg-blue-50 border border-blue-200/80">
            <span className="block text-[10px] uppercase font-bold text-blue-700">
              {isBn ? 'বরাদ্দকৃত ক্যাশ' : 'Cash Carried'}
            </span>
            <span className="text-xs sm:text-base font-black text-blue-700 font-mono block mt-0.5">
              {sym}{totalInitialAll.toFixed(0)}
            </span>
            <span className="text-[9px] text-blue-600 font-medium">
              {trips.length} {isBn ? 'ট্রিপ' : 'trips'}
            </span>
          </div>

          {/* Remaining Cash */}
          <div className="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200/80">
            <span className="block text-[10px] uppercase font-bold text-emerald-700">
              {isBn ? 'অবশিষ্ট ক্যাশ' : 'Cash Left'}
            </span>
            <span
              className={`text-xs sm:text-base font-black font-mono block mt-0.5 ${
                totalRemainingAll >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {sym}{totalRemainingAll.toFixed(0)}
            </span>
            <span className="text-[9px] text-emerald-600 font-medium">
              {totalRemainingAll >= 0 ? (isBn ? 'উদ্বৃত্ত' : 'Balance') : (isBn ? 'ঘাটতি' : 'Over')}
            </span>
          </div>
        </div>

        {/* View Mode Toggle: Purchases Ledger vs Shopping Trips vs Stock Notes */}
        <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-2xl text-[11px] sm:text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveView('purchases')}
            className={`py-1.5 px-1 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 ${
              activeView === 'purchases'
                ? 'bg-white text-stone-900 shadow-2xs'
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <Tag className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'পণ্য লেজার' : 'Purchases'} ({allPurchases.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('trips')}
            className={`py-1.5 px-1 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 ${
              activeView === 'trips'
                ? 'bg-white text-stone-900 shadow-2xs'
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'ট্রিপ' : 'Trips'} ({trips.length})</span>
          </button>
          <button
            type="button"
            id="btn-purchase-notes-tab"
            onClick={() => {
              setActiveView('notes');
              setTimeout(() => noteInputRef.current?.focus(), 60);
            }}
            className={`py-1.5 px-1 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 ${
              activeView === 'notes'
                ? 'bg-amber-500 text-white shadow-2xs font-black'
                : pendingNotesCount > 0
                ? 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'মালের নোট' : 'Notes'}</span>
            {pendingNotesCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-black leading-tight ${
                  activeView === 'notes'
                    ? 'bg-white text-amber-700'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {pendingNotesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Quick Out-of-Stock Note Access Banner when on Purchases/Trips view */}
      {activeView !== 'notes' && (
        <button
          type="button"
          onClick={() => {
            setActiveView('notes');
            setTimeout(() => noteInputRef.current?.focus(), 60);
          }}
          className={`w-full px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer shadow-2xs ${
            pendingNotesCount > 0
              ? 'bg-amber-50 hover:bg-amber-100/90 border-amber-300 text-amber-950'
              : 'bg-white hover:bg-stone-50 border-stone-200 text-stone-700'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0 text-xs font-bold">
            <StickyNote
              className={`w-4 h-4 shrink-0 ${
                pendingNotesCount > 0 ? 'text-amber-600' : 'text-blue-600'
              }`}
            />
            <span className="truncate">
              {pendingNotesCount > 0
                ? isBn
                  ? `দোকানের শেষ হওয়া মালের নোট: ${pendingNotesCount}টি আইটেম কেনা বাকি`
                  : `Shop Restock Notes: ${pendingNotesCount} pending items`
                : isBn
                ? 'দোকানের কোনো মাল শেষ হলে এখানে নোট লিখে রাখুন'
                : 'Write a note when any shop item runs out'}
            </span>
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-amber-600 text-white text-[11px] font-extrabold shrink-0 flex items-center gap-1">
            <Plus className="w-3 h-3 stroke-[2.5]" />
            <span>{isBn ? 'নোট লিখুন' : 'Write Note'}</span>
          </span>
        </button>
      )}

      {/* 2. SEARCH & CATEGORY FILTER BAR */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              activeView === 'notes'
                ? isBn
                  ? 'নোট বা শেষ হওয়া মালের নাম দিয়ে খুঁজুন...'
                  : 'Search restock notes...'
                : isBn
                ? 'সাপ্লায়ার, পণ্যের বিবরণ বা মার্কেট দিয়ে খুঁজুন...'
                : 'Search by Supplier, item, or market...'
            }
            className="w-full pl-10 pr-9 py-2.5 bg-white border border-stone-200 rounded-2xl text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 shadow-2xs transition-all"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 text-sm font-bold cursor-pointer"
            >
              ×
            </button>
          )}
        </div>

        {/* Category filter pills for purchases view */}
        {activeView === 'purchases' && (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-stone-900 text-white shadow-2xs'
                  : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {isBn ? 'সব কেনাকাটা' : 'All Purchases'}
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('goods')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === 'goods'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white border border-blue-200 text-blue-700 hover:bg-blue-50'
              }`}
            >
              {isBn ? 'মাল / কাপড় (Goods)' : 'Goods'}
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('transport')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === 'transport'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {isBn ? 'পরিবহন' : 'Transport'}
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('labour')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoryFilter === 'labour'
                  ? 'bg-purple-600 text-white shadow-2xs'
                  : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {isBn ? 'লেবার / কুলি' : 'Labour'}
            </button>
          </div>
        )}
      </div>

      {/* 3. MAIN VIEW: SHOP RESTOCK NOTES / SUPPLIER LEDGER / MARKET TRIPS */}
      {activeView === 'notes' ? (
        <div className="space-y-3">
          {/* Note Writer Card (দোকানের শেষ হওয়া মাল লিখে রাখার জায়গা) */}
          <form
            id="purchase-note-composer-form"
            onSubmit={handleSubmitNote}
            className="bg-white rounded-3xl p-3.5 sm:p-4 border border-amber-300/90 shadow-xs space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <StickyNote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-stone-900">
                    {editingNoteId
                      ? isBn
                        ? 'নোট এডিট করুন'
                        : 'Edit Restock Note'
                      : isBn
                      ? 'দোকানের শেষ হওয়া মাল / কেনার নোট লিখুন'
                      : 'Add Out-of-Stock / Purchase Note'}
                  </h3>
                  <p className="text-[10px] text-stone-500">
                    {isBn
                      ? 'দোকানে কোন মাল শেষ হলে বা আনতে হলে এখানে লিখে সেভ করে রাখুন'
                      : 'Write items that ran out in shop so you remember to buy them'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setNotePriority((prev) => (prev === 'urgent' ? 'normal' : 'urgent'))
                }
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                  notePriority === 'urgent'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>{isBn ? 'জরুরি' : 'Urgent'}</span>
              </button>
            </div>

            <input
              ref={noteInputRef}
              id="purchase-note-title-input"
              type="text"
              required
              value={noteTitleInput}
              onChange={(e) => setNoteTitleInput(e.target.value)}
              placeholder={
                isBn
                  ? 'কোন মাল শেষ হয়েছে লিখুন (যেমন: সাদা শার্ট M সাইজ, সুতি শাড়ি...)'
                  : 'Item name / what ran out (e.g. White Shirt Size M)...'
              }
              className="w-full px-3.5 py-2.5 bg-amber-50/40 border border-amber-300 rounded-xl text-xs sm:text-sm font-bold text-stone-900 placeholder-stone-400 focus:outline-none focus:border-amber-600 focus:bg-white transition-all"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={noteQtyInput}
                onChange={(e) => setNoteQtyInput(e.target.value)}
                placeholder={
                  isBn ? 'কত পিস / পরিমাণ (ঐচ্ছিক)' : 'Qty / Size (Optional)'
                }
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 placeholder-stone-400 focus:outline-none focus:border-amber-500 focus:bg-white"
              />
              <input
                type="text"
                value={noteExtraInput}
                onChange={(e) => setNoteExtraInput(e.target.value)}
                placeholder={
                  isBn ? 'বিস্তারিত নোট / দোকান (ঐচ্ছিক)' : 'Extra note / supplier'
                }
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 placeholder-stone-400 focus:outline-none focus:border-amber-500 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-2">
              {editingNoteId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(null);
                    setNoteTitleInput('');
                    setNoteQtyInput('');
                    setNoteExtraInput('');
                    setNotePriority('normal');
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                id="btn-save-purchase-note"
                disabled={!noteTitleInput.trim()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {editingNoteId
                    ? isBn
                      ? 'নোট আপডেট করুন'
                      : 'Update Note'
                    : isBn
                    ? 'নোট সেভ করুন'
                    : 'Save Note'}
                </span>
              </button>
            </div>
          </form>

          {/* Filter, Print & WhatsApp Shopping List Share Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setNoteStatusFilter('pending')}
                className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  noteStatusFilter === 'pending'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {isBn ? 'কেনা বাকি' : 'Pending'} ({pendingNotesCount})
              </button>
              <button
                type="button"
                onClick={() => setNoteStatusFilter('bought')}
                className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  noteStatusFilter === 'bought'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {isBn ? 'কেনা হয়েছে' : 'Bought'} ({boughtNotesCount})
              </button>
              <button
                type="button"
                onClick={() => setNoteStatusFilter('all')}
                className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  noteStatusFilter === 'all'
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {isBn ? 'সব' : 'All'} ({purchaseNotes.length})
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {filteredNotes.length > 0 && (
                <button
                  id="btn-print-purchase-notes"
                  type="button"
                  onClick={() => {
                    setThermalNotesPrintStatus(null);
                    setIsNotesPrintModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isBn ? 'লিস্ট প্রিন্ট' : 'Print List'}</span>
                </button>
              )}

              {pendingNotesCount > 0 && (
                <button
                  type="button"
                  onClick={handleShareNotesOnWhatsApp}
                  className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'WhatsApp লিস্ট' : 'WhatsApp'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Notes List */}
          {filteredNotes.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center border border-stone-200 space-y-1.5">
              <StickyNote className="w-9 h-9 text-amber-300 mx-auto" />
              <p className="text-xs font-bold text-stone-700">
                {noteStatusFilter === 'pending'
                  ? isBn
                    ? 'এই মুহূর্তে কেনার মতো কোনো বাকি নোট নেই'
                    : 'No pending restock notes'
                  : isBn
                  ? 'কোনো নোট পাওয়া যায়নি'
                  : 'No notes found'}
              </p>
              <p className="text-[11px] text-stone-400">
                {isBn
                  ? 'উপরের বক্সে দোকানের শেষ হয়ে যাওয়া মালের নাম লিখে সেভ করুন'
                  : 'Use the box above to write down any item that ran out'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredNotes.map((item) => {
                const isBought = item.status === 'bought';
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-3 sm:p-3.5 shadow-2xs transition-all flex items-start justify-between gap-2.5 ${
                      isBought
                        ? 'bg-emerald-50/50 border-emerald-200/80 opacity-80'
                        : item.priority === 'urgent'
                        ? 'bg-rose-50/50 border-rose-300'
                        : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onTogglePurchaseNote?.(item.id)}
                        className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                          isBought
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-amber-400 hover:border-emerald-600 text-transparent hover:text-emerald-500'
                        }`}
                        title={
                          isBought
                            ? isBn
                              ? 'আবার বাকি হিসেবে রাখুন'
                              : 'Mark pending'
                            : isBn
                            ? 'কেনা হয়ে গেছে (টিক দিন)'
                            : 'Mark as bought'
                        }
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-xs sm:text-sm font-bold break-words ${
                              isBought
                                ? 'line-through text-stone-500'
                                : 'text-stone-900'
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.priority === 'urgent' && !isBought && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black">
                              {isBn ? 'জরুরি' : 'Urgent'}
                            </span>
                          )}
                          {item.quantityNote && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-extrabold">
                              {item.quantityNote}
                            </span>
                          )}
                        </div>
                        {item.note && (
                          <p className="text-xs text-stone-600 mt-0.5 break-words">
                            {item.note}
                          </p>
                        )}
                        <div className="text-[10px] text-stone-400 mt-1 flex items-center gap-2">
                          <span>{item.dateFormatted}</span>
                          {isBought && (
                            <span className="text-emerald-700 font-bold">
                              ✓ {isBn ? 'কেনা সম্পন্ন' : 'Bought'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteTitleInput(item.title);
                          setNoteQtyInput(item.quantityNote || '');
                          setNoteExtraInput(item.note || '');
                          setNotePriority(item.priority || 'normal');
                          noteInputRef.current?.focus();
                        }}
                        className="p-1.5 rounded-xl text-stone-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition-colors"
                        title={isBn ? 'এডিট করুন' : 'Edit'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePurchaseNote?.(item.id)}
                        className="p-1.5 rounded-xl text-stone-300 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                        title={isBn ? 'মুছুন' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeView === 'purchases' ? (
        <div className="space-y-2">
          {filteredPurchases.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-stone-200 space-y-2">
              <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-xs font-bold text-stone-700">
                {isBn ? 'কোনো ক্রয়ের এন্ট্রি পাওয়া যায়নি' : 'No purchase entries found'}
              </p>
              <p className="text-[11px] text-stone-400">
                {isBn
                  ? 'নিচের "+ কেনাকাটা যোগ" বোতাম দিয়ে পণ্য বা খরচ এন্ট্রি করুন'
                  : 'Tap "+ ADD PURCHASE" button below to log items bought'}
              </p>
            </div>
          ) : (
            filteredPurchases.map((purchase) => {
              const catMeta = getCatMeta(purchase.category);

              return (
                <div
                  key={purchase.id}
                  className="bg-white rounded-2xl border border-stone-200/90 hover:border-stone-300 p-3 sm:p-3.5 shadow-2xs transition-all flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    {/* Supplier / Vendor Name & Category */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                        {purchase.vendorOrPlace || (isBn ? 'পাইকারি সাপ্লায়ার' : 'Wholesale Supplier')}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.2 rounded-md ${catMeta.color}`}
                      >
                        {catMeta.label}
                      </span>
                    </div>

                    {/* Item Description & Trip */}
                    <p className="text-xs font-semibold text-stone-700 mt-0.5 truncate">
                      {purchase.title}
                    </p>

                    <div className="flex items-center gap-2 text-[11px] text-stone-400 mt-0.5">
                      <span>{purchase.dateFormatted}</span>
                      <span>•</span>
                      <span className="text-stone-500 font-medium truncate max-w-[150px]">
                        {purchase.tripTitle}
                      </span>
                      {purchase.note && (
                        <>
                          <span>•</span>
                          <span className="truncate max-w-[120px]">{purchase.note}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right: Amount & Delete */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm sm:text-base font-black text-rose-600 font-mono tracking-tight">
                        -{sym}{purchase.amount.toFixed(2)}
                      </div>
                      <span className="text-[10px] text-emerald-600 font-bold block -mt-0.5">
                        {isBn ? 'নগদ পরিশোধ' : 'Paid'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteExpense(purchase.tripId, purchase.id)}
                      className="p-1.5 rounded-xl text-stone-300 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title={isBn ? 'ডিলিট করুন' : 'Delete'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* 4. TRIPS ACCORDION VIEW */
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-600">
              {isBn ? 'বাজার ট্রিপ তালিকা' : 'Market Trips List'} ({trips.length})
            </span>
            <button
              type="button"
              onClick={() => setIsNewTripModalOpen(true)}
              className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? '+ নতুন ট্রিপ' : '+ Start Trip'}</span>
            </button>
          </div>

          {trips.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center border border-stone-200 text-xs text-stone-400">
              {isBn ? 'কোনো ট্রিপ নেই' : 'No trips started'}
            </div>
          ) : (
            trips.map((trip) => {
              const isExpanded = expandedTripId === trip.id;
              const isActive = trip.status === 'active';

              return (
                <div
                  key={trip.id}
                  className={`bg-white rounded-2xl border shadow-xs overflow-hidden transition-all ${
                    isActive ? 'border-blue-400 ring-1 ring-blue-400/30' : 'border-stone-200'
                  }`}
                >
                  <div className="p-3.5 flex items-center justify-between gap-2.5">
                    <div
                      onClick={() => setExpandedTripId(isExpanded ? null : trip.id)}
                      className="cursor-pointer min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-stone-900">{trip.title}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {isActive ? (isBn ? 'চলমান ট্রিপ' : 'Active') : (isBn ? 'সম্পন্ন' : 'Completed')}
                        </span>
                        {trip.marketLocation && (
                          <span className="text-[11px] text-stone-500 flex items-center gap-1 bg-stone-50 px-1.5 py-0.2 rounded">
                            <MapPin className="w-3 h-3 text-stone-400" />
                            {trip.marketLocation}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-stone-400 mt-1">
                        <span>{trip.dateFormatted}</span>
                        <span>•</span>
                        <span>{trip.expenses.length} {isBn ? 'টি আইটেম' : 'expenses'}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-stone-500">
                        {isBn ? 'খরচ:' : 'Spent:'}{' '}
                        <span className="text-rose-600 font-mono font-black">{sym}{trip.totalSpent.toFixed(0)}</span>
                      </div>
                      <div className="text-[11px] text-stone-400">
                        {isBn ? 'ক্যাশ অবশিষ্ট:' : 'Left:'}{' '}
                        <span className="text-emerald-600 font-mono font-bold">{sym}{trip.remainingCash.toFixed(0)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions bar */}
                  <div className="px-3.5 py-2 bg-stone-50 border-t border-stone-100 flex items-center justify-between gap-1 flex-wrap text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetTripId(trip.id);
                          setIsAddPurchaseModalOpen(true);
                        }}
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{isBn ? '+ আইটেম' : '+ Item'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAddCashTrip(trip);
                        }}
                        className="px-2.5 py-1 bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 rounded-xl font-bold cursor-pointer"
                      >
                        + {isBn ? 'ক্যাশ যোগ' : 'Cash'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePrintSlip(trip)}
                        className="p-1.5 rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-200 cursor-pointer"
                        title={isBn ? 'স্লিপ প্রিন্ট করুন' : 'Print Slip'}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSyncToCashbook(trip)}
                        className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold text-[11px] cursor-pointer"
                        title={isBn ? 'ডেবুকে খরচ সিঙ্ক করুন' : 'Sync to Daybook'}
                      >
                        {syncFeedback === trip.id ? 'Synced!' : 'Daybook'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTripStatus(trip.id, isActive ? 'completed' : 'active')
                        }
                        className={`px-2 py-1 rounded-xl font-bold text-[11px] cursor-pointer ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {isActive ? (isBn ? 'সম্পন্ন করুন' : 'Finish') : (isBn ? 'পুনরায় চালু' : 'Reopen')}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Items */}
                  {isExpanded && trip.expenses.length > 0 && (
                    <div className="p-3 bg-stone-50/50 border-t border-dashed border-stone-200 space-y-1 text-xs">
                      {trip.expenses.map((e) => (
                        <div key={e.id} className="flex justify-between items-center py-1">
                          <span className="font-medium text-stone-800">
                            {e.title} {e.vendorOrPlace && <span className="text-stone-400">({e.vendorOrPlace})</span>}
                          </span>
                          <span className="font-mono font-bold text-rose-600">
                            -{sym}{e.amount.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. FLOATING ACTIONS (Khatabook Style) */}
      <div className="fixed bottom-20 right-3 sm:right-6 z-30 flex items-center gap-2">
        {onOpenPurchaseBillUpload && (
          <button
            id="floating-bill-scan-btn"
            type="button"
            onClick={onOpenPurchaseBillUpload}
            className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs sm:text-sm px-3.5 py-3 rounded-full shadow-xl flex items-center gap-2 border-2 border-white cursor-pointer transition-all animate-in fade-in duration-200"
            title={isBn ? 'বিল আপলোড করে প্রোডাক্ট ও বারকোড যোগ' : 'Upload Bill & Generate Barcodes'}
          >
            <Camera className="w-4 h-4 stroke-[2.2]" />
            <span className="hidden sm:inline">{isBn ? 'বিল স্ক্যান (AI)' : 'Scan Bill'}</span>
          </button>
        )}
        <button
          id="floating-add-purchase-btn"
          type="button"
          onClick={() => setIsAddPurchaseModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs sm:text-sm px-4 py-3 rounded-full shadow-xl flex items-center gap-2 border-2 border-white cursor-pointer transition-all animate-in fade-in duration-200"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>{isBn ? '+ কেনাকাটা যোগ' : '+ ADD PURCHASE'}</span>
        </button>
      </div>

      {/* 6. MODAL: ADD PURCHASE / EXPENSE ENTRY (WITH EMBEDDED KHATABOOK CALCULATOR) */}
      {isAddPurchaseModalOpen && (
        <KhatabookEntryModal
          isOpen={isAddPurchaseModalOpen}
          onClose={() => setIsAddPurchaseModalOpen(false)}
          onSave={(payload: KhatabookEntryPayload) => {
            const currentTrip = targetTrip || trips[0];
            if (!currentTrip) {
              const defaultTitle = isBn ? 'পাইকারি কেনাকাটা' : 'Stock Purchases';
              onCreateTrip(defaultTitle, payload.amount * 2, payload.vendorOrParty || (isBn ? 'পাইকারি মার্কেট' : 'Wholesale Market'));
              setIsAddPurchaseModalOpen(false);
              return;
            }
            const category = (payload.category as PurchaseExpenseCategory) || 'goods';
            const details = payload.details || (isBn ? 'পাইকারি কেনাকাটা' : 'Stock Purchase');
            onAddExpense(currentTrip.id, {
              title: details,
              category,
              amount: payload.amount,
              vendorOrPlace: payload.vendorOrParty || undefined,
            });
            setIsAddPurchaseModalOpen(false);
          }}
          entryType="purchase"
          settings={settings}
          language={language}
          tripTitle={targetTrip?.title || trips[0]?.title}
        />
      )}

      {/* 7. MODAL: START NEW PURCHASE / MARKET TRIP */}
      {isNewTripModalOpen && (
        <div
          id="new-trip-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/60 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            id="new-trip-modal-card"
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-stone-200 overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-stone-50">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-stone-900">
                  {isBn ? 'নতুন বাজার ট্রিপ শুরু করুন' : 'Start New Purchase Trip'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewTripModalOpen(false)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTripSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isBn ? 'ট্রিপের নাম বা বিবরণ *' : 'Trip Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={newTripTitle}
                  onChange={(e) => setNewTripTitle(e.target.value)}
                  placeholder={isBn ? 'উদাঃ চকবাজার থেকে পাইকারি শাড়ি কেনা' : 'e.g. Wholesale Cloth Shopping'}
                  className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isBn ? 'মার্কেট বা বাজারের নাম' : 'Market Location'}
                </label>
                <input
                  type="text"
                  value={newTripMarket}
                  onChange={(e) => setNewTripMarket(e.target.value)}
                  placeholder={isBn ? 'উদাঃ চকবাজার / ইসলামপুর' : 'e.g. Islampur Market'}
                  className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isBn ? 'সাথে নেওয়া ক্যাশ টাকা (বাজেট) *' : 'Initial Cash Carried *'}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono font-bold text-stone-400 text-sm">
                    {sym}
                  </span>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={newTripInitialCash}
                    onChange={(e) => setNewTripInitialCash(e.target.value)}
                    placeholder="10000"
                    className="w-full pl-8 pr-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-base font-mono font-black focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isBn ? 'নোট' : 'Note (Optional)'}
                </label>
                <input
                  type="text"
                  value={newTripNote}
                  onChange={(e) => setNewTripNote(e.target.value)}
                  placeholder={isBn ? 'উদাঃ ঈদের কালেকশন' : 'e.g. Festive Collection'}
                  className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewTripModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 text-stone-600 text-xs font-bold cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isBn ? 'ট্রিপ শুরু করুন' : 'Start Trip'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. MODAL: ADD ADDITIONAL CASH TO TRIP (WITH EMBEDDED KHATABOOK CALCULATOR) */}
      {addCashTrip && (
        <KhatabookEntryModal
          isOpen={!!addCashTrip}
          onClose={() => setAddCashTrip(null)}
          onSave={(payload: KhatabookEntryPayload) => {
            onAddCashToTrip(addCashTrip.id, payload.amount);
            setAddCashTrip(null);
          }}
          entryType="add_cash"
          partyName={addCashTrip.title}
          settings={settings}
          language={language}
        />
      )}

      {/* 9. MODAL: PRINT RESTOCK / OUT-OF-STOCK NOTES LIST */}
      {isNotesPrintModalOpen && (
        <div
          id="purchase-notes-print-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/65 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            id="purchase-notes-print-modal-card"
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-stone-100 bg-stone-50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-stone-900 text-white flex items-center justify-center">
                  <Printer className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-stone-900">
                    {isBn ? 'মালের নোট / কেনার লিস্ট প্রিন্ট' : 'Print Shop Restock List'}
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    {isBn
                      ? `মোট ${filteredNotes.length}টি আইটেম • কাগজ / PDF অথবা থার্মাল প্রিন্টার`
                      : `${filteredNotes.length} items • Print Page/PDF or Thermal Roll`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNotesPrintModalOpen(false)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Print Action Bar */}
            <div className="px-4 py-3 bg-stone-50/70 border-b border-stone-200 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  id="btn-trigger-notes-page-print"
                  type="button"
                  onClick={() => setIsPrintingNotesSheet(true)}
                  className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isBn ? 'প্রিন্ট / PDF সেভ (A4 / পেজ)' : 'Print / Save PDF (Page)'}</span>
                </button>

                <button
                  id="btn-trigger-notes-thermal-print"
                  type="button"
                  disabled={isThermalPrintingNotes}
                  onClick={handleThermalPrintNotesList}
                  className="py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                >
                  <Printer className="w-4 h-4" />
                  <span>
                    {isThermalPrintingNotes
                      ? isBn
                        ? 'প্রিন্ট হচ্ছে...'
                        : 'Printing...'
                      : isBn
                      ? 'থার্মাল প্রিন্ট (Bluetooth)'
                      : 'Thermal Print (Bluetooth)'}
                  </span>
                </button>
              </div>

              {thermalNotesPrintStatus && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                    thermalNotesPrintStatus.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {thermalNotesPrintStatus.message}
                </div>
              )}
            </div>

            {/* Live Print Sheet Preview */}
            <div className="flex-1 overflow-y-auto p-4 bg-stone-100">
              <div className="bg-white border border-stone-300 rounded-2xl p-4 sm:p-5 shadow-xs text-stone-900 space-y-3">
                <div className="border-b-2 border-stone-900 pb-2.5 flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-base font-black uppercase tracking-tight">
                      {settings.storeName || (isBn ? 'আমার দোকান' : 'MY STORE')}
                    </h4>
                    {settings.storeAddress && (
                      <p className="text-[11px] text-stone-600">{settings.storeAddress}</p>
                    )}
                    {settings.storePhone && (
                      <p className="text-[11px] text-stone-600">Tel: {settings.storePhone}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-black px-2 py-0.5 bg-stone-900 text-white rounded inline-block">
                      {noteStatusFilter === 'pending'
                        ? isBn
                          ? 'কেনা বাকি লিস্ট'
                          : 'PENDING RESTOCK'
                        : noteStatusFilter === 'bought'
                        ? isBn
                          ? 'কেনা সম্পন্ন লিস্ট'
                          : 'BOUGHT LIST'
                        : isBn
                        ? 'সব মালের নোট'
                        : 'ALL NOTES'}
                    </div>
                    <p className="text-[11px] text-stone-500 mt-1">
                      {new Date().toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>

                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-stone-800 bg-stone-100 text-left">
                      <th className="py-1.5 px-2 w-8">#</th>
                      <th className="py-1.5 px-2 w-8 text-center">☐</th>
                      <th className="py-1.5 px-2">{isBn ? 'মালের নাম / বিবরণ' : 'Item Name'}</th>
                      <th className="py-1.5 px-2 text-right">{isBn ? 'পরিমাণ' : 'Qty'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredNotes.map((item, idx) => (
                      <tr key={item.id} className="align-top">
                        <td className="py-2 px-2 font-mono text-stone-500">{idx + 1}</td>
                        <td className="py-2 px-2 text-center font-bold">
                          {item.status === 'bought' ? '☑' : '☐'}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-bold text-stone-900">
                            {item.title}
                            {item.priority === 'urgent' && item.status !== 'bought' && (
                              <span className="ml-1.5 px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black">
                                {isBn ? 'জরুরি' : 'URGENT'}
                              </span>
                            )}
                          </div>
                          {item.note && (
                            <div className="text-[11px] text-stone-600 mt-0.5">{item.note}</div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-bold text-stone-800 whitespace-nowrap">
                          {item.quantityNote || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="border-t-2 border-stone-900 pt-2 flex items-center justify-between text-xs font-extrabold">
                  <span>{isBn ? 'দোকানের মালের তালিকা' : 'Shop Purchase Checklist'}</span>
                  <span>
                    {isBn ? 'মোট আইটেম:' : 'Total Items:'} {filteredNotes.length}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 10. DEDICATED PRINT PORTAL FOR RESTOCK LIST (A4 / PAGE / PDF PRINT) */}
      {isPrintingNotesSheet &&
        typeof document !== 'undefined' &&
        createPortal(
          <div id="purchase-notes-print-root" className="active-print bg-white text-black p-4 font-sans">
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
                  {isBn ? 'দোকানের শেষ হওয়া মাল / কেনার লিস্ট' : 'SHOP RESTOCK / PURCHASE LIST'}
                </h2>
                <p className="text-xs font-bold">
                  {noteStatusFilter === 'pending'
                    ? isBn
                      ? 'কেনা বাকি তালিকা'
                      : 'Pending Items'
                    : noteStatusFilter === 'bought'
                    ? isBn
                      ? 'কেনা হয়েছে তালিকা'
                      : 'Bought Items'
                    : isBn
                    ? 'সকল নোট'
                    : 'All Notes'}
                </p>
                <p className="text-xs">
                  {new Date().toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>

            <table className="w-full text-sm border-collapse border border-black">
              <thead>
                <tr className="bg-stone-100 border-b-2 border-black text-left">
                  <th className="py-2 px-2.5 border-r border-black w-10">#</th>
                  <th className="py-2 px-2.5 border-r border-black w-12 text-center">✓</th>
                  <th className="py-2 px-2.5 border-r border-black">
                    {isBn ? 'মালের নাম ও বিস্তারিত নোট' : 'Item Name & Notes'}
                  </th>
                  <th className="py-2 px-2.5 border-r border-black w-28 text-right">
                    {isBn ? 'পরিমাণ' : 'Qty / Size'}
                  </th>
                  <th className="py-2 px-2.5 w-24 text-center">{isBn ? 'তারিখ' : 'Date'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredNotes.map((item, idx) => (
                  <tr key={item.id} className="border-b border-black align-top">
                    <td className="py-2 px-2.5 border-r border-black font-mono">{idx + 1}</td>
                    <td className="py-2 px-2.5 border-r border-black text-center font-bold text-base">
                      {item.status === 'bought' ? '☑' : '☐'}
                    </td>
                    <td className="py-2 px-2.5 border-r border-black">
                      <div className="font-bold">
                        {item.title}
                        {item.priority === 'urgent' && item.status !== 'bought' && (
                          <span className="ml-2 px-1.5 py-0.5 border border-black text-[10px] font-black uppercase">
                            {isBn ? 'জরুরি' : 'URGENT'}
                          </span>
                        )}
                      </div>
                      {item.note && <div className="text-xs text-stone-700 mt-0.5">{item.note}</div>}
                    </td>
                    <td className="py-2 px-2.5 border-r border-black text-right font-bold">
                      {item.quantityNote || '—'}
                    </td>
                    <td className="py-2 px-2.5 text-center text-xs">{item.dateFormatted}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-3 pt-2 border-t-2 border-black flex items-center justify-between text-xs font-bold">
              <span>{isBn ? 'মোট তালিকাভুক্ত আইটেম:' : 'Total Listed Items:'} {filteredNotes.length}</span>
              <span>{settings.storeName || ''}</span>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
