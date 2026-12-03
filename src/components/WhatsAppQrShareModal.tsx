import React, { useEffect, useState } from 'react';
import { X, Download, Copy, Check, Share2, MessageCircle, QrCode } from 'lucide-react';
import { Language } from '../types';
import { QR_SHARE_MODAL_EVENT, QrShareFallbackEventDetail } from '../utils/qrCode';
import { openExternalUrlSafe } from '../utils/whatsappHelper';
import { useBackHandler } from '../utils/useBackHandler';

interface WhatsAppQrShareModalProps {
  language?: Language;
}

export const WhatsAppQrShareModal: React.FC<WhatsAppQrShareModalProps> = ({
  language = 'bn',
}) => {
  const isBn = language === 'bn';
  const [detail, setDetail] = useState<QrShareFallbackEventDetail | null>(null);
  const [copiedImg, setCopiedImg] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [canNativeFileShare, setCanNativeFileShare] = useState(false);

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<QrShareFallbackEventDetail>;
      if (!custom.detail) return;
      setDetail(custom.detail);
      setCopiedImg(false);
      setCopiedText(false);
      try {
        const nav = navigator as any;
        setCanNativeFileShare(
          Boolean(nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [custom.detail.card.file] }))
        );
      } catch {
        setCanNativeFileShare(false);
      }
    };
    window.addEventListener(QR_SHARE_MODAL_EVENT, handler);
    return () => window.removeEventListener(QR_SHARE_MODAL_EVENT, handler);
  }, []);

  useBackHandler('whatsAppQrShareModal', Boolean(detail), () => {
    setDetail(null);
    return true;
  }, 60);

  if (!detail) return null;

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        files: [detail.card.file],
        title: detail.title,
        text: detail.text,
      });
      setDetail(null);
    } catch {}
  };

  const handleCopyQrImage = async () => {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': detail.card.blob }),
        ]);
        setCopiedImg(true);
        setTimeout(() => setCopiedImg(false), 2500);
        return;
      }
    } catch {}
    // Fallback download if browser blocks clipboard image write
    handleDownloadQr();
  };

  const handleCopyBillText = async () => {
    try {
      await navigator.clipboard.writeText(detail.text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    } catch {}
  };

  const handleDownloadQr = () => {
    const a = document.createElement('a');
    a.href = detail.card.dataUrl;
    a.download = detail.card.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl border border-stone-200 shadow-2xl w-full max-w-md overflow-hidden my-auto flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-emerald-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-5 h-5 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">
                {isBn ? 'বাকি টাকার পেমেন্ট QR কোড' : 'Due Payment QR Code'}
              </h3>
              <p className="text-[11px] text-emerald-200 truncate">
                {detail.customerName ? `${detail.customerName} • ` : ''}
                {detail.currencySymbol}
                {detail.amount.toFixed(0)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDetail(null)}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crisp QR Payment Card Preview */}
        <div className="p-4 bg-stone-100 flex flex-col items-center gap-3">
          <img
            src={detail.card.dataUrl}
            alt="UPI Payment QR Card"
            className="w-60 sm:w-64 rounded-2xl border border-stone-300 shadow-sm bg-white"
          />

          <p className="text-[11px] text-stone-600 text-center font-medium leading-snug px-2">
            {isBn
              ? 'সরাসরি QR ছবি ও বিল WhatsApp-এ পাঠাতে কপি/ডাউনলোড করে WhatsApp চ্যাটে পেস্ট বা অ্যাটাচ করুন।'
              : 'Copy or download the QR image to attach directly inside WhatsApp chat alongside the bill text.'}
          </p>
        </div>

        {/* Action Grid */}
        <div className="p-3.5 bg-white border-t border-stone-200 space-y-2">
          {canNativeFileShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'QR ছবি + বিল সরাসরি শেয়ার করুন' : 'Share QR Image + Bill'}</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyQrImage}
              className={`min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                copiedImg
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                  : 'bg-stone-100 hover:bg-stone-200 border-stone-300 text-stone-800'
              }`}
            >
              {copiedImg ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              <span className="whitespace-nowrap">
                {copiedImg
                  ? (isBn ? '✓ QR কপি হয়েছে!' : '✓ Copied!')
                  : (isBn ? 'QR ছবি কপি' : 'Copy QR Image')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadQr}
              className="min-h-[44px] py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'QR ডাউনলোড' : 'Download QR'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => openExternalUrlSafe(detail.whatsappUrl)}
              className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'WhatsApp চ্যাট' : 'Open WhatsApp'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyBillText}
              className={`min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border whitespace-nowrap ${
                copiedText
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                  : 'bg-white hover:bg-stone-50 border-stone-300 text-stone-700'
              }`}
            >
              {copiedText ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedText ? (isBn ? '✓ কপি হয়েছে' : '✓ Text Copied') : (isBn ? 'বিল টেক্সট কপি' : 'Copy Bill Text')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
