import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Printer,
  Download,
  X,
  Edit2,
  Trash2,
  Image as ImageIcon,
  Share2,
  FileCheck,
  Bluetooth,
  RefreshCw,
  Smartphone,
  CheckCircle2,
  Tag,
  FileText,
  MoreVertical,
  Receipt,
  Building2,
  QrCode,
} from 'lucide-react';
import { BillInvoice, ThermalPrinterSettings, BluetoothDeviceInfo, Language, DiscountPrintMode } from '../types';
import { thermalPrinterService } from '../services/thermalPrinterService';
import { exportElementAsPdf, exportElementAsImage } from '../utils/exportInvoice';
import { TaxInvoiceSheet } from './TaxInvoiceSheet';
import { ProductLabelSheet } from './ProductLabelSheet';
import { sendWhatsAppBillForInvoice, shareInvoiceDueQrCard } from '../utils/whatsappHelper';
import { storageService } from '../services/storageService';

interface PrintReceiptModalProps {
  bill: BillInvoice | null;
  onClose: () => void;
  settings: ThermalPrinterSettings;
  bluetoothStatus?: BluetoothDeviceInfo;
  onConnectBluetooth?: () => void;
  onUpdatePaperWidth?: (width: '58mm' | '80mm') => void;
  onToggleLabelMode?: (isLabelMode: boolean) => void;
  onToggleTotalOnlySlip?: (isTotalOnly: boolean) => void;
  initialTotalOnlySlip?: boolean;
  onEditBill?: (bill: BillInvoice) => void;
  onDeleteBill?: (id: string) => void;
  language?: Language;
  autoPrint?: boolean;
  onAutoPrintComplete?: () => void;
  onUpdateSettings?: (settings: ThermalPrinterSettings) => void;
}

export const PrintReceiptModal: React.FC<PrintReceiptModalProps> = ({
  bill,
  onClose,
  settings,
  bluetoothStatus,
  onConnectBluetooth,
  onUpdatePaperWidth,
  onToggleLabelMode,
  onToggleTotalOnlySlip,
  initialTotalOnlySlip,
  onEditBill,
  onDeleteBill,
  language = 'bn',
  autoPrint = false,
  onAutoPrintComplete,
  onUpdateSettings,
}) => {
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [isPrintingBt, setIsPrintingBt] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isLabelMode, setIsLabelMode] = useState<boolean>(Boolean(settings.isLabelMode));
  const [isTotalOnlySlip, setIsTotalOnlySlip] = useState<boolean>(
    Boolean(initialTotalOnlySlip !== undefined ? initialTotalOnlySlip : settings.isTotalOnlySlip)
  );

  // Receipt Footer Note State (নোট পরিবর্তন অপশন)
  const [currentFooterNote, setCurrentFooterNote] = useState<string>(() => settings.footerNote || '');
  const [showFooterNoteModal, setShowFooterNoteModal] = useState<boolean>(false);
  const [footerNoteInput, setFooterNoteInput] = useState<string>(() => settings.footerNote || '');

  // Optional Due Payment Link & QR State
  const [attachDuePayLink, setAttachDuePayLink] = useState<boolean>(
    () => settings.attachDuePaymentLinkAndQr !== false
  );
  const [quickUpiInput, setQuickUpiInput] = useState<string>(() => settings.upiId || '');
  const [showQuickUpiBox, setShowQuickUpiBox] = useState<boolean>(false);
  const [isSharingQrCard, setIsSharingQrCard] = useState<boolean>(false);

  useEffect(() => {
    setAttachDuePayLink(settings.attachDuePaymentLinkAndQr !== false);
  }, [settings.attachDuePaymentLinkAndQr]);

  useEffect(() => {
    setQuickUpiInput(settings.upiId || '');
  }, [settings.upiId]);

  useEffect(() => {
    setCurrentFooterNote(settings.footerNote || '');
  }, [settings.footerNote]);

  const handleSaveFooterNote = (newNote: string) => {
    const updated: ThermalPrinterSettings = {
      ...settings,
      footerNote: newNote,
    };
    storageService.saveSettings(updated);
    setCurrentFooterNote(newNote);
    if (onUpdateSettings) {
      onUpdateSettings(updated);
    }
    setShowFooterNoteModal(false);
    setFeedbackMessage(
      language === 'bn'
        ? '✓ রসিদের ফুটার নোট আপডেট হয়েছে!'
        : '✓ Receipt footer note updated!'
    );
    setTimeout(() => setFeedbackMessage(null), 3000);
  };

  const handleToggleAttachDuePayLink = () => {
    const next = !attachDuePayLink;
    setAttachDuePayLink(next);
    const updated: ThermalPrinterSettings = {
      ...settings,
      attachDuePaymentLinkAndQr: next,
    };
    storageService.saveSettings(updated);
    if (onUpdateSettings) {
      onUpdateSettings(updated);
    }
  };

  const handleSaveQuickUpi = () => {
    const clean = quickUpiInput.trim();
    if (!clean) return;
    const updated: ThermalPrinterSettings = {
      ...settings,
      upiId: clean,
      attachDuePaymentLinkAndQr: true,
    };
    storageService.saveSettings(updated);
    setAttachDuePayLink(true);
    setShowQuickUpiBox(false);
    if (onUpdateSettings) {
      onUpdateSettings(updated);
    }
    setFeedbackMessage(
      language === 'bn'
        ? '✓ UPI ID সেভ হয়েছে! বাকি বিলে QR কোডের ছবি যুক্ত হবে।'
        : '✓ UPI ID saved! QR Code image enabled for due bills.'
    );
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  useEffect(() => {
    setIsLabelMode(Boolean(settings.isLabelMode));
  }, [settings.isLabelMode]);

  useEffect(() => {
    if (initialTotalOnlySlip !== undefined) {
      setIsTotalOnlySlip(Boolean(initialTotalOnlySlip));
    } else {
      setIsTotalOnlySlip(false);
    }
  }, [bill?.id, initialTotalOnlySlip]);

  const [discountPrintMode, setDiscountPrintMode] = useState<DiscountPrintMode>(() => {
    if (bill?.discountPrintMode === 'item_discount') return 'item_discount';
    return 'standard_discount';
  });

  useEffect(() => {
    if (bill) {
      if (bill.discountPrintMode === 'item_discount') {
        setDiscountPrintMode('item_discount');
      } else {
        setDiscountPrintMode('standard_discount');
      }
    }
  }, [bill?.id, bill?.discountPrintMode]);

  const [isGstBillMode, setIsGstBillMode] = useState<boolean>(() => Boolean(bill?.isGstBill));

  useEffect(() => {
    setIsGstBillMode(Boolean(bill?.isGstBill));
  }, [bill?.id, bill?.isGstBill]);

  // Per-Bill Previous Balance ON/OFF & Editable Amount directly inside Receipt / WhatsApp Modal
  const [includePrevBalance, setIncludePrevBalance] = useState<boolean>(() => {
    if (!bill) return false;
    if (bill.includePreviousBalance !== undefined) {
      return Boolean(bill.includePreviousBalance);
    }
    return (
      settings.showPreviousBalanceOnBill !== false &&
      Math.max(0, Number(bill.previousBalance) || 0) > 0
    );
  });
  const [prevBalanceInput, setPrevBalanceInput] = useState<string>(() => {
    const amt = Math.max(0, Number(bill?.previousBalance) || 0);
    return amt > 0 ? String(amt) : '';
  });

  useEffect(() => {
    if (!bill) return;
    const amt = Math.max(0, Number(bill.previousBalance) || 0);
    const shouldInclude =
      bill.includePreviousBalance !== undefined
        ? Boolean(bill.includePreviousBalance)
        : settings.showPreviousBalanceOnBill !== false && amt > 0;
    setIncludePrevBalance(shouldInclude);
    setPrevBalanceInput(amt > 0 ? String(amt) : '');
  }, [bill?.id, bill?.previousBalance, bill?.includePreviousBalance, settings.showPreviousBalanceOnBill]);

  const ledgerPrevBalanceForBill = useMemo(() => {
    if (!bill) return 0;
    const info = storageService.getCustomerPreviousBalance(
      bill.customerName,
      bill.customerPhone
    );
    return info.type === 'receivable' ? Math.max(0, Number(info.amount) || 0) : 0;
  }, [bill?.id, bill?.customerName, bill?.customerPhone]);

  const sanitizePrevDecimal = (raw: string): string => {
    const eng = raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
    const cleaned = eng.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    return parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : cleaned;
  };

  const parsedPrevBalanceVal = parseFloat(sanitizePrevDecimal(prevBalanceInput)) || 0;
  const effectivePrevBalance = includePrevBalance
    ? Math.max(0, Math.round(parsedPrevBalanceVal * 100) / 100)
    : 0;

  const persistPrevBalanceOverride = (nextInclude: boolean, nextInput: string) => {
    if (!bill) return;
    const parsed = parseFloat(sanitizePrevDecimal(nextInput)) || 0;
    const nextAmt = nextInclude ? Math.max(0, Math.round(parsed * 100) / 100) : 0;
    try {
      storageService.saveBill({
        ...bill,
        previousBalance: nextAmt,
        includePreviousBalance: nextInclude && nextAmt > 0,
      });
    } catch {}
  };

  const effectiveSettings = useMemo(
    () => ({
      ...settings,
      isLabelMode,
      isTotalOnlySlip,
      discountPrintMode,
      footerNote: currentFooterNote,
    }),
    [settings, isLabelMode, isTotalOnlySlip, discountPrintMode, currentFooterNote]
  );

  const handleToggleLabelMode = (enabled: boolean) => {
    setIsLabelMode(enabled);
    if (enabled) {
      setIsTotalOnlySlip(false);
    }
    if (onToggleLabelMode) {
      onToggleLabelMode(enabled);
    }
  };

  const handleToggleTotalOnlySlip = (enabled: boolean) => {
    setIsTotalOnlySlip(enabled);
    if (enabled) {
      setIsLabelMode(false);
    }
    if (onToggleTotalOnlySlip) {
      onToggleTotalOnlySlip(enabled);
    }
  };

  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollLeft = 0;
    }
  }, [bill?.id]);

  const [printScale, setPrintScale] = useState<'normal' | 'large' | 'xlarge'>(() => {
    try {
      const saved = localStorage.getItem('thermal_pos_print_scale');
      if (saved === 'normal' || saved === 'large' || saved === 'xlarge') return saved;
    } catch {}
    return 'large';
  });

  const handleSetPrintScale = (scale: 'normal' | 'large' | 'xlarge') => {
    setPrintScale(scale);
    try {
      localStorage.setItem('thermal_pos_print_scale', scale);
    } catch {}
  };

  const [estimateMode, setEstimateMode] = useState<boolean>(() =>
    bill
      ? bill.paymentMethod === 'estimate' ||
        bill.paymentStatus === 'ESTIMATE' ||
        Boolean(bill.isEstimate)
      : false
  );

  useEffect(() => {
    if (bill) {
      setEstimateMode(
        bill.paymentMethod === 'estimate' ||
          bill.paymentStatus === 'ESTIMATE' ||
          Boolean(bill.isEstimate)
      );
    }
  }, [bill]);

  useEffect(() => {
    if (autoPrint && bill) {
      const timer = setTimeout(() => {
        if (sheetRef.current) {
          thermalPrinterService.printTaxInvoiceElement(sheetRef.current, effectiveBill);
        }
        if (onAutoPrintComplete) {
          onAutoPrintComplete();
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [autoPrint, bill]);

  if (!bill) return null;

  const rawBillDiscount = bill.discount || 0;
  const eligibleSubtotal = bill.items.reduce(
    (sum, it) => sum + (it.noDiscount ? 0 : it.total),
    0
  );
  let computedTaxable = bill.taxableAmount;
  let computedTotalTax = bill.totalTaxAmount;
  let computedCgst = bill.cgstAmount;
  let computedSgst = bill.sgstAmount;
  let computedIgst = bill.igstAmount;

  if (isGstBillMode && (!computedTotalTax || computedTotalTax <= 0) && bill.grandTotal > 0) {
    const rate = bill.gstRate || settings.defaultGstRate || 5;
    const isIncl = bill.isGstInclusive ?? (settings.defaultIsGstInclusive ?? true);
    if (isIncl) {
      computedTaxable = Math.round((bill.grandTotal / (1 + (rate / 100))) * 100) / 100;
      computedTotalTax = Math.round((bill.grandTotal - computedTaxable) * 100) / 100;
    } else {
      computedTaxable = bill.grandTotal;
      computedTotalTax = Math.round(((computedTaxable * rate) / 100) * 100) / 100;
    }
    const tType = bill.taxType || settings.defaultTaxType || 'intra';
    if (tType === 'intra') {
      computedCgst = Math.round((computedTotalTax / 2) * 100) / 100;
      computedSgst = Math.round((computedTotalTax - computedCgst) * 100) / 100;
    } else {
      computedIgst = computedTotalTax;
    }
  }

  const effectiveBill: BillInvoice = {
    ...bill,
    items: bill.items,
    subtotal: bill.subtotal,
    discount: rawBillDiscount,
    grandTotal: bill.grandTotal,
    discountPrintMode,
    isEstimate: estimateMode,
    isGstBill: isGstBillMode,
    taxableAmount: isGstBillMode ? computedTaxable : undefined,
    totalTaxAmount: isGstBillMode ? computedTotalTax : undefined,
    cgstAmount: isGstBillMode ? computedCgst : undefined,
    sgstAmount: isGstBillMode ? computedSgst : undefined,
    igstAmount: isGstBillMode ? computedIgst : undefined,
    paymentMethod: estimateMode ? 'estimate' : (bill.paymentMethod === 'estimate' ? 'cash' : bill.paymentMethod),
    paymentStatus: estimateMode ? 'ESTIMATE' : (bill.paymentStatus === 'ESTIMATE' ? 'PAID' : bill.paymentStatus),
    balance: estimateMode ? 0 : bill.balance,
    paidAmount: estimateMode ? 0 : bill.paidAmount,
    previousBalance: effectivePrevBalance,
    includePreviousBalance: includePrevBalance && effectivePrevBalance > 0,
  };

  const isEstimate = estimateMode;
  const formattedDateForFile = bill.date.replace(/[\/\s:]/g, '-');
  const prefix = isTotalOnlySlip
    ? 'TotalSlip'
    : isLabelMode
    ? 'Labels'
    : isEstimate
    ? 'EstimateBill'
    : discountPrintMode === 'item_discount' && rawBillDiscount > 0
    ? 'Discount_Bill'
    : bill.paymentMethod === 'upi'
    ? 'UPI_Bill'
    : bill.paymentMethod === 'due'
    ? 'Credit_Bill'
    : 'Cash_Memo';
  const pdfFilename = `${prefix}_${bill.invoiceNo}_${formattedDateForFile}.pdf`;
  const imageFilename = `${prefix}_${bill.invoiceNo}_${formattedDateForFile}.png`;

  // 1. Bluetooth Direct Thermal Print (Auto-connects if disconnected, then immediately prints)
  const handleBluetoothPrint = async () => {
    setIsPrintingBt(true);

    try {
      if (!bluetoothStatus?.connected || !thermalPrinterService.getIsConnected()) {
        const saved = storageService.getSavedPrinter();
        setFeedbackMessage(
          language === 'bn'
            ? saved?.name
              ? `⚡ ${saved.name} কানেক্ট করা হচ্ছে...`
              : 'ব্লুটুথ থার্মাল প্রিন্টার খোঁজা হচ্ছে...'
            : saved?.name
            ? `⚡ Connecting to ${saved.name}...`
            : 'Searching for Bluetooth Thermal Printer...'
        );
        const connectRes = await thermalPrinterService.connectBluetooth();
        if (!connectRes.success) {
          if (connectRes.isUnsupported && onConnectBluetooth) {
            onConnectBluetooth();
          } else if (connectRes.message && !connectRes.message.includes('cancelled')) {
            setFeedbackMessage(connectRes.message);
          } else {
            setFeedbackMessage(null);
          }
          setIsPrintingBt(false);
          return;
        }
      }

      setFeedbackMessage(
        language === 'bn'
          ? 'ব্লুটুথ থার্মাল প্রিন্টারে ডাটা পাঠানো হচ্ছে...'
          : 'Streaming data to Bluetooth Thermal Printer...'
      );

      const res = await thermalPrinterService.printViaBluetooth(effectiveBill, effectiveSettings);
      if (res.success) {
        const modeLabel = isTotalOnlySlip
          ? (language === 'bn' ? '(টোটাল স্লিপ)' : '(Total Slip)')
          : isLabelMode
          ? (language === 'bn' ? '(লেবেল মোড)' : '(Label Mode)')
          : discountPrintMode === 'item_discount' && rawBillDiscount > 0
          ? (language === 'bn' ? '(ডিসকাউন্ট বিল)' : '(Discount Bill)')
          : (language === 'bn' ? '(ফুল বিল)' : '(Full Bill)');

        setFeedbackMessage(
          language === 'bn'
            ? `✓ বিল #${bill.invoiceNo} ${modeLabel} ব্লুটুথ থার্মাল প্রিন্টারে প্রিন্ট হয়েছে!`
            : `✓ Invoice #${bill.invoiceNo} ${modeLabel} printed directly via Bluetooth!`
        );
      } else {
        setFeedbackMessage(
          language === 'bn'
            ? `ব্লুটুথ প্রিন্ট ব্যর্থ: ${res.message}`
            : `Bluetooth print failed: ${res.message}`
        );
      }
    } catch (e: any) {
      setFeedbackMessage(e?.message || 'Bluetooth printing error');
    } finally {
      setIsPrintingBt(false);
      setTimeout(() => setFeedbackMessage(null), 5000);
    }
  };

  // 2. Test Print Slip
  const handleTestPrint = async () => {
    setIsPrintingBt(true);
    try {
      const res = await thermalPrinterService.printTestReceipt(effectiveSettings);
      setFeedbackMessage(res.message);
    } finally {
      setIsPrintingBt(false);
      setTimeout(() => setFeedbackMessage(null), 4000);
    }
  };

  // 3. Android RawBT App Print Fallback
  const handleRawBtPrint = () => {
    thermalPrinterService.printViaRawBT(effectiveBill, effectiveSettings);
  };

  // 4. Standard Print for Tax Invoice
  const handlePrintTaxInvoice = () => {
    if (!sheetRef.current) return;
    thermalPrinterService.printTaxInvoiceElement(sheetRef.current, effectiveBill);
  };

  // 5. Direct PDF Save
  const handleSavePdf = async () => {
    if (!sheetRef.current) return;
    setIsSavingPdf(true);
    setFeedbackMessage(language === 'bn' ? 'পিডিএফ তৈরি হচ্ছে...' : 'Generating PDF...');

    try {
      const success = await exportElementAsPdf(sheetRef.current, pdfFilename);
      if (success) {
        setFeedbackMessage(
          language === 'bn'
            ? `✓ "${pdfFilename}" সফলভাবে সেভ হয়েছে!`
            : `✓ "${pdfFilename}" downloaded successfully!`
        );
      } else {
        setFeedbackMessage(
          language === 'bn' ? 'পিডিএফ তৈরি ব্যর্থ হয়েছে' : 'Failed to generate PDF'
        );
      }
    } catch {
      setFeedbackMessage(language === 'bn' ? 'ত্রুটি ঘটেছে' : 'Error occurred');
    } finally {
      setIsSavingPdf(false);
      setTimeout(() => setFeedbackMessage(null), 3500);
    }
  };

  // 6. Direct Image Save (PNG)
  const handleSaveImage = async () => {
    if (!sheetRef.current) return;
    setIsSavingImage(true);
    setFeedbackMessage(language === 'bn' ? 'ছবি তৈরি হচ্ছে...' : 'Generating Image...');

    try {
      const success = await exportElementAsImage(sheetRef.current, imageFilename);
      if (success) {
        setFeedbackMessage(
          language === 'bn'
            ? `✓ "${imageFilename}" ছবি সেভ হয়েছে!`
            : `✓ "${imageFilename}" saved as Image!`
        );
      } else {
        setFeedbackMessage(
          language === 'bn' ? 'ছবি তৈরি ব্যর্থ হয়েছে' : 'Failed to save image'
        );
      }
    } catch {
      setFeedbackMessage(language === 'bn' ? 'ত্রুটি ঘটেছে' : 'Error occurred');
    } finally {
      setIsSavingImage(false);
      setTimeout(() => setFeedbackMessage(null), 3500);
    }
  };

  // Pending due calculation for optional Payment Link + QR sharing
  const effectiveBalForShare = estimateMode
    ? 0
    : Math.max(0, Number(effectiveBill.balance) || 0);
  const prevBalForShare = effectivePrevBalance;
  const pendingDueForShare = estimateMode
    ? 0
    : prevBalForShare > 0
    ? prevBalForShare + effectiveBalForShare
    : effectiveBalForShare;
  const hasSavedUpi = Boolean((settings.upiId || '').trim());

  // 7. WhatsApp Share
  const handleWhatsAppShare = () => {
    if (isLabelMode) {
      const currency = settings.currencySymbol || '₹';
      const itemsList = bill.items
        .map((it, idx) => {
          const bcode = it.barcode || `${bill.invoiceNo || 'INV'}-${idx + 1}`;
          return `🏷️ *${it.name.toUpperCase()}*\nBarcode: ${bcode}\nPrice: ${currency}${it.price.toFixed(2)}`;
        })
        .join('\n\n');
      const message = `*PRODUCT LABELS / PRICE TAGS*\n\n${itemsList}`;
      const phone = bill.customerPhone?.replace(/[^0-9]/g, '') || '';
      const formattedPhone = phone ? (phone.length === 10 ? '91' + phone : phone) : '';
      const whatsappUrl = formattedPhone
        ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(whatsappUrl, '_blank');
      return;
    }

    persistPrevBalanceOverride(includePrevBalance, prevBalanceInput);
    sendWhatsAppBillForInvoice(effectiveBill, effectiveSettings, {
      includeDuePayLink: attachDuePayLink,
    });
  };

  // 8. Share QR Payment Card PNG + WhatsApp Message
  const handleShareQrCard = async () => {
    if (!hasSavedUpi) {
      setShowQuickUpiBox(true);
      return;
    }
    setIsSharingQrCard(true);
    try {
      await shareInvoiceDueQrCard(effectiveBill, {
        ...effectiveSettings,
        attachDuePaymentLinkAndQr: true,
      });
    } finally {
      setIsSharingQrCard(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto">
      <div className="bg-stone-100 sm:rounded-2xl shadow-2xl border-0 sm:border border-stone-300 w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto flex flex-col h-full sm:h-auto sm:max-h-[96vh]">
        {/* 1. Modal Top Bar - Clean: Connect & Print option and Close button only */}
        <div className="px-3 py-2.5 sm:px-4 sm:py-3 border-b border-stone-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            id="modal-bt-print-btn"
            onClick={handleBluetoothPrint}
            disabled={isPrintingBt}
            className={`flex-1 py-2.5 sm:py-3 px-4 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all active:scale-[0.98] ${
              bluetoothStatus?.connected
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
            title="Bluetooth Thermal Print"
          >
            {isPrintingBt ? (
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Bluetooth className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate font-extrabold tracking-tight">
              {bluetoothStatus?.connected
                ? language === 'bn'
                  ? `⚡ ব্লুটুথ প্রিন্ট (${bluetoothStatus.deviceName || '4B-2034PA-1B0D'})`
                  : `⚡ Bluetooth Print (${bluetoothStatus.deviceName || '4B-2034PA-1B0D'})`
                : language === 'bn'
                ? '⚡ 4B-2034PA-1B0D কানেক্ট ও প্রিন্ট'
                : '⚡ Connect & Print (4B-2034PA-1B0D)'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 hover:text-stone-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={language === 'bn' ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Single Row Print Format Selector (Top line only, aligned neatly across the bar) */}
        <div className="px-2.5 sm:px-4 py-2 bg-stone-100/90 border-b border-stone-200 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 bg-stone-200/90 p-1 rounded-xl border border-stone-300 shadow-2xs w-full">
            {/* 1. Full Bill (আগের মতো ফুল বিল: টেবিলে সাধারণ দাম, নিচে মোট ডিসকাউন্ট) */}
            <button
              type="button"
              onClick={() => {
                handleToggleTotalOnlySlip(false);
                setDiscountPrintMode('standard_discount');
                try {
                  storageService.saveBill({ ...bill, discountPrintMode: 'standard_discount' });
                } catch {}
              }}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                !isTotalOnlySlip && discountPrintMode === 'standard_discount'
                  ? 'bg-white text-stone-900 shadow-xs font-black'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title={language === 'bn' ? 'আগের মতো সাধারণ বিল (টেবিলে সাধারণ দাম, নিচে মোট ডিসকাউন্ট)' : 'Full bill with standard rates and discount at bottom'}
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{language === 'bn' ? 'ফুল বিল (Full Bill)' : 'Full Bill'}</span>
            </button>

            {/* 2. Discount Bill (কাটা রেট ডিসকাউন্ট বিল: প্রতিটি আইটেমে কাটা রেট সহ - only shown if bill has discount) */}
            {bill.discount > 0 && (
              <button
                type="button"
                onClick={() => {
                  handleToggleTotalOnlySlip(false);
                  setDiscountPrintMode('item_discount');
                  try {
                    storageService.saveBill({ ...bill, discountPrintMode: 'item_discount' });
                  } catch {}
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  !isTotalOnlySlip && discountPrintMode === 'item_discount'
                    ? 'bg-indigo-600 text-white shadow-xs font-black'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
                title={language === 'bn' ? 'কাটা রেট ও ছাড় সহ স্পেশাল ডিসকাউন্ট বিল' : 'Discount bill with strike-through rates'}
              >
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'bn' ? 'ডিসকাউন্ট বিল' : 'Discount Bill'}</span>
              </button>
            )}

            {/* 3. Only Slip (সংক্ষিপ্ত মোট টাকার স্লিপ) */}
            <button
              type="button"
              onClick={() => handleToggleTotalOnlySlip(true)}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                isTotalOnlySlip
                  ? 'bg-indigo-600 text-white shadow-xs font-black'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title={language === 'bn' ? 'সংক্ষিপ্ত মোট টাকার স্লিপ' : 'Total Only Slip'}
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'অনলি স্লিপ (Only Slip)' : 'Only Slip'}</span>
            </button>

            {/* 4. GST Bill Optional Switch */}
            <button
              type="button"
              onClick={() => setIsGstBillMode((prev) => !prev)}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                isGstBillMode
                  ? 'bg-emerald-600 text-white shadow-xs font-black ring-1 ring-emerald-300'
                  : 'bg-white text-stone-700 hover:text-stone-900 border border-stone-300'
              }`}
              title={language === 'bn' ? 'জিএসটি ট্যাক্স ইনভয়েস হিসেবে প্রিন্ট করুন (ঐচ্ছিক)' : 'Toggle GST Tax Invoice view (Optional)'}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isGstBillMode ? (language === 'bn' ? 'GST বিল ✓' : 'GST Bill ✓') : (language === 'bn' ? 'GST (ঐচ্ছিক)' : 'GST (Opt)')}</span>
            </button>
          </div>
        </div>

        {/* Quick Receipt Footer Note Bar with Note Change Option */}
        <div className="px-3 py-1.5 bg-amber-50/80 border-b border-amber-200/90 flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-bold text-amber-950 shrink-0 text-[11px] sm:text-xs">
              {language === 'bn' ? '📝 ফুটার নোট:' : '📝 Footer Note:'}
            </span>
            <span className="truncate italic text-stone-700 font-medium text-[11px] sm:text-xs">
              "{currentFooterNote || (language === 'bn' ? 'কোনো বার্তা সেট নেই' : 'No note set')}"
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFooterNoteInput(currentFooterNote);
              setShowFooterNoteModal(true);
            }}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] flex items-center gap-1 shrink-0 shadow-2xs cursor-pointer transition-colors active:scale-95"
            title={language === 'bn' ? 'রসিদের নিচের বার্তা পরিবর্তন করুন' : 'Change Receipt Footer Note'}
          >
            <Edit2 className="w-3 h-3 text-amber-700" />
            <span>{language === 'bn' ? 'নোট চেঞ্জ' : 'Change Note'}</span>
          </button>
        </div>

        {/* Edit Footer Note Modal */}
        {showFooterNoteModal && (
          <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 border border-stone-200">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-sm">
                    📝
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">
                      {language === 'bn' ? 'রসিদের ফুটার নোট পরিবর্তন করুন' : 'Change Receipt Footer Note'}
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      {language === 'bn' ? 'প্রিন্ট করার পরে রসিদের একদম নিচে এটি আসবে' : 'Appears at the very bottom of the printed receipt'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFooterNoteModal(false)}
                  className="w-8 h-8 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700">
                  {language === 'bn' ? 'আপনার কাস্টম নোট লিখুন:' : 'Enter custom footer note:'}
                </label>
                <input
                  type="text"
                  value={footerNoteInput}
                  onChange={(e) => setFooterNoteInput(e.target.value)}
                  placeholder="Thank you! Visit again."
                  className="w-full border border-stone-300 rounded-xl p-2.5 text-xs font-medium focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  autoFocus
                />
                <p className="text-[10px] text-stone-500">
                  {language === 'bn'
                    ? '💡 ব্লুটুথ থার্মাল প্রিন্টারে প্রশ্নচিহ্ন (???) এড়াতে ইংরেজি বার্তা ব্যবহারের পরামর্শ দেওয়া হলো।'
                    : '💡 Use English letters to ensure clear, question-mark-free thermal printing.'}
                </p>
              </div>

              {/* 1-Tap Quick Presets */}
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold text-stone-600">
                  {language === 'bn' ? 'রেডিমেড নোট (১-ক্লিকে সিলেক্ট করুন):' : 'Quick Presets (1-tap select):'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Thank you! Visit again.',
                    'Goods once sold cannot be returned.',
                    'No exchange without bill.',
                    'Special deal items are non-refundable.',
                    'Thank you for shopping with us!',
                    'Please visit us again soon.',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFooterNoteInput(preset)}
                      className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-700 hover:text-amber-900 text-[11px] font-medium border border-stone-200 transition-colors cursor-pointer text-left"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowFooterNoteModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFooterNoteInput('');
                    handleSaveFooterNote('');
                  }}
                  className="py-2.5 px-3 rounded-xl border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  title={language === 'bn' ? 'বার্তা মুছে দিন' : 'Clear footer note'}
                >
                  {language === 'bn' ? 'নোট মুছুন' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveFooterNote(footerNoteInput.trim())}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-colors cursor-pointer"
                >
                  {language === 'bn' ? '✓ সেভ করুন' : '✓ Save Note'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal inside PrintReceiptModal */}
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4 border border-stone-200 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-stone-900">
                  {language === 'bn' ? 'ইনভয়েস মুছে ফেলতে চান?' : 'Delete this Invoice?'}
                </h3>
                <p className="text-xs text-stone-500 font-mono">
                  #{bill.invoiceNo} • {settings.currencySymbol || '₹'}{(bill.grandTotal || 0).toFixed(2)}
                </p>
                {bill.customerName && (
                  <p className="text-xs text-stone-600 font-medium">
                    {bill.customerName}
                  </p>
                )}
                <p className="text-[11px] text-rose-600 pt-1">
                  {language === 'bn'
                    ? 'স্থায়ীভাবে এই ইনভয়েস মুছে যাবে।'
                    : 'This invoice will be permanently removed.'}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    if (onDeleteBill) {
                      onDeleteBill(bill.id);
                    }
                    onClose();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-md shadow-rose-600/20 transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'হ্যাঁ, মুছুন' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Feedback Alert if saving or printing */}
        {feedbackMessage && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-emerald-800 text-xs font-bold flex items-center justify-between animate-in fade-in">
            <span>{feedbackMessage}</span>
            <button onClick={() => setFeedbackMessage(null)} className="text-emerald-600 hover:text-emerald-900">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 3. Document Preview Area: Tax Invoice vs Product Labels */}
        <div ref={scrollContainerRef} className="p-1 sm:p-5 overflow-x-auto overflow-y-auto flex-1 bg-stone-200/70 flex flex-col items-center">
          <div ref={sheetRef} className="w-full max-w-full sm:max-w-[760px] mx-auto flex flex-col items-stretch">
            {isLabelMode ? (
              <ProductLabelSheet
                bill={bill}
                settings={effectiveSettings}
                language={language}
              />
            ) : (
              <TaxInvoiceSheet
                bill={effectiveBill}
                settings={effectiveSettings}
                isTotalOnlySlip={isTotalOnlySlip}
                language={language}
                printScale={printScale}
                discountPrintMode={discountPrintMode}
              />
            )}
          </div>
        </div>

        {/* 3.4 Per-Bill Previous Balance Toggle & Amount Bar (for Receipt & WhatsApp SMS) */}
        {!isLabelMode && (
          <div className="px-3 py-2 bg-amber-50/95 border-t border-amber-200 flex items-center justify-between gap-2 flex-wrap text-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !includePrevBalance;
                let nextInput = prevBalanceInput;
                if (next && !nextInput) {
                  const fallbackAmt =
                    Math.max(0, Number(bill.previousBalance) || 0) ||
                    ledgerPrevBalanceForBill;
                  if (fallbackAmt > 0) {
                    nextInput = String(fallbackAmt);
                    setPrevBalanceInput(nextInput);
                  }
                }
                setIncludePrevBalance(next);
                persistPrevBalanceOverride(next, nextInput);
              }}
              className="flex items-center gap-2 text-left cursor-pointer min-h-[30px]"
            >
              <span
                className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 shrink-0 ${
                  includePrevBalance ? 'bg-amber-600' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white shadow-2xs transition-transform ${
                    includePrevBalance ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
              <span className="font-bold text-amber-950 text-[11px] sm:text-xs">
                {language === 'bn'
                  ? 'আগের বকেয়া (Previous Balance) যোগ:'
                  : 'Previous Balance:'}
              </span>
            </button>

            {includePrevBalance ? (
              <div className="flex items-center gap-1.5 flex-1 justify-end min-w-[165px]">
                <div className="relative w-32 sm:w-36">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-amber-800 pointer-events-none">
                    {settings.currencySymbol || 'Rs.'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={prevBalanceInput}
                    onChange={(e) => {
                      const clean = sanitizePrevDecimal(e.target.value);
                      setPrevBalanceInput(clean);
                    }}
                    onBlur={() => persistPrevBalanceOverride(includePrevBalance, prevBalanceInput)}
                    placeholder="0"
                    className="w-full bg-white border border-amber-300 focus:border-amber-600 rounded-lg pl-8 pr-6 py-1 text-xs font-mono font-bold text-rose-700 focus:outline-none"
                  />
                  {prevBalanceInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrevBalanceInput('');
                        persistPrevBalanceOverride(true, '');
                      }}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-rose-600 text-[11px] font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {ledgerPrevBalanceForBill > 0 &&
                  Math.abs(parsedPrevBalanceVal - ledgerPrevBalanceForBill) > 0.01 && (
                    <button
                      type="button"
                      onClick={() => {
                        const val = String(ledgerPrevBalanceForBill);
                        setPrevBalanceInput(val);
                        persistPrevBalanceOverride(true, val);
                      }}
                      className="px-2 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                    >
                      {language === 'bn'
                        ? `খাতা: ${ledgerPrevBalanceForBill}`
                        : `Ledger: ${ledgerPrevBalanceForBill}`}
                    </button>
                  )}
              </div>
            ) : (
              <span className="text-[11px] font-bold text-stone-500">
                {language === 'bn'
                  ? 'বন্ধ (WhatsApp/বিলে যোগ হবে না)'
                  : 'OFF (Excluded)'}
              </span>
            )}
          </div>
        )}

        {/* 3.5 Optional Due Payment Link & QR Strip (shown only when there is remaining due) */}
        {!isLabelMode && pendingDueForShare > 0 && (
          <div className="px-3 py-2 bg-emerald-50/90 border-t border-emerald-200 flex flex-col gap-2 text-xs shrink-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleToggleAttachDuePayLink}
                className="flex items-center gap-2 text-left cursor-pointer min-h-[32px]"
              >
                <span
                  className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 shrink-0 ${
                    attachDuePayLink ? 'bg-emerald-600' : 'bg-stone-300'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white shadow-2xs transition-transform ${
                      attachDuePayLink ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
                <span className="font-bold text-stone-800 text-[11px] sm:text-xs">
                  {language === 'bn'
                    ? 'বাকি টাকার QR কোড ছবি যুক্ত করুন (লিংক নয়)'
                    : 'Attach Due UPI QR Code Image'}
                </span>
              </button>

              {attachDuePayLink && (
                hasSavedUpi ? (
                  <button
                    type="button"
                    onClick={() => setShowQuickUpiBox((p) => !p)}
                    className="text-[10px] font-mono font-bold text-emerald-800 bg-white border border-emerald-300 px-2 py-1 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    UPI: {settings.upiId}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowQuickUpiBox((p) => !p)}
                    className="text-[11px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg hover:bg-amber-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {language === 'bn' ? '+ UPI ID দিন (QR চালু করতে)' : '+ Set UPI ID'}
                  </button>
                )
              )}
            </div>

            {showQuickUpiBox && (
              <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-emerald-300">
                <input
                  type="text"
                  value={quickUpiInput}
                  onChange={(e) => setQuickUpiInput(e.target.value)}
                  placeholder="e.g. 9876543210@ybl or shop@okaxis"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={handleSaveQuickUpi}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {language === 'bn' ? 'সেভ করুন' : 'Save'}
                </button>
              </div>
            )}
            <div className="text-[10px] text-emerald-800/80 font-medium leading-tight">
              {language === 'bn'
                ? '💡 "WhatsApp বিল" চাপলে সরাসরি কাস্টমারের নাম্বারে চ্যাট খুলবে (ও QR কপি হবে); আলাদাভাবে QR ছবি পাঠাতে "QR ছবি শেয়ার" চাপুন।'
                : '💡 "WhatsApp Bill" opens customer number directly; tap "QR Image" to share the QR card image.'}
            </div>
          </div>
        )}

        {/* 4. Bottom Footer Bar: WhatsApp Bill, QR Share, Edit & Delete */}
        <div className="p-2.5 sm:p-3 bg-white border-t border-stone-200 flex items-center justify-center gap-2 sm:gap-3 text-xs flex-wrap sm:flex-nowrap">
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="flex-1 min-w-[140px] max-w-[215px] min-h-[42px] py-2.5 px-3.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1caa51] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95 whitespace-nowrap shrink-0"
            title={language === 'bn' ? 'হোয়াটসঅ্যাপে সরাসরি কাস্টমারের নাম্বারে বিল পাঠান' : 'Send WhatsApp Bill directly to customer number'}
          >
            <Share2 className="w-4 h-4 text-white shrink-0" />
            <span className="whitespace-nowrap">
              {language === 'bn' ? 'WhatsApp বিল' : 'WhatsApp Bill'}
            </span>
          </button>

          {!isLabelMode && pendingDueForShare > 0 && attachDuePayLink && (
            <button
              type="button"
              onClick={handleShareQrCard}
              disabled={isSharingQrCard}
              className="flex-1 min-w-[120px] max-w-[175px] min-h-[42px] py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95 whitespace-nowrap shrink-0 disabled:opacity-60"
              title={language === 'bn' ? 'QR কোড কার্ড শেয়ার বা ডাউনলোড করুন' : 'Share or Download QR Card'}
            >
              <QrCode className="w-4 h-4 text-white shrink-0" />
              <span className="whitespace-nowrap">
                {isSharingQrCard
                  ? (language === 'bn' ? 'তৈরি হচ্ছে...' : 'Preparing...')
                  : (language === 'bn' ? 'QR ছবি শেয়ার' : 'QR Image')}
              </span>
            </button>
          )}

          {onEditBill && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditBill(bill);
              }}
              className="flex-1 max-w-[170px] py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title={language === 'bn' ? 'ইনভয়েস এডিট করুন' : 'Edit Invoice'}
            >
              <Edit2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>{language === 'bn' ? 'এডিট (Edit)' : 'Edit'}</span>
            </button>
          )}

          {onDeleteBill ? (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="flex-1 max-w-[170px] py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title={language === 'bn' ? 'ইনভয়েস মুছুন' : 'Delete Invoice'}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>{language === 'bn' ? 'ডিলিট (Delete)' : 'Delete'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs cursor-pointer transition-colors"
            >
              {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
