import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  Check,
  ShoppingCart,
  Boxes,
  TrendingUp,
  AlertTriangle,
  ArrowUpCircle,
  Printer,
  Barcode as BarcodeIcon,
  Sparkles,
  Download,
  Camera,
  BarChart3,
} from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { ProductStockItem, ThermalPrinterSettings, Language } from '../types';
import { useBackHandler } from '../utils/useBackHandler';
import { thermalPrinterService } from '../services/thermalPrinterService';
import { storageService } from '../services/storageService';
import { bengaliToEnglishDigits, makeValidEan13, exportProductsToExcel } from '../utils/barcodeUtils';

// Reusable crisp CODE128 & EAN13 Barcode Canvas/Image renderer for any SKU
const AutoBarcodeCanvas: React.FC<{
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  className?: string;
}> = ({ value, height = 34, width = 1.6, fontSize = 12, className = '' }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    const rawClean = (value || '').trim();
    if (!rawClean) {
      setDataUrl('');
      return;
    }
    const clean = bengaliToEnglishDigits(rawClean);
    try {
      const canvas = document.createElement('canvas');
      const dpr = 2.5;
      const numericOnly = clean.replace(/\D/g, '');
      const isEan = numericOnly.length === 12 || numericOnly.length === 13;
      const format = isEan ? 'EAN13' : 'CODE128';
      const codeToRender = isEan ? makeValidEan13(numericOnly) : clean;

      JsBarcode(canvas, codeToRender, {
        format,
        width: Math.max(2, Math.round(width * dpr)),
        height: Math.round(height * dpr),
        displayValue: true,
        fontSize: Math.round(fontSize * dpr),
        font: 'monospace',
        fontOptions: 'bold',
        textMargin: Math.round(3 * dpr),
        margin: Math.round(8 * dpr),
        background: '#ffffff',
        lineColor: '#000000',
      });
      setDataUrl(canvas.toDataURL('image/png'));
    } catch {
      setDataUrl('');
    }
  }, [value, height, width, fontSize]);

  if (!dataUrl) return null;
  return (
    <img
      src={dataUrl}
      alt={`Barcode ${value}`}
      className={`object-contain select-none bg-white rounded ${className}`}
    />
  );
};

// Extract 1 or 2 smart uppercase letters (preserves custom 1-2 letter prefix if provided, otherwise derives from product name e.g. "Zufar" -> "ZF", "Classic" -> "CL")
export const extractSkuPrefix = (prodName: string, existingCode?: string): string => {
  const existingAlpha = (existingCode || '').trim().toUpperCase().match(/^[A-Z]{1,2}/);
  if (existingAlpha) {
    return existingAlpha[0];
  }
  const cleanName = (prodName || '').trim().toUpperCase();
  const alphaOnly = cleanName.replace(/[^A-Z]/g, '');
  if (alphaOnly.length >= 2) {
    const firstWord = cleanName.split(/\s+/)[0].replace(/[^A-Z]/g, '');
    if (firstWord.length >= 2) {
      const firstLetter = firstWord[0];
      const consonants = firstWord.slice(1).replace(/[AEIOU]/g, '');
      if (consonants.length >= 1) {
        return `${firstLetter}${consonants[0]}`;
      }
      return firstWord.slice(0, 2);
    }
    return alphaOnly.slice(0, 2);
  }
  if (alphaOnly.length === 1) {
    return alphaOnly;
  }
  return 'CL';
};

// Generate automatic SKU encoding purchasePrice (Cost):
// [1-2 Alphabets] + [1st digit of Cost] + [6 Middle Digits] + [Remaining digits of Cost]
// Example: Cost = 500, Prefix = CL, Middle = 710251 => CL571025100
// Example: Cost = 150, Prefix = AM, Middle = 710251 => AM171025150
export const generateAutoSkuFromName = (
  prodName: string,
  seedSuffix?: string,
  costPrice?: string | number,
  existingCode?: string
): string => {
  const prefix = extractSkuPrefix(prodName, existingCode);
  const middle6 =
    seedSuffix && /^\d{6,7}$/.test(seedSuffix)
      ? seedSuffix
      : String(Math.floor(100000 + Math.random() * 900000));

  const parsedCost =
    costPrice !== undefined && costPrice !== '' ? Math.round(Number(costPrice)) : 0;
  if (!isNaN(parsedCost) && parsedCost > 0) {
    const costStr = String(parsedCost);
    const firstDigit = costStr.slice(0, 1);
    const lastDigits = costStr.slice(1);
    return `${prefix}${firstDigit}${middle6}${lastDigits}`;
  }

  return `${prefix}${middle6}`;
};

interface ProductStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductStockItem[];
  onSaveProduct: (data: {
    id?: string;
    name: string;
    price: number;
    purchasePrice?: number;
    stock?: number;
    addStockDelta?: number;
    unit?: string;
    category?: string;
    barcode?: string;
  }) => void;
  onAdjustStock: (productId: string, delta: number) => void;
  onDeleteProduct: (productId: string) => void;
  onSelectForBill?: (product: ProductStockItem, qty?: number) => void;
  onOpenBarcodeStudio?: (product: ProductStockItem) => void;
  onOpenRecycleBin?: () => void;
  onOpenPurchaseBillUpload?: () => void;
  onOpenStockReport?: () => void;
  initialEditProduct?: ProductStockItem | null;
  settings: ThermalPrinterSettings;
  language?: Language;
}

export const ProductStockModal: React.FC<ProductStockModalProps> = ({
  isOpen,
  onClose,
  products,
  onSaveProduct,
  onAdjustStock,
  onDeleteProduct,
  onSelectForBill,
  onOpenBarcodeStudio,
  onOpenRecycleBin,
  onOpenPurchaseBillUpload,
  onOpenStockReport,
  initialEditProduct,
  settings,
  language = 'bn',
}) => {
  const isBn = language === 'bn';

  useBackHandler(
    'productStockModal',
    isOpen,
    () => {
      onClose();
      return true;
    },
    45
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [stock, setStock] = useState('');
  const [barcode, setBarcode] = useState('');
  const [barcodeManuallyEdited, setBarcodeManuallyEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [autoSkuSeed, setAutoSkuSeed] = useState(() =>
    String(Math.floor(100000 + Math.random() * 900000))
  );
  const [unit, setUnit] = useState('Pcs');
  const [searchQuery, setSearchQuery] = useState('');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [quickAddStockId, setQuickAddStockId] = useState<string | null>(null);
  const [quickAddStockQty, setQuickAddStockQty] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const lowStockLimit = settings.lowStockThreshold ?? 5;
  const lowStockCount = useMemo(
    () => products.filter((p) => (Number(p.stock) || 0) <= lowStockLimit).length,
    [products, lowStockLimit]
  );

  // Stable effective barcode so the previewed barcode and saved barcode are 100% identical
  const effectiveFormBarcode = useMemo(() => {
    const trimmed = barcode.trim();
    if (trimmed) return trimmed;
    if (name.trim() || purchasePrice.trim()) {
      return generateAutoSkuFromName(name, autoSkuSeed, purchasePrice, barcode);
    }
    return '';
  }, [barcode, name, purchasePrice, autoSkuSeed]);

  // Match ONLY by exact barcode/SKU (even 1-character difference must be treated as a separate product & barcode)
  const matchedProductBySku = useMemo(() => {
    if (editingId) return null;
    const cleanCode = bengaliToEnglishDigits(barcode.trim()).toLowerCase();
    if (!cleanCode) return null;
    return (
      products.find((p) => {
        const pCode = bengaliToEnglishDigits((p.barcode || '').trim()).toLowerCase();
        return Boolean(pCode && pCode === cleanCode);
      }) || null
    );
  }, [barcode, products, editingId]);

  // Whenever user types a barcode in ProductStockModal, sync it with its rate (or matched product's rate) to BarcodeCustomDesign
  useEffect(() => {
    const activeBarcode = effectiveFormBarcode;
    if (!activeBarcode) return;
    const resolvedPrice =
      parseFloat(price) > 0
        ? parseFloat(price)
        : matchedProductBySku && matchedProductBySku.price > 0
        ? matchedProductBySku.price
        : 0;
    const resolvedName =
      name.trim() || (matchedProductBySku ? matchedProductBySku.name : '');

    if (resolvedPrice > 0) {
      const existingDesign = storageService.getBarcodeCustomDesign() || {};
      storageService.saveBarcodeCustomDesign({
        ...existingDesign,
        storeName: settings.storeName || existingDesign.storeName || 'MY SHOP',
        itemName: resolvedName || existingDesign.itemName || '',
        barcodeValue: activeBarcode,
        mrp: resolvedPrice,
        salePrice: resolvedPrice,
      });
    }
  }, [effectiveFormBarcode, price, name, matchedProductBySku, settings.storeName]);

  const hideCurrency =
    settings.hideCurrencySymbol ||
    settings.currencySymbol === '₹' ||
    !settings.currencySymbol;
  const sym = hideCurrency ? 'Rs ' : `${settings.currencySymbol} `;

  const filteredProducts = useMemo(() => {
    const sortStockFirst = (list: ProductStockItem[]): ProductStockItem[] => {
      return [...list].sort((a, b) => {
        const aHasStock = (Number(a.stock) || 0) > 0 ? 1 : 0;
        const bHasStock = (Number(b.stock) || 0) > 0 ? 1 : 0;
        if (aHasStock !== bHasStock) return bHasStock - aHasStock;
        return 0;
      });
    };

    const q = searchQuery.trim().toLowerCase();
    const baseList = showLowStockOnly
      ? products.filter((p) => (Number(p.stock) || 0) <= lowStockLimit)
      : products;

    if (!q) return sortStockFirst(baseList);

    // Sort: products starting with the query come first, then partial matches (in-stock items first within each group)
    const startsWith: ProductStockItem[] = [];
    const contains: ProductStockItem[] = [];

    for (const p of baseList) {
      const pName = p.name.toLowerCase();
      const pCode = (p.barcode || '').toLowerCase();
      if (pName.startsWith(q) || (pCode && pCode === q)) {
        startsWith.push(p);
      } else if (
        pName.includes(q) ||
        (pCode && pCode.includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
      ) {
        contains.push(p);
      }
    }
    return [...sortStockFirst(startsWith), ...sortStockFirst(contains)];
  }, [products, searchQuery, showLowStockOnly, lowStockLimit]);

  const totalProducts = products.length;
  const totalStockUnits = useMemo(
    () => products.reduce((sum, p) => sum + Math.max(0, p.stock || 0), 0),
    [products]
  );
  const totalStockValue = useMemo(
    () => products.reduce((sum, p) => sum + Math.max(0, p.stock || 0) * (p.price || 0), 0),
    [products]
  );

  // When opened with a target product to edit (e.g. from Stock Report Edit icon), populate Edit form immediately
  useEffect(() => {
    if (isOpen && initialEditProduct) {
      setFormError(null);
      setEditingId(initialEditProduct.id);
      setName(initialEditProduct.name || '');
      setPrice(
        initialEditProduct.price !== undefined && initialEditProduct.price !== null
          ? String(initialEditProduct.price)
          : '0'
      );
      setPurchasePrice(
        initialEditProduct.purchasePrice !== undefined && initialEditProduct.purchasePrice !== null
          ? String(initialEditProduct.purchasePrice)
          : ''
      );
      setStock(
        initialEditProduct.stock !== undefined && initialEditProduct.stock !== null
          ? String(initialEditProduct.stock)
          : '0'
      );
      setAutoSkuSeed(String(Math.floor(100000 + Math.random() * 900000)));
      const existingCode = (initialEditProduct.barcode || '').trim();
      setBarcode(existingCode);
      setBarcodeManuallyEdited(Boolean(existingCode));
      setUnit(initialEditProduct.unit || 'Pcs');

      requestAnimationFrame(() => {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => {
          nameInputRef.current?.focus();
        }, 150);
      });
    } else if (!isOpen) {
      setEditingId(null);
      setName('');
      setPrice('');
      setPurchasePrice('');
      setStock('');
      setBarcode('');
      setBarcodeManuallyEdited(false);
      setFormError(null);
      setUnit('Pcs');
    }
  }, [isOpen, initialEditProduct]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPrice('');
    setPurchasePrice('');
    setStock('');
    setBarcode('');
    setBarcodeManuallyEdited(false);
    setFormError(null);
    setAutoSkuSeed(String(Math.floor(100000 + Math.random() * 900000)));
    setUnit('Pcs');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName =
      name.trim() ||
      (matchedProductBySku ? matchedProductBySku.name : '') ||
      (barcode.trim() ? `Item ${barcode.trim()}` : '');

    if (!cleanName) {
      setFormError(isBn ? 'অনুগ্রহ করে প্রোডাক্টের নাম লিখুন' : 'Please enter product name');
      nameInputRef.current?.focus();
      return;
    }

    const rawPriceTrimmed = String(price ?? '').trim();
    const numericPrice = rawPriceTrimmed === '' ? (editingId ? 0 : NaN) : parseFloat(bengaliToEnglishDigits(rawPriceTrimmed));
    const parsedPrice =
      !isNaN(numericPrice) && numericPrice >= 0
        ? numericPrice
        : matchedProductBySku && matchedProductBySku.price >= 0
        ? matchedProductBySku.price
        : NaN;

    if (isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError(isBn ? 'অনুগ্রহ করে সঠিক বিক্রয় মূল্য লিখুন' : 'Please enter a valid sale price');
      return;
    }

    const cleanCostStr = bengaliToEnglishDigits(String(purchasePrice ?? '').trim());
    const parsedCost = cleanCostStr !== '' ? parseFloat(cleanCostStr) : undefined;
    const cleanStockStr = bengaliToEnglishDigits(String(stock ?? '').trim());
    const parsedStock = cleanStockStr !== '' ? parseInt(cleanStockStr, 10) : 0;

    // Use the exact same barcode shown in the live preview
    const finalBarcode = bengaliToEnglishDigits(
      effectiveFormBarcode ||
        generateAutoSkuFromName(cleanName, autoSkuSeed, parsedCost, barcode)
    ).trim();

    // Sync this product & barcode to the Barcode Label Studio so it's ready to print
    const existingDesign = storageService.getBarcodeCustomDesign() || {};
    storageService.saveBarcodeCustomDesign({
      ...existingDesign,
      storeName: settings.storeName || existingDesign.storeName || 'MY SHOP',
      itemName: cleanName,
      barcodeValue: finalBarcode,
      mrp: parsedPrice,
      salePrice: parsedPrice,
      purchasePrice: parsedCost !== undefined && !isNaN(parsedCost) ? parsedCost : undefined,
      showPurchasePrice: Boolean(parsedCost && parsedCost > 0),
      productQuantity: isNaN(parsedStock) ? 1 : Math.max(0, parsedStock),
    });

    onSaveProduct({
      id: editingId || (matchedProductBySku && !name.trim() ? matchedProductBySku.id : undefined),
      name: cleanName,
      price: parsedPrice,
      purchasePrice: parsedCost !== undefined && !isNaN(parsedCost) ? parsedCost : undefined,
      stock: isNaN(parsedStock) ? 0 : Math.max(0, parsedStock),
      unit: unit || 'Pcs',
      barcode: finalBarcode,
    });

    resetForm();
  };

  const handleStartEdit = (prod: ProductStockItem) => {
    setFormError(null);
    setEditingId(prod.id);
    setName(prod.name || '');
    setPrice(prod.price !== undefined && prod.price !== null ? String(prod.price) : '0');
    const costStr =
      prod.purchasePrice !== undefined && prod.purchasePrice !== null
        ? String(prod.purchasePrice)
        : '';
    setPurchasePrice(costStr);
    setStock(prod.stock !== undefined && prod.stock !== null ? String(prod.stock) : '0');
    setAutoSkuSeed(String(Math.floor(100000 + Math.random() * 900000)));
    // Always preserve the existing product barcode/SKU when opening edit
    const existingCode = (prod.barcode || '').trim();
    setBarcode(existingCode);
    setBarcodeManuallyEdited(Boolean(existingCode));
    setUnit(prod.unit || 'Pcs');

    // Scroll to the top edit form and focus name input so user immediately sees the loaded fields
    requestAnimationFrame(() => {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        nameInputRef.current?.focus();
      }, 150);
    });
  };

  const handleConfirmQuickStock = (productId: string) => {
    const delta = parseInt(quickAddStockQty, 10);
    if (!isNaN(delta) && delta !== 0) {
      onAdjustStock(productId, delta);
    }
    setQuickAddStockId(null);
    setQuickAddStockQty('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <Package className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                {isBn ? 'প্রোডাক্ট স্টক ও প্রাইস লিস্ট (Product Stock)' : 'Product Stock & Inventory'}
              </h2>
              <p className="text-[11px] text-blue-100">
                {isBn
                  ? 'প্রোডাক্ট সেভ রাখলে বিল করার সময় প্রথম অক্ষর লিখলেই নাম ও দাম চলে আসবে'
                  : 'Saved products auto-appear on first letter while billing'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenStockReport && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStockReport();
                }}
                title={isBn ? 'বর্তমান স্টকে কত টাকার মাল আছে তার সম্পূর্ণ রিপোর্ট দেখুন' : 'View Stock Valuation Report'}
                className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 flex items-center gap-1.5 text-xs font-black shadow-xs transition-colors cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{isBn ? 'স্টক রিপোর্ট' : 'Stock Report'}</span>
              </button>
            )}
            {onOpenPurchaseBillUpload && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPurchaseBillUpload();
                }}
                title={isBn ? 'বিল আপলোড করে স্বয়ংক্রিয় প্রোডাক্ট ও বারকোড যোগ (AI)' : 'Upload Purchase Bill (AI)'}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white flex items-center gap-1.5 text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'বিল স্ক্যান (AI)' : 'Scan Bill'}</span>
              </button>
            )}
            {onOpenRecycleBin && (
              <button
                type="button"
                onClick={onOpenRecycleBin}
                title={isBn ? 'রিসাইকেল বিন (Recycle Bin)' : 'Recycle Bin'}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 flex items-center gap-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'রিসাইকেল বিন' : 'Recycle Bin'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary Stats Bar */}
        <div className="grid grid-cols-3 gap-2 px-4 py-2.5 bg-stone-50 border-b border-stone-200 shrink-0">
          <div className="bg-white px-3 py-2 rounded-xl border border-stone-200/80 flex items-center gap-2">
            <Boxes className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <div className="text-[10px] font-semibold text-stone-500">
                {isBn ? 'মোট প্রোডাক্ট' : 'Total Products'}
              </div>
              <div className="text-xs sm:text-sm font-black text-stone-900 font-mono">
                {totalProducts}
              </div>
            </div>
          </div>
          <div className="bg-white px-3 py-2 rounded-xl border border-stone-200/80 flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <div className="text-[10px] font-semibold text-stone-500">
                {isBn ? 'মোট স্টক (পিস)' : 'Total Stock Qty'}
              </div>
              <div className="text-xs sm:text-sm font-black text-emerald-700 font-mono">
                {totalStockUnits}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onOpenStockReport) {
                onClose();
                onOpenStockReport();
              }
            }}
            className={`text-left bg-white px-3 py-2 rounded-xl border flex items-center gap-2 transition-colors ${
              onOpenStockReport
                ? 'border-indigo-200 hover:bg-indigo-50/70 cursor-pointer'
                : 'border-stone-200/80'
            }`}
          >
            <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-stone-500 truncate">
                {isBn ? 'স্টকের মোট মূল্য' : 'Stock Value'}
              </div>
              <div className="text-xs sm:text-sm font-black text-indigo-700 font-mono truncate">
                {sym}
                {totalStockValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              {onOpenStockReport && (
                <div className="text-[9px] font-bold text-indigo-600">
                  {isBn ? 'রিপোর্ট দেখুন →' : 'View Report →'}
                </div>
              )}
            </div>
          </button>
        </div>

        {/* Scrollable Content */}
        <div ref={scrollContainerRef} className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Add / Edit Product Stock Form */}
          <form
            onSubmit={handleSubmit}
            className={`p-3.5 sm:p-4 rounded-2xl border transition-all space-y-3 ${
              editingId
                ? 'bg-amber-50/90 border-amber-400 ring-2 ring-amber-200/70'
                : 'bg-blue-50/40 border-blue-200/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-extrabold text-stone-800 flex items-center gap-1.5">
                {editingId ? (
                  <Edit2 className="w-4 h-4 text-amber-600 stroke-[2.5]" />
                ) : (
                  <Plus className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                )}
                <span>
                  {editingId
                    ? isBn
                      ? 'প্রোডাক্ট ও স্টক সংশোধন করুন (Edit Product)'
                      : 'Edit Product & Stock'
                    : isBn
                    ? 'নতুন প্রোডাক্ট ও স্টক অ্যাড করুন (Add Product Stock)'
                    : 'Add New Product & Stock'}
                </span>
              </span>
              <div className="flex items-center gap-2">
                {!editingId && onOpenPurchaseBillUpload && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPurchaseBillUpload();
                    }}
                    className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isBn ? '📷 বিল আপলোড করে প্রোডাক্ট যোগ' : '📷 Upload Bill (AI Auto)'}</span>
                  </button>
                )}
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[11px] font-bold text-stone-500 hover:text-stone-800 underline cursor-pointer"
                  >
                    {isBn ? 'বাতিল করুন' : 'Cancel Edit'}
                  </button>
                )}
              </div>
            </div>

            {formError && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              {/* Product Name */}
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                  {isBn ? 'প্রোডাক্টের নাম *' : 'Product Name *'}
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  required={!matchedProductBySku && !barcode.trim()}
                  value={name}
                  autoCapitalize={settings?.autoCapitalizeItemNames !== false ? 'characters' : 'sentences'}
                  style={{ textTransform: settings?.autoCapitalizeItemNames !== false ? 'uppercase' : 'none' }}
                  onChange={(e) => {
                    const nextName = settings?.autoCapitalizeItemNames !== false ? e.target.value.toUpperCase() : e.target.value;
                    setName(nextName);
                    if (formError) setFormError(null);
                    // Only auto-generate/update SKU when adding a new product and user hasn't typed a custom SKU
                    if (!editingId && !barcodeManuallyEdited && (purchasePrice.trim() || barcode.trim())) {
                      setBarcode(
                        generateAutoSkuFromName(nextName, autoSkuSeed, purchasePrice)
                      );
                    }
                  }}
                  placeholder={
                    matchedProductBySku
                      ? matchedProductBySku.name
                      : isBn
                      ? 'যেমন: COTTON SAREE / শার্ট'
                      : 'e.g. COTTON SAREE / SHIRT'
                  }
                  className="w-full border border-stone-300 bg-white px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:border-blue-600 font-mono"
                />
              </div>

              {/* Selling Price */}
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                  {isBn ? 'বিক্রয় মূল্য (দর) *' : 'Sale Price *'}
                </label>
                <input
                  type="number"
                  required={!editingId && (!matchedProductBySku || matchedProductBySku.price <= 0)}
                  min="0"
                  step="any"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={
                    matchedProductBySku && matchedProductBySku.price > 0
                      ? String(matchedProductBySku.price)
                      : '0.00'
                  }
                  className="w-full border border-stone-300 bg-white px-3 py-2 rounded-xl text-xs sm:text-sm font-mono font-bold focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Stock Quantity */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                  {isBn ? 'স্টক পরিমাণ' : 'Stock Qty'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="0"
                  className="w-full border border-stone-300 bg-white px-3 py-2 rounded-xl text-xs sm:text-sm font-mono font-bold text-emerald-700 focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Cost Price (Optional - Auto encodes into SKU for new items) */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-stone-500 mb-1">
                  {isBn ? 'কেনা দাম (ঐচ্ছিক)' : 'Cost (Opt)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={purchasePrice}
                  onChange={(e) => {
                    const nextCost = e.target.value;
                    setPurchasePrice(nextCost);
                    // Preserve existing custom barcode when editing; auto-encode SKU for new items
                    if (!editingId && !barcodeManuallyEdited) {
                      setBarcode(
                        generateAutoSkuFromName(name, autoSkuSeed, nextCost, barcode)
                      );
                    }
                  }}
                  placeholder="0"
                  className="w-full border border-stone-200 bg-white px-2.5 py-2 rounded-xl text-xs sm:text-sm font-mono text-stone-700 focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Barcode / SKU + Automatic Live Barcode Generator Preview */}
              <div className="sm:col-span-12 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-stone-700 flex items-center gap-1.5">
                    <BarcodeIcon className="w-3.5 h-3.5 text-blue-600" />
                    <span>
                      {isBn
                        ? 'বারকোড / SKU নম্বর (প্রতিটি আলাদা SKU-তে আলাদা বারকোড তৈরি হবে)'
                        : 'Barcode / SKU Number (Each unique SKU creates its own barcode)'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const newSeed = String(Math.floor(100000 + Math.random() * 900000));
                      setAutoSkuSeed(newSeed);
                      setBarcodeManuallyEdited(false);
                      setBarcode(
                        generateAutoSkuFromName(name, newSeed, purchasePrice, barcode)
                      );
                    }}
                    className="text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-0.5 rounded-md cursor-pointer flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    <span>{isBn ? 'অটো SKU নিন' : 'Auto SKU'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => {
                    setBarcodeManuallyEdited(true);
                    setBarcode(bengaliToEnglishDigits(e.target.value));
                  }}
                  placeholder={
                    isBn
                      ? 'যেমন: LN589756800 বা ZF189756855 (কেনা দাম দিলে অটো জেনারেট হবে)'
                      : 'e.g. LN589756800 or ZF189756855 (Auto-generates with Cost)'
                  }
                  className="w-full border border-stone-300 bg-white px-3 py-2 rounded-xl text-xs sm:text-sm font-mono font-bold text-stone-900 focus:outline-none focus:border-blue-600"
                />

                {/* Automatic Generated Barcode Live Sticker Preview as soon as SKU or Name is typed */}
                {effectiveFormBarcode && (
                  <div className="p-3 bg-white rounded-2xl border-2 border-dashed border-blue-300 flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in duration-150">
                    <div className="flex flex-col items-center justify-center bg-white px-3 py-2 rounded-xl border border-stone-200 shadow-2xs min-w-[200px]">
                      <div className="text-[10px] font-mono font-black text-stone-900 uppercase tracking-wider leading-tight">
                        {settings.storeName ||
                          name.trim() ||
                          matchedProductBySku?.name ||
                          'MY SHOP'}
                      </div>
                      <AutoBarcodeCanvas
                        value={effectiveFormBarcode}
                        height={34}
                        width={1.55}
                        fontSize={12}
                        className="my-0.5 max-h-14"
                      />
                      <div className="text-[11px] font-mono font-black text-stone-900 leading-none">
                        MRP: Rs.{' '}
                        {price ||
                          (matchedProductBySku && matchedProductBySku.price > 0
                            ? String(matchedProductBySku.price)
                            : '0')}
                      </div>
                    </div>

                    <div className="flex flex-col items-center sm:items-end gap-1.5 text-center sm:text-right">
                      <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        {isBn ? '✅ বারকোড অটো জেনারেট হয়েছে!' : '✅ Barcode Auto-Generated!'}
                      </span>
                      <span className="text-[10px] text-stone-500">
                        {isBn
                          ? 'প্রোডাক্ট সেভ করলে এই বারকোডটি স্টকে যুক্ত হয়ে যাবে'
                          : 'Saving product links this barcode for camera scanning & printing'}
                      </span>
                      {onOpenBarcodeStudio && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleanName =
                              name.trim() ||
                              (matchedProductBySku ? matchedProductBySku.name : '') ||
                              (barcode.trim() ? `Item ${barcode.trim()}` : '');
                            const parsedPrice =
                              parseFloat(price) > 0
                                ? parseFloat(price)
                                : matchedProductBySku && matchedProductBySku.price > 0
                                ? matchedProductBySku.price
                                : 0;
                            const parsedCost = purchasePrice ? parseFloat(purchasePrice) : undefined;
                            const parsedStock = stock !== '' ? parseInt(stock, 10) : 1;
                            const finalBarcode =
                              effectiveFormBarcode ||
                              generateAutoSkuFromName(cleanName, autoSkuSeed, parsedCost, barcode);

                            if (cleanName) {
                              const saved = storageService.addOrUpdateProduct({
                                id: editingId || undefined,
                                name: cleanName,
                                price: parsedPrice,
                                purchasePrice: parsedCost && !isNaN(parsedCost) ? parsedCost : undefined,
                                stock: isNaN(parsedStock) ? 1 : Math.max(0, parsedStock),
                                unit: unit || 'Pcs',
                                barcode: finalBarcode,
                              });
                              onSaveProduct(saved);

                              const existingDesign = storageService.getBarcodeCustomDesign() || {};
                              storageService.saveBarcodeCustomDesign({
                                ...existingDesign,
                                storeName: settings.storeName || 'MY SHOP',
                                itemName: cleanName,
                                barcodeValue: finalBarcode,
                                mrp: parsedPrice,
                                salePrice: parsedPrice,
                                purchasePrice: parsedCost,
                                showPurchasePrice: Boolean(parsedCost && parsedCost > 0),
                                productQuantity: isNaN(parsedStock) ? 1 : Math.max(0, parsedStock),
                              });
                              onOpenBarcodeStudio(saved);
                              onClose();
                            }
                          }}
                          className="mt-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{isBn ? 'বারকোড রেডি ও প্রিন্ট করুন' : 'Make Barcode Ready & Print'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                editingId
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-blue-600 hover:bg-blue-500'
              }`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>
                {editingId
                  ? isBn
                    ? 'প্রোডাক্ট আপডেট করুন'
                    : 'Update Product Stock'
                  : isBn
                  ? 'স্টকে প্রোডাক্ট সেভ করুন (Save to Stock)'
                  : 'Save Product to Stock'}
              </span>
            </button>
          </form>

          {/* Search Saved Products & Excel Export */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isBn
                    ? 'প্রোডাক্টের প্রথম অক্ষর বা নাম লিখে খুঁজুন...'
                    : 'Type first letter or product name to search...'
                }
                className="w-full border border-stone-200 bg-stone-50 pl-10 pr-8 py-2.5 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {products.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowLowStockOnly((prev) => !prev)}
                  className={`shrink-0 px-3 py-2.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    showLowStockOnly
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                  title={isBn ? 'কম স্টক পণ্য দেখুন' : 'Show Low Stock Only'}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{isBn ? 'কম স্টক' : 'Low'}</span>
                  <span className="font-mono font-black">({lowStockCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportProductsToExcel(products)}
                  className="shrink-0 px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                  title={isBn ? 'সমস্ত প্রোডাক্ট ও বারকোড এক্সেল ফাইলে ডাউনলোড করুন' : 'Export all products to Excel file'}
                >
                  <Download className="w-4 h-4 text-emerald-700" />
                  <span>{isBn ? 'এক্সেল ডাউনলোড' : 'Excel Export'}</span>
                </button>
              </>
            )}
          </div>

          {/* Product Stock List */}
          {filteredProducts.length === 0 ? (
            <div className="text-center py-8 px-4 bg-stone-50 rounded-2xl border border-dashed border-stone-200">
              <Package className="w-8 h-8 text-stone-300 mx-auto mb-2" />
              <p className="text-xs sm:text-sm font-semibold text-stone-600">
                {searchQuery
                  ? isBn
                    ? `"${searchQuery}" দিয়ে কোনো প্রোডাক্ট পাওয়া যায়নি`
                    : `No product found matching "${searchQuery}"`
                  : showLowStockOnly
                  ? isBn
                    ? 'কোনো কম স্টক পণ্য নেই'
                    : 'No low stock products found'
                  : isBn
                  ? 'এখনো কোনো প্রোডাক্ট স্টকে যোগ করা হয়নি'
                  : 'No products added to stock yet'}
              </p>
              <p className="text-[11px] text-stone-400 mt-1">
                {isBn
                  ? 'উপরের বক্সে প্রোডাক্টের নাম, দাম এবং স্টক সংখ্যা লিখে সেভ করুন'
                  : 'Add product name, selling price, and stock quantity above'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100 border border-stone-200 rounded-2xl overflow-hidden bg-white">
              {filteredProducts.map((prod) => {
                const isLowStock = (prod.stock || 0) <= lowStockLimit && (prod.stock || 0) > 0;
                const isOutOfStock = (prod.stock || 0) <= 0;
                const isAddingStock = quickAddStockId === prod.id;

                return (
                  <div
                    key={prod.id}
                    className="p-3 sm:p-3.5 hover:bg-stone-50/80 transition-colors flex flex-col gap-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {/* Left: Product Name & Price */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs sm:text-sm text-stone-900 truncate">
                            {prod.name}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-mono flex items-center gap-1 ${
                              isOutOfStock
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : isLowStock
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isLowStock && <AlertTriangle className="w-2.5 h-2.5" />}
                            <span>
                              {isBn ? 'স্টক:' : 'Stock:'} {prod.stock || 0} {prod.unit || 'Pcs'}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs flex-wrap">
                          <span className="font-mono font-extrabold text-blue-700">
                            {isBn ? 'বিক্রয় দর:' : 'Price:'} {sym}
                            {prod.price.toFixed(0)}
                          </span>
                          {prod.purchasePrice !== undefined && prod.purchasePrice > 0 && (
                            <span className="font-mono text-[11px] text-stone-400">
                              {isBn ? 'কেনা:' : 'Cost:'} {sym}
                              {prod.purchasePrice.toFixed(0)}
                            </span>
                          )}
                          {prod.barcode && (
                            <div className="w-full pt-1.5 flex items-center gap-2 flex-wrap">
                              <div className="inline-flex flex-col items-center bg-white px-2.5 py-1 rounded-xl border border-stone-200 shadow-2xs">
                                <AutoBarcodeCanvas
                                  value={prod.barcode}
                                  height={26}
                                  width={1.35}
                                  fontSize={10}
                                  className="max-h-11"
                                />
                              </div>
                              {onOpenBarcodeStudio && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existingDesign =
                                      storageService.getBarcodeCustomDesign() || {};
                                    storageService.saveBarcodeCustomDesign({
                                      ...existingDesign,
                                      storeName:
                                        settings.storeName ||
                                        existingDesign.storeName ||
                                        'MY SHOP',
                                      itemName: prod.name,
                                      barcodeValue: prod.barcode,
                                      mrp: prod.price,
                                      salePrice: prod.price,
                                      purchasePrice: prod.purchasePrice,
                                      showPurchasePrice: Boolean(prod.purchasePrice && prod.purchasePrice > 0),
                                      productQuantity: prod.stock !== undefined ? prod.stock : 1,
                                    });
                                    onOpenBarcodeStudio(prod);
                                    onClose();
                                  }}
                                  className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  title={
                                    isBn
                                      ? 'এই বারকোডটি প্রিন্ট বা কাস্টমাইজ করুন'
                                      : 'Print or customize this barcode label'
                                  }
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>{isBn ? 'বারকোড প্রিন্ট' : 'Print Barcode'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Quick Actions */}
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        {onSelectForBill && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectForBill(prod, 1);
                              onClose();
                            }}
                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                            title={isBn ? 'বিলে যোগ করুন' : 'Add to Bill'}
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>{isBn ? '+ বিলে নিন' : '+ Bill'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (isAddingStock) {
                              setQuickAddStockId(null);
                            } else {
                              setQuickAddStockId(prod.id);
                              setQuickAddStockQty('');
                            }
                          }}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          title={isBn ? 'নতুন স্টক যোগ করুন' : 'Add Stock'}
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          <span>{isBn ? '+ স্টক' : '+ Stock'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEdit(prod)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border transition-colors cursor-pointer ${
                            editingId === prod.id
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                          title={isBn ? 'প্রোডাক্ট এডিট করুন' : 'Edit product'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>{isBn ? 'এডিট' : 'Edit'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === prod.id) {
                              resetForm();
                            }
                            onDeleteProduct(prod.id);
                          }}
                          className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 border border-stone-200 rounded-xl transition-colors cursor-pointer"
                          title={isBn ? 'ডিলিট' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Quick Add Stock Row */}
                    {isAddingStock && (
                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap bg-emerald-50/50 p-2 rounded-xl">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-bold text-emerald-800">
                            {isBn ? 'দ্রুত স্টক বাড়ান:' : 'Quick Add:'}
                          </span>
                          {[1, 5, 10, 20, 50].map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() => onAdjustStock(prod.id, num)}
                              className="px-2 py-1 bg-white hover:bg-emerald-600 hover:text-white text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer"
                            >
                              +{num}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            value={quickAddStockQty}
                            onChange={(e) => setQuickAddStockQty(e.target.value)}
                            placeholder={isBn ? 'সংখ্যা লিখুন' : 'Qty'}
                            className="w-20 border border-emerald-300 bg-white px-2 py-1 rounded-lg text-xs font-mono font-bold focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmQuickStock(prod.id)}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                          >
                            {isBn ? 'যোগ করুন' : 'Add'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
