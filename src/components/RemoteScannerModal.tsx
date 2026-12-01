import React, { useEffect, useRef, useState, useCallback } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Smartphone,
  Tablet,
  X,
  QrCode,
  Copy,
  Check,
  RefreshCw,
  Wifi,
  WifiOff,
  Camera,
  Zap,
  Volume2,
  VolumeX,
  ZoomIn,
  Send,
  ArrowRight,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Share2,
  Bluetooth,
  Keyboard,
  Unplug,
  Info,
} from 'lucide-react';
import { Language } from '../types';
import { useBackHandler } from '../utils/useBackHandler';
import { playBarcodeBeep, playBarcodeWarningBeep } from './BarcodeScannerModal';
import {
  RemoteScannerConnection,
  RemoteConnectionState,
  RemoteRoomPresence,
  RemoteScanAckEvent,
  buildMobileScannerShareUrl,
  normalizeScannerRoomCode,
} from '../services/remoteScannerService';
import {
  bluetoothScannerService,
  BluetoothScannerStatus,
} from '../services/bluetoothScannerService';

interface ScannedLogEntry {
  scanId: string;
  barcode: string;
  scannedAt: number;
  status: 'sending' | 'added' | 'incremented' | 'needs_price' | 'duplicate_confirm' | 'error';
  itemName?: string;
  price?: number;
  qtyInBill?: number;
}

export interface RemoteScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: Language;
  initialMode?: 'tablet' | 'mobile' | 'bluetooth';
  // Tablet receiver props
  tabletRoomCode: string;
  isTabletReceiverActive: boolean;
  tabletConnectionState: RemoteConnectionState;
  tabletPresence: RemoteRoomPresence;
  autoIncrementDuplicate: boolean;
  onToggleTabletReceiver: (active: boolean) => void;
  onRegenerateRoomCode: () => void;
  onToggleAutoIncrementDuplicate: (enabled: boolean) => void;
  // Mobile scanner launch prop (e.g. from ?scanRoom=XXXXXX)
  initialMobileRoomCode?: string;
  currencySymbol?: string;
  // Direct local Bluetooth/HID barcode test callback
  onDirectBarcodeScan?: (barcode: string) => void;
}

export const RemoteScannerModal: React.FC<RemoteScannerModalProps> = ({
  isOpen,
  onClose,
  language = 'bn',
  initialMode = 'tablet',
  tabletRoomCode,
  isTabletReceiverActive,
  tabletConnectionState,
  tabletPresence,
  autoIncrementDuplicate,
  onToggleTabletReceiver,
  onRegenerateRoomCode,
  onToggleAutoIncrementDuplicate,
  initialMobileRoomCode = '',
  currencySymbol = 'Rs.',
  onDirectBarcodeScan,
}) => {
  const isBn = language === 'bn';
  const [mode, setMode] = useState<'tablet' | 'mobile' | 'bluetooth'>(initialMode);
  const [btStatus, setBtStatus] = useState<BluetoothScannerStatus>(() =>
    bluetoothScannerService.getStatus()
  );
  const [btHidTestInput, setBtHidTestInput] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Mobile scanner state
  const [mobileCodeInput, setMobileCodeInput] = useState(
    normalizeScannerRoomCode(initialMobileRoomCode)
  );
  const [connectedMobileRoom, setConnectedMobileRoom] = useState(
    normalizeScannerRoomCode(initialMobileRoomCode)
  );
  const [mobileConnState, setMobileConnState] =
    useState<RemoteConnectionState>('disconnected');
  const [mobilePresence, setMobilePresence] = useState<RemoteRoomPresence>({
    roomCode: '',
    tabletCount: 0,
    mobileCount: 0,
  });
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [scanLogs, setScanLogs] = useState<ScannedLogEntry[]>([]);

  // Mobile camera state
  const scannerRegionId = 'pos-remote-mobile-scanner-reader';
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const nativeDetectorTimerRef = useRef<number | null>(null);
  const lastScannedRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const lastGlobalScanTimeRef = useRef<number>(0);
  const mobileConnRef = useRef<RemoteScannerConnection | null>(null);

  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  soundEnabledRef.current = soundEnabled;
  const cameraOpLockRef = useRef<Promise<void>>(Promise.resolve());
  const isDetectingFrameRef = useRef(false);
  const [viewfinderBanner, setViewfinderBanner] = useState<{
    text: string;
    tone: 'sending' | 'ok' | 'warn';
  } | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  useBackHandler(
    'remoteScannerModal',
    isOpen,
    () => {
      onClose();
      return true;
    },
    60
  );

  // Sync Bluetooth BLE scanner status
  useEffect(() => {
    const unsub = bluetoothScannerService.subscribeStatus((status) => {
      setBtStatus(status);
    });
    return unsub;
  }, []);

  // Sync mode when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    if (initialMobileRoomCode) {
      const clean = normalizeScannerRoomCode(initialMobileRoomCode);
      setMobileCodeInput(clean);
      setConnectedMobileRoom(clean);
    }
  }, [isOpen, initialMode, initialMobileRoomCode]);

  // Auto-enable Tablet receiver when user opens in Tablet mode
  useEffect(() => {
    if (isOpen && mode === 'tablet' && !isTabletReceiverActive) {
      onToggleTabletReceiver(true);
    }
  }, [isOpen, mode, isTabletReceiverActive, onToggleTabletReceiver]);

  // Generate QR code for Tablet Pairing URL
  const shareUrl = buildMobileScannerShareUrl(tabletRoomCode);
  useEffect(() => {
    if (!isOpen || !shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [isOpen, shareUrl]);

  // Stop mobile camera helper (serialized to avoid Html5Qrcode state-transition errors)
  const stopMobileCamera = useCallback(() => {
    cameraOpLockRef.current = cameraOpLockRef.current.then(async () => {
      if (nativeDetectorTimerRef.current) {
        window.clearInterval(nativeDetectorTimerRef.current);
        nativeDetectorTimerRef.current = null;
      }
      isDetectingFrameRef.current = false;
      const inst = html5QrCodeRef.current;
      if (!inst) return;
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {}
      html5QrCodeRef.current = null;
    });
    return cameraOpLockRef.current;
  }, []);

  // Connect Mobile real-time relay (soundEnabled intentionally read via ref so toggling sound NEVER drops connection!)
  useEffect(() => {
    if (!isOpen || mode !== 'mobile' || !connectedMobileRoom || connectedMobileRoom.length < 4) {
      if (mobileConnRef.current) {
        mobileConnRef.current.destroy();
        mobileConnRef.current = null;
      }
      setMobileConnState('disconnected');
      return;
    }

    const conn = new RemoteScannerConnection({
      roomCode: connectedMobileRoom,
      role: 'mobile',
      onStateChange: (st) => setMobileConnState(st),
      onPresence: (pres) => setMobilePresence(pres),
      onAck: (ack: RemoteScanAckEvent) => {
        if (ack.status === 'added' || ack.status === 'incremented') {
          playBarcodeBeep(soundEnabledRef.current);
          try {
            if (navigator.vibrate) navigator.vibrate(50);
          } catch {}
          setViewfinderBanner({
            text: `✅ ${ack.itemName || 'Added'}${typeof ack.qtyInBill === 'number' ? ` (x${ack.qtyInBill})` : ''}`,
            tone: 'ok',
          });
        } else if (ack.status === 'needs_price' || ack.status === 'duplicate_confirm') {
          playBarcodeWarningBeep(soundEnabledRef.current);
          try {
            if (navigator.vibrate) navigator.vibrate([70, 40, 70]);
          } catch {}
          setViewfinderBanner({
            text: `⚠️ ${ack.itemName || 'Check Tablet'}`,
            tone: 'warn',
          });
        }

        setScanLogs((prev) =>
          prev.map((entry) =>
            entry.scanId === ack.scanId
              ? {
                  ...entry,
                  status: ack.status || (ack.matched ? 'added' : 'needs_price'),
                  itemName: ack.itemName,
                  price: ack.price,
                  qtyInBill: ack.qtyInBill,
                }
              : entry
          )
        );
      },
    });

    mobileConnRef.current = conn;
    conn.connect();

    return () => {
      conn.destroy();
      mobileConnRef.current = null;
    };
  }, [isOpen, mode, connectedMobileRoom]);

  // Keep screen awake while scanning on Mobile so screen never locks mid-bill
  useEffect(() => {
    if (!isOpen || mode !== 'mobile' || connectedMobileRoom.length < 4) return;
    let wakeLock: any = null;
    const reqWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && (navigator as any).wakeLock?.request) {
          wakeLock = await (navigator as any).wakeLock.request('screen');
        }
      } catch {}
    };
    reqWakeLock();
    return () => {
      try {
        if (wakeLock && wakeLock.release) wakeLock.release();
      } catch {}
    };
  }, [isOpen, mode, connectedMobileRoom]);

  // Auto-hide viewfinder flash banner cleanly
  useEffect(() => {
    if (!viewfinderBanner) return;
    const t = window.setTimeout(() => setViewfinderBanner(null), 2400);
    return () => window.clearTimeout(t);
  }, [viewfinderBanner]);

  // Send scanned barcode to Tablet (stable identity: never causes camera restart)
  const sendScannedBarcodeToTablet = useCallback(
    (rawCode: string, bypassCooldown = false) => {
      const cleanCode = (rawCode || '').trim();
      if (!cleanCode || !mobileConnRef.current) return;

      const now = Date.now();
      if (!bypassCooldown) {
        if (
          lastScannedRef.current.code !== cleanCode &&
          now - lastGlobalScanTimeRef.current < 250
        ) {
          return;
        }
        if (
          lastScannedRef.current.code === cleanCode &&
          now - lastScannedRef.current.time < 1800
        ) {
          return;
        }
      }
      lastGlobalScanTimeRef.current = now;
      lastScannedRef.current = { code: cleanCode, time: now };

      playBarcodeBeep(soundEnabledRef.current);
      try {
        if (navigator.vibrate) navigator.vibrate(45);
      } catch {}

      setViewfinderBanner({ text: `📡 ${cleanCode}`, tone: 'sending' });
      const scanId = mobileConnRef.current.sendBarcodeScan(cleanCode, 1);
      setScanLogs((prev) => [
        {
          scanId,
          barcode: cleanCode,
          scannedAt: now,
          status: 'sending',
        },
        ...prev.slice(0, 24),
      ]);
    },
    []
  );

  // Guarded native BarcodeDetector loop (skips overlapping frames and background tabs)
  const attachNativeDetector = useCallback(() => {
    if (nativeDetectorTimerRef.current) {
      window.clearInterval(nativeDetectorTimerRef.current);
      nativeDetectorTimerRef.current = null;
    }
    const BarcodeDetectorApi = (window as any).BarcodeDetector;
    if (!BarcodeDetectorApi) return;

    try {
      const detector = new BarcodeDetectorApi({
        formats: [
          'code_128',
          'ean_13',
          'ean_8',
          'upc_a',
          'upc_e',
          'code_39',
          'code_93',
          'itf',
          'qr_code',
        ],
      });
      nativeDetectorTimerRef.current = window.setInterval(async () => {
        if (document.hidden || isDetectingFrameRef.current) return;
        const regionEl = document.getElementById(scannerRegionId);
        const videoEl = regionEl?.querySelector('video') as HTMLVideoElement | null;
        if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth <= 0) return;

        isDetectingFrameRef.current = true;
        try {
          const barcodes = await detector.detect(videoEl);
          if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
            sendScannedBarcodeToTablet(String(barcodes[0].rawValue));
          }
        } catch {
        } finally {
          isDetectingFrameRef.current = false;
        }
      }, 140);
    } catch {}
  }, [sendScannedBarcodeToTablet]);

  const startMobileCamera = useCallback(
    (camMode: 'environment' | 'user') => {
      cameraOpLockRef.current = cameraOpLockRef.current.then(async () => {
        setIsCameraStarting(true);
        setCameraError(null);

        if (nativeDetectorTimerRef.current) {
          window.clearInterval(nativeDetectorTimerRef.current);
          nativeDetectorTimerRef.current = null;
        }
        isDetectingFrameRef.current = false;
        if (html5QrCodeRef.current) {
          try {
            if (html5QrCodeRef.current.isScanning) {
              await html5QrCodeRef.current.stop();
            }
            html5QrCodeRef.current.clear();
          } catch {}
          html5QrCodeRef.current = null;
        }

        try {
          const el = document.getElementById(scannerRegionId);
          if (!el) {
            setIsCameraStarting(false);
            return;
          }

          const formatsToSupport = [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.CODE_93,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.QR_CODE,
          ];

          const hasNativeDetector = Boolean((window as any).BarcodeDetector);
          const qr = new Html5Qrcode(scannerRegionId, {
            formatsToSupport,
            verbose: false,
            useBarCodeDetectorIfSupported: !hasNativeDetector,
          });
          html5QrCodeRef.current = qr;

          const config = {
            fps: hasNativeDetector ? 12 : 18,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
              width: Math.max(210, Math.floor(viewfinderWidth * 0.9)),
              height: Math.max(100, Math.floor(viewfinderHeight * 0.56)),
            }),
            aspectRatio: 1.6,
            disableFlip: false,
          };

          try {
            await qr.start(
              { facingMode: camMode },
              config,
              (decodedText) => sendScannedBarcodeToTablet(decodedText),
              () => {}
            );
          } catch {
            const cameras = await Html5Qrcode.getCameras();
            if (cameras && cameras.length > 0) {
              const backCam =
                cameras.find((c) => /back|rear|environment/i.test(c.label)) ||
                cameras[cameras.length - 1];
              await qr.start(
                backCam.id,
                config,
                (decodedText) => sendScannedBarcodeToTablet(decodedText),
                () => {}
              );
            } else {
              throw new Error(
                isBn
                  ? 'মোবাইল ক্যামেরা পাওয়া যায়নি বা পারমিশন দেওয়া হয়নি।'
                  : 'Camera not found or permission denied.'
              );
            }
          }

          try {
            await qr.applyVideoConstraints({
              advanced: [{ focusMode: 'continuous' } as any],
            });
          } catch {}

          attachNativeDetector();
        } catch (err: any) {
          setCameraError(
            err?.message ||
              (isBn
                ? 'ক্যামেরা চালু করা যায়নি। ব্রাউজারে Camera Permission Allow করুন।'
                : 'Could not start camera. Please allow camera permission.')
          );
        } finally {
          setIsCameraStarting(false);
        }
      });
      return cameraOpLockRef.current;
    },
    [attachNativeDetector, isBn, sendScannedBarcodeToTablet]
  );

  // Start/stop camera automatically in mobile mode when connected to a room
  useEffect(() => {
    if (isOpen && mode === 'mobile' && connectedMobileRoom.length >= 4) {
      const timer = window.setTimeout(() => {
        startMobileCamera(facingMode);
      }, 100);
      return () => {
        window.clearTimeout(timer);
        stopMobileCamera();
      };
    } else {
      stopMobileCamera();
    }
  }, [isOpen, mode, connectedMobileRoom, facingMode, startMobileCamera, stopMobileCamera]);

  const handleToggleTorch = async () => {
    const inst = html5QrCodeRef.current;
    if (!inst || !inst.isScanning) return;
    try {
      const next = !torchOn;
      await inst.applyVideoConstraints({ advanced: [{ torch: next } as any] });
      setTorchOn(next);
    } catch {}
  };

  const handleSetZoom = async (z: number) => {
    setZoomLevel(z);
    const inst = html5QrCodeRef.current;
    if (!inst || !inst.isScanning) return;
    try {
      await inst.applyVideoConstraints({ advanced: [{ zoom: z } as any] });
    } catch {
      const regionEl = document.getElementById(scannerRegionId);
      const videoEl = regionEl?.querySelector('video') as HTMLVideoElement | null;
      if (videoEl) {
        videoEl.style.transform = z > 1 ? `scale(${z})` : 'none';
      }
    }
  };

  const handleCopyCode = () => {
    try {
      navigator.clipboard.writeText(tabletRoomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  const handleShareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: isBn ? 'মোবাইল বারকোড স্ক্যানার লিংক' : 'Mobile Barcode Scanner Link',
          text: isBn
            ? `টেবলেটে বিল করার জন্য এই লিংকে ক্লিক করে মোবাইল দিয়ে স্ক্যান করুন (কোড: ${tabletRoomCode})`
            : `Open on Mobile to scan barcodes straight to Tablet bill (Code: ${tabletRoomCode})`,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    handleCopyLink();
  };

  const handleConnectMobileCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeScannerRoomCode(mobileCodeInput);
    if (clean.length < 4) return;
    setConnectedMobileRoom(clean);
  };

  const handleSendManualBarcode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualBarcodeInput.trim();
    if (!clean) return;
    sendScannedBarcodeToTablet(clean, true);
    setManualBarcodeInput('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-lg overflow-hidden my-auto flex flex-col max-h-[94vh]">
        {/* Top Modal Header + Mode Switcher */}
        <div className="px-4 py-3 bg-stone-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black tracking-tight truncate">
                {isBn
                  ? '📱 মোবাইল স্ক্যান → টেবলেট বিল'
                  : '📱 Mobile Scan → Tablet Bill'}
              </h3>
              <p className="text-[10px] text-stone-400 truncate">
                {isBn
                  ? 'মোবাইলে স্ক্যান করুন, সাথে সাথে টেবলেটের বিলে যোগ হবে'
                  : 'Scan products with Mobile camera, add instantly to Tablet'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            title={isBn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="p-2 bg-stone-100 border-b border-stone-200 grid grid-cols-3 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('tablet')}
            className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              mode === 'tablet'
                ? 'bg-white text-emerald-700 shadow-xs border border-emerald-200'
                : 'text-stone-600 hover:bg-white/60'
            }`}
          >
            <Tablet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">{isBn ? 'টেবলেট' : 'Tablet'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('mobile')}
            className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              mode === 'mobile'
                ? 'bg-white text-blue-700 shadow-xs border border-blue-200'
                : 'text-stone-600 hover:bg-white/60'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">{isBn ? 'মোবাইল' : 'Mobile'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('bluetooth')}
            className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer relative ${
              mode === 'bluetooth'
                ? 'bg-white text-indigo-700 shadow-xs border border-indigo-200'
                : 'text-stone-600 hover:bg-white/60'
            }`}
          >
            <Bluetooth className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">{isBn ? 'ব্লুটুথ' : 'Bluetooth'}</span>
            {btStatus.connected && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            )}
          </button>
        </div>

        {/* BODY */}
        <div className="overflow-y-auto flex-1">
          {mode === 'bluetooth' ? (
            <div className="p-4 space-y-3.5">
              {/* 1. Web Bluetooth BLE Barcode Gun Connection */}
              <div
                className={`p-3.5 rounded-2xl border space-y-2.5 ${
                  btStatus.connected
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-indigo-50/70 border-indigo-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        btStatus.connected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      <Bluetooth className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-black text-stone-900">
                        {isBn
                          ? 'ব্লুটুথ স্ক্যানার কানেক্ট করুন (BLE)'
                          : 'Connect Bluetooth Barcode Scanner (BLE)'}
                      </h4>
                      <p className="text-[11px] text-stone-600">
                        {btStatus.connected
                          ? isBn
                            ? `🟢 কানেক্টেড: ${btStatus.deviceName}`
                            : `🟢 Connected: ${btStatus.deviceName}`
                          : isBn
                          ? 'ব্লুটুথ (BLE) বারকোড গান সরাসরি ব্রাউজার থেকে পেয়ার করুন'
                          : 'Pair a BLE Bluetooth barcode scanner gun directly'}
                      </p>
                    </div>
                  </div>
                </div>

                {btStatus.lastBarcode && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-white/90 border border-emerald-200 text-[11px] font-mono font-bold text-emerald-900 flex items-center justify-between">
                    <span>{isBn ? 'সর্বশেষ ব্লুটুথ স্ক্যান:' : 'Last Bluetooth Scan:'}</span>
                    <span>{btStatus.lastBarcode}</span>
                  </div>
                )}

                {btStatus.error && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold leading-relaxed">
                    {btStatus.error}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {btStatus.connected ? (
                    <button
                      type="button"
                      onClick={() => bluetoothScannerService.disconnect()}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Unplug className="w-4 h-4" />
                      <span>{isBn ? 'ডিসকানেক্ট করুন' : 'Disconnect Scanner'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={btStatus.isConnecting}
                      onClick={() => bluetoothScannerService.connect()}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {btStatus.isConnecting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Bluetooth className="w-4 h-4" />
                      )}
                      <span>
                        {btStatus.isConnecting
                          ? isBn
                            ? 'খোঁজা হচ্ছে...'
                            : 'Searching...'
                          : isBn
                          ? '🔵 ব্লুটুথ স্ক্যানার খুঁজুন ও কানেক্ট করুন'
                          : '🔵 Search & Connect BLE Scanner'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Bluetooth HID Keyboard Mode (Auto-Ready) */}
              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Keyboard className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-black text-stone-900">
                      {isBn
                        ? 'ব্লুটুথ HID স্ক্যানার (অটো-রেডি)'
                        : 'Bluetooth HID Keyboard Scanner'}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                    {isBn ? '🟢 চালু আছে' : '🟢 AUTO READY'}
                  </span>
                </div>

                <p className="text-[11px] text-stone-600 leading-relaxed">
                  {isBn
                    ? 'যেকোনো Bluetooth বারকোড গান (বা মোবাইলের "Bluetooth Keyboard & Barcode Scanner" অ্যাপ) টেবলেটের Bluetooth Settings থেকে পেয়ার করে নিলেই সরাসরি স্ক্যান হয়ে বিলে প্রোডাক্ট যোগ হবে!'
                    : 'Any Bluetooth barcode gun (or Phone Bluetooth HID Keyboard Scanner app) paired in Tablet Bluetooth Settings works automatically on the billing screen.'}
                </p>

                {onDirectBarcodeScan && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = btHidTestInput.trim();
                      if (!clean) return;
                      onDirectBarcodeScan(clean);
                      setBtHidTestInput('');
                    }}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={btHidTestInput}
                      onChange={(e) => setBtHidTestInput(e.target.value)}
                      placeholder={
                        isBn
                          ? 'এখানে কার্সার রেখে ব্লুটুথ স্ক্যান টেস্ট করুন...'
                          : 'Focus here & scan to test Bluetooth HID...'
                      }
                      className="flex-1 bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={!btHidTestInput.trim()}
                      className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'যোগ' : 'Add'}
                    </button>
                  </form>
                )}
              </div>

              {/* 3. Honest Explanation for Phone Camera -> Tablet over Bluetooth */}
              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 font-black text-xs">
                  <Info className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {isBn
                      ? 'মোবাইল দিয়ে ব্লুটুথে স্ক্যান করার ২টি সহজ উপায়'
                      : '2 Ways to Scan from Phone over Bluetooth'}
                  </span>
                </div>
                <div className="text-[11px] text-stone-700 space-y-1.5 leading-relaxed">
                  <p>
                    {isBn
                      ? '⚠️ ব্রাউজারের নিরাপত্তার কারণে একটি ফোনের ব্রাউজার থেকে সরাসরি আরেকটি টেবলেটের ব্রাউজারে ব্লুটুথ দিয়ে ক্যামেরা পাঠানো যায় না। তবে নিচের ২টি উপায়ে ব্লুটুথ দিয়েই কাজ হবে:'
                      : '⚠️ Browsers cannot directly stream a camera browser-to-browser via raw Bluetooth, but these 2 Bluetooth methods work:'}
                  </p>
                  <p className="font-semibold text-stone-900">
                    {isBn
                      ? '১) WiFi ছাড়া Bluetooth Tethering: মোবাইলের Settings → Hotspot → Bluetooth Tethering অন করে টেবলেট ব্লুটুথে কানেক্ট করুন, তারপর উপরের "মোবাইল" ট্যাব দিয়ে স্ক্যান করুন।'
                      : '1) Bluetooth Tethering (No WiFi needed): Turn on Mobile Bluetooth Tethering, pair Tablet via Bluetooth, then use the "Mobile" tab above.'}
                  </p>
                  <p className="font-semibold text-stone-900">
                    {isBn
                      ? '২) Bluetooth Keyboard Scanner অ্যাপ: মোবাইলে "Bluetooth Keyboard & Scanner" অ্যাপ দিয়ে টেবলেটে ব্লুটুথ পেয়ার করলে সরাসরি এই অ্যাপের বিলে স্ক্যান হয়ে যাবে।'
                      : '2) Phone Bluetooth HID App: Pair your phone as a Bluetooth Keyboard Scanner in Tablet settings to scan straight into the bill.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setMode('tablet')}
                  className="w-full py-2 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold cursor-pointer"
                >
                  {isBn
                    ? '📱 টেবলেট QR কোড দেখুন (Bluetooth Tethering / WiFi)'
                    : '📱 Open Tablet QR (Bluetooth Tethering / WiFi)'}
                </button>
              </div>
            </div>
          ) : mode === 'tablet' ? (
            <div className="p-4 space-y-4">
              {/* Live Connection Status */}
              <div
                className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                  tabletPresence.mobileCount > 0
                    ? 'bg-emerald-50 border-emerald-200'
                    : tabletConnectionState === 'connected'
                    ? 'bg-blue-50 border-blue-200'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {tabletConnectionState === 'connected' ? (
                    <Wifi
                      className={`w-5 h-5 shrink-0 ${
                        tabletPresence.mobileCount > 0 ? 'text-emerald-600' : 'text-blue-600'
                      }`}
                    />
                  ) : (
                    <WifiOff className="w-5 h-5 text-amber-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-black text-stone-900">
                      {tabletPresence.mobileCount > 0
                        ? isBn
                          ? `🟢 ${tabletPresence.mobileCount}টি মোবাইল সংযুক্ত আছে!`
                          : `🟢 ${tabletPresence.mobileCount} Mobile Connected!`
                        : tabletConnectionState === 'connected'
                        ? isBn
                          ? '📡 সার্ভারের সাথে যুক্ত — মোবাইলের অপেক্ষায়...'
                          : '📡 Ready — Waiting for Mobile to join...'
                        : isBn
                        ? 'সার্ভারের সাথে সংযোগ হচ্ছে...'
                        : 'Connecting to live relay...'}
                    </div>
                    <div className="text-[11px] text-stone-600">
                      {isBn
                        ? 'এই উইন্ডো বন্ধ করলেও ব্যাকগ্রাউন্ডে রিসিভিং চালু থাকবে।'
                        : 'Receiving stays active in the background while billing.'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleTabletReceiver(!isTabletReceiverActive)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer shrink-0 transition-all ${
                    isTabletReceiverActive
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {isTabletReceiverActive ? (isBn ? 'চালু ON' : 'ON') : isBn ? 'বন্ধ OFF' : 'OFF'}
                </button>
              </div>

              {/* QR Code + 6-digit Pairing Code */}
              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="bg-white p-2.5 rounded-2xl border border-stone-200 shadow-xs shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Pairing QR"
                      className="w-36 h-36 sm:w-40 sm:h-40 object-contain"
                    />
                  ) : (
                    <div className="w-36 h-36 flex items-center justify-center text-stone-400">
                      <QrCode className="w-12 h-12" />
                    </div>
                  )}
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2.5 w-full">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      {isBn ? '৬-ডিজিট পেয়ারিং কোড' : '6-DIGIT PAIRING CODE'}
                    </div>
                    <div className="flex items-center justify-center sm:justify-start gap-2 mt-1">
                      <span className="text-2xl sm:text-3xl font-mono font-black tracking-[0.18em] text-stone-900 bg-white px-3 py-1 rounded-xl border border-stone-200">
                        {tabletRoomCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="p-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 cursor-pointer"
                        title={isBn ? 'কোড কপি করুন' : 'Copy Code'}
                      >
                        {copiedCode ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onRegenerateRoomCode}
                        className="p-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 cursor-pointer"
                        title={isBn ? 'নতুন কোড তৈরি করুন' : 'New Code'}
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-stone-600 leading-relaxed">
                    {isBn
                      ? '১) মোবাইলের ক্যামেরা বা Google Lens দিয়ে QR কোডটি স্ক্যান করুন — সরাসরি মোবাইল স্ক্যানার খুলে যাবে।\n২) অথবা মোবাইলে অ্যাপটি খুলে "মোবাইল (স্ক্যানার)" ট্যাবে গিয়ে এই কোডটি লিখুন।'
                      : '1) Scan this QR with your phone camera to open Scanner directly.\n2) Or open this app on your phone, tap "Mobile (Scanner)" and enter this code.'}
                  </p>

                  <div className="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedLink
                          ? isBn
                            ? 'লিংক কপি হয়েছে!'
                            : 'Link Copied!'
                          : isBn
                          ? 'মোবাইল লিংক কপি'
                          : 'Copy Mobile Link'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleShareNative}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'শেয়ার / WhatsApp' : 'Share Link'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Behavior Preference: Auto increment qty on duplicate scan */}
              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-stone-50 border border-stone-200 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-stone-900">
                    {isBn
                      ? 'একই প্রোডাক্ট আবার স্ক্যান হলে Qty +1 অটো বাড়বে'
                      : 'Auto-increment Qty (+1) on repeat mobile scan'}
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {isBn
                      ? 'বন্ধ থাকলে ডুপ্লিকেট পণ্যে কনফার্মেশন পপআপ দেখাবে'
                      : 'When off, Tablet asks before adding duplicate items'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoIncrementDuplicate}
                  onChange={(e) => onToggleAutoIncrementDuplicate(e.target.checked)}
                  className="w-5 h-5 accent-emerald-600 cursor-pointer shrink-0"
                />
              </label>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <span>{isBn ? 'ঠিক আছে, টেবলেটে বিল শুরু করুন' : 'Done, Start Billing on Tablet'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* MOBILE SCANNER MODE */
            <div className="bg-stone-950 text-white flex flex-col">
              {!connectedMobileRoom || connectedMobileRoom.length < 4 ? (
                <form onSubmit={handleConnectMobileCode} className="p-5 space-y-4">
                  <div className="text-center space-y-1">
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center mx-auto mb-2">
                      <Camera className="w-6 h-6 text-blue-400" />
                    </div>
                    <h4 className="text-base font-black">
                      {isBn ? 'টেবলেটের কোড দিন' : 'Enter Tablet Pairing Code'}
                    </h4>
                    <p className="text-xs text-stone-400">
                      {isBn
                        ? 'টেবলেটের স্ক্রিনে দেখানো ৬-ডিজিট কোডটি নিচে লিখুন'
                        : 'Type the 6-digit code shown on your Tablet screen'}
                    </p>
                  </div>

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobileCodeInput}
                    onChange={(e) => setMobileCodeInput(normalizeScannerRoomCode(e.target.value))}
                    placeholder="e.g. 482910"
                    className="w-full text-center text-2xl font-mono font-black tracking-[0.25em] py-3 px-4 rounded-2xl bg-stone-900 border border-stone-700 text-white focus:outline-none focus:border-blue-500"
                    autoFocus
                  />

                  <button
                    type="submit"
                    disabled={mobileCodeInput.length < 4}
                    className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-black text-sm cursor-pointer transition-all"
                  >
                    {isBn ? 'টেবলেটের সাথে কানেক্ট করুন' : 'Connect & Open Camera'}
                  </button>
                </form>
              ) : (
                <>
                  {/* Connected Room Status & Camera Controls */}
                  <div className="px-3.5 py-2.5 bg-stone-900 border-b border-stone-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          mobilePresence.tabletCount > 0
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : mobileConnState === 'connected' || mobileConnState === 'connecting'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            mobilePresence.tabletCount > 0
                              ? 'bg-emerald-400 animate-pulse'
                              : mobileConnState === 'connected' || mobileConnState === 'connecting'
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-rose-400'
                          }`}
                        />
                        <span>
                          {mobilePresence.tabletCount > 0
                            ? isBn
                              ? `টেবলেট কানেক্টেড (#${connectedMobileRoom})`
                              : `Tablet Ready (#${connectedMobileRoom})`
                            : mobileConnState === 'connecting'
                            ? isBn
                              ? `কোড #${connectedMobileRoom} • সংযোগ হচ্ছে...`
                              : `Room #${connectedMobileRoom} • Connecting...`
                            : isBn
                            ? `কোড #${connectedMobileRoom} • টেবলেটের অপেক্ষায়`
                            : `Room #${connectedMobileRoom} • Waiting for Tablet`}
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={() => setConnectedMobileRoom('')}
                        className="text-[11px] text-stone-400 hover:text-white underline cursor-pointer"
                      >
                        {isBn ? 'কোড বদলান' : 'Change'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSoundEnabled((s) => !s)}
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          soundEnabled
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-stone-800 border-stone-700 text-stone-400'
                        }`}
                        title={isBn ? 'বিপ সাউন্ড' : 'Beep Sound'}
                      >
                        {soundEnabled ? (
                          <Volume2 className="w-4 h-4" />
                        ) : (
                          <VolumeX className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleTorch}
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          torchOn
                            ? 'bg-amber-500 text-stone-950 border-amber-400'
                            : 'bg-stone-800 border-stone-700 text-stone-300'
                        }`}
                        title={isBn ? 'ফ্ল্যাশলাইট' : 'Flashlight'}
                      >
                        <Zap className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSetZoom(zoomLevel === 1 ? 1.5 : zoomLevel === 1.5 ? 2 : 1)}
                        className="px-2 py-1 rounded-lg bg-stone-800 border border-stone-700 text-stone-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Zoom"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>{zoomLevel}x</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                        }
                        className="p-1.5 rounded-lg bg-stone-800 border border-stone-700 text-stone-200 cursor-pointer"
                        title={isBn ? 'ক্যামেরা ঘোরান' : 'Flip Camera'}
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Camera Viewfinder */}
                  <div className="relative bg-black min-h-[250px] sm:min-h-[280px] flex items-center justify-center overflow-hidden">
                    <div id={scannerRegionId} className="w-full h-full" />

                    {isCameraStarting && (
                      <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2 text-stone-200">
                        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                        <span className="text-xs font-bold">
                          {isBn ? 'ক্যামেরা চালু হচ্ছে...' : 'Starting Camera...'}
                        </span>
                      </div>
                    )}

                    {viewfinderBanner && !isCameraStarting && !cameraError && (
                      <div
                        className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-lg border backdrop-blur-xs whitespace-nowrap max-w-[90%] truncate animate-in fade-in duration-150 ${
                          viewfinderBanner.tone === 'ok'
                            ? 'bg-emerald-600/90 border-emerald-400 text-white'
                            : viewfinderBanner.tone === 'warn'
                            ? 'bg-amber-500/95 border-amber-300 text-stone-950'
                            : 'bg-blue-600/90 border-blue-400 text-white'
                        }`}
                      >
                        {viewfinderBanner.text}
                      </div>
                    )}

                    {cameraError && (
                      <div className="absolute inset-0 bg-stone-950/95 p-5 flex flex-col items-center justify-center text-center gap-2">
                        <AlertTriangle className="w-8 h-8 text-amber-400" />
                        <p className="text-xs text-stone-200 font-semibold">{cameraError}</p>
                        <button
                          type="button"
                          onClick={() => startMobileCamera(facingMode)}
                          className="mt-1 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                        >
                          {isBn ? 'আবার চেষ্টা করুন' : 'Retry Camera'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Manual Barcode Input Fallback */}
                  <form
                    onSubmit={handleSendManualBarcode}
                    className="p-2.5 bg-stone-900 border-t border-b border-stone-800 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={manualBarcodeInput}
                      onChange={(e) => setManualBarcodeInput(e.target.value)}
                      placeholder={
                        isBn
                          ? 'বারকোড / SKU লিখে পাঠান...'
                          : 'Type barcode / SKU manually...'
                      }
                      className="flex-1 bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder:text-stone-500 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={!manualBarcodeInput.trim()}
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isBn ? 'পাঠান' : 'Send'}</span>
                    </button>
                  </form>

                  {/* Live Scan ACK Feed */}
                  <div className="p-3 bg-stone-950 max-h-44 overflow-y-auto space-y-1.5">
                    {scanLogs.length === 0 ? (
                      <div className="text-center py-3 text-xs text-stone-500">
                        {isBn
                          ? 'প্রোডাক্টের বারকোড ক্যামেরার সামনে ধরুন — সাথে সাথে টেবলেটের বিলে চলে যাবে।'
                          : 'Point camera at any product barcode — it instantly adds to Tablet bill.'}
                      </div>
                    ) : (
                      scanLogs.map((log) => (
                        <div
                          key={log.scanId}
                          className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                            log.status === 'added' || log.status === 'incremented'
                              ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-100'
                              : log.status === 'needs_price' || log.status === 'duplicate_confirm'
                              ? 'bg-amber-950/60 border-amber-700/50 text-amber-100'
                              : 'bg-stone-900 border-stone-800 text-stone-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {log.status === 'sending' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
                            ) : log.status === 'added' || log.status === 'incremented' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <div className="min-w-0 truncate">
                              <span className="font-bold">
                                {log.itemName || log.barcode}
                              </span>
                              {log.status === 'needs_price' && (
                                <span className="ml-1.5 text-[10px] text-amber-300">
                                  ({isBn ? 'টেবলেটে দর বসান' : 'Set rate on Tablet'})
                                </span>
                              )}
                              {log.status === 'duplicate_confirm' && (
                                <span className="ml-1.5 text-[10px] text-amber-300">
                                  ({isBn ? 'টেবলেটে কনফার্ম করুন' : 'Confirm on Tablet'})
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                            {typeof log.qtyInBill === 'number' && (
                              <span className="px-1.5 py-0.5 rounded bg-white/10 font-bold">
                                x{log.qtyInBill}
                              </span>
                            )}
                            {typeof log.price === 'number' && log.price > 0 && (
                              <span className="font-bold text-emerald-300">
                                {currencySymbol}
                                {log.price}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => sendScannedBarcodeToTablet(log.barcode, true)}
                              className="px-1.5 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] cursor-pointer"
                              title={isBn ? 'আরেকটি (+1) পাঠান' : 'Send +1 again'}
                            >
                              +1
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
