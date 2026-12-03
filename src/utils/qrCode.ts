import QRCode from 'qrcode';

/**
 * Generates a QR Code as a Data URL
 * @param text The text or UPI URI to encode
 * @param width Dimension in pixels
 */
export async function generateQrDataUrl(text: string, width = 140): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    });
  } catch (err) {
    console.error('Error generating QR code:', err);
    return '';
  }
}

/**
 * Builds a standard UPI payment URI
 */
export function buildUpiUri(params: {
  vpa: string;
  payeeName: string;
  amount: number;
  invoiceNo?: string;
  note?: string;
}): string {
  const cleanVpa = params.vpa.trim();
  const cleanName = encodeURIComponent((params.payeeName || 'Store').trim());
  const cleanAmount = params.amount > 0 ? params.amount.toFixed(2) : '';
  const note = encodeURIComponent(params.note || `Bill #${params.invoiceNo || ''}`);

  let uri = `upi://pay?pa=${encodeURIComponent(cleanVpa)}&pn=${cleanName}&cu=INR`;
  if (cleanAmount) {
    uri += `&am=${cleanAmount}`;
  }
  if (note) {
    uri += `&tn=${note}`;
  }
  return uri;
}

export interface GeneratedQrCardResult {
  file: File;
  blob: Blob;
  dataUrl: string;
  filename: string;
}

/**
 * Renders a crisp, high-contrast scannable UPI QR Payment Card onto canvas synchronously
 * using QRCode.create() so mobile Web Share API keeps its direct user-tap activation.
 */
function dataUrlToPngBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binStr = atob(base64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

/**
 * Synchronously renders a crisp, high-contrast scannable UPI QR Payment Card PNG
 * so navigator.share({ files }) executes inside the exact user tap stack without async gesture loss.
 */
export function generateDueQrCardPngSync(params: {
  storeName: string;
  customerName?: string;
  invoiceNo?: string | number;
  amount: number;
  vpa: string;
  currencySymbol?: string;
}): GeneratedQrCardResult | null {
  try {
    const cleanVpa = params.vpa.trim();
    if (!cleanVpa || params.amount <= 0) return null;

    const cleanStore = (params.storeName || 'Our Store').trim();
    const cleanCustomer = (params.customerName || '').replace(/\*/g, '').trim();
    const sym = params.currencySymbol || 'Rs.';
    const invLabel = params.invoiceNo ? `Invoice #${params.invoiceNo}` : 'Due Settlement';

    const upiUri = buildUpiUri({
      vpa: cleanVpa,
      payeeName: cleanStore.replace(/[^A-Za-z0-9 ]/g, '').trim() || 'Store',
      amount: params.amount,
      invoiceNo: params.invoiceNo ? String(params.invoiceNo) : undefined,
      note: params.invoiceNo ? `Due Bill #${params.invoiceNo}` : `Due Payment`,
    });

    const qrMatrix = QRCode.create(upiUri, { errorCorrectionLevel: 'M' });
    const moduleCount = qrMatrix.modules.size;

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 840;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White card background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle outer border
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    // Top dark emerald header band
    ctx.fillStyle = '#065f46';
    ctx.fillRect(12, 12, canvas.width - 24, 126);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCAN & PAY REMAINING DUE', canvas.width / 2, 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(cleanStore.slice(0, 28), canvas.width / 2, 104);

    // Customer & Invoice line
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 22px sans-serif';
    const metaText = [cleanCustomer, invLabel].filter(Boolean).join('  •  ');
    ctx.fillText(metaText.slice(0, 42), canvas.width / 2, 182);

    // Remaining Due box
    ctx.fillStyle = '#fff1f2';
    ctx.fillRect(60, 206, canvas.width - 120, 96);
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 2;
    ctx.strokeRect(60, 206, canvas.width - 120, 96);

    ctx.fillStyle = '#be123c';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('REMAINING DUE AMOUNT', canvas.width / 2, 238);

    ctx.fillStyle = '#881337';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(`${sym}${params.amount.toFixed(2)}`, canvas.width / 2, 286);

    // QR Code outer frame
    const frameX = 130;
    const frameY = 324;
    const frameSize = 380;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(frameX, frameY, frameSize, frameSize);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(frameX, frameY, frameSize, frameSize);

    // Draw QR modules crisp with quiet zone
    const qrDrawArea = 340;
    const qrStartX = frameX + (frameSize - qrDrawArea) / 2;
    const qrStartY = frameY + (frameSize - qrDrawArea) / 2;
    const cellSize = qrDrawArea / moduleCount;

    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < moduleCount; r++) {
      for (let c = 0; c < moduleCount; c++) {
        if (qrMatrix.modules.get(r, c)) {
          ctx.fillRect(
            Math.floor(qrStartX + c * cellSize),
            Math.floor(qrStartY + r * cellSize),
            Math.ceil(cellSize),
            Math.ceil(cellSize)
          );
        }
      }
    }

    // UPI ID footer
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`UPI: ${cleanVpa}`, canvas.width / 2, 744);

    ctx.fillStyle = '#64748b';
    ctx.font = '18px sans-serif';
    ctx.fillText('Scan with GPay, PhonePe, Paytm or any UPI App', canvas.width / 2, 784);

    const dataUrl = canvas.toDataURL('image/png');
    const blob = dataUrlToPngBlob(dataUrl);

    const safeTag = (params.invoiceNo || cleanCustomer || 'Due')
      .toString()
      .replace(/[^A-Za-z0-9_-]/g, '_');
    const filename = `Payment_QR_${safeTag}.png`;
    const file = new File([blob], filename, { type: 'image/png' });

    return { file, blob, dataUrl, filename };
  } catch (err) {
    console.error('Error generating QR payment card:', err);
    return null;
  }
}

export async function generateDueQrCardPng(params: {
  storeName: string;
  customerName?: string;
  invoiceNo?: string | number;
  amount: number;
  vpa: string;
  currencySymbol?: string;
}): Promise<GeneratedQrCardResult | null> {
  return generateDueQrCardPngSync(params);
}

export interface QrShareFallbackEventDetail {
  card: GeneratedQrCardResult;
  title: string;
  text: string;
  whatsappUrl: string;
  amount: number;
  currencySymbol: string;
  customerName?: string;
  upiId: string;
}

export const QR_SHARE_MODAL_EVENT = 'pos:open-qr-share-modal';

/**
 * Shares the generated QR Payment Card PNG together with the bill/due message via native Web Share API
 * (directly attaching the QR Code image + caption inside WhatsApp on Android/iOS).
 * If native file sharing is unavailable (e.g. Desktop browser or iframe), opens the in-app QR Image Share Modal
 * instead of silently dropping the QR code or sending a URL link.
 */
export async function shareQrCardWithWhatsAppFallback(params: {
  card: GeneratedQrCardResult;
  title: string;
  text: string;
  whatsappUrl: string;
  amount: number;
  currencySymbol?: string;
  customerName?: string;
  upiId: string;
}): Promise<'shared' | 'modal_opened'> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.share === 'function' && typeof nav.canShare === 'function') {
    try {
      if (nav.canShare({ files: [params.card.file] })) {
        await nav.share({
          files: [params.card.file],
          title: params.title,
          text: params.text,
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // Fallback when file sharing isn't supported directly (e.g., Desktop WhatsApp Web / preview iframe):
  // Show the crisp QR Code Image Modal with 1-tap Copy Image, Download QR PNG, Share, and Send WhatsApp Text.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<QrShareFallbackEventDetail>(QR_SHARE_MODAL_EVENT, {
        detail: {
          card: params.card,
          title: params.title,
          text: params.text,
          whatsappUrl: params.whatsappUrl,
          amount: params.amount,
          currencySymbol: params.currencySymbol || 'Rs.',
          customerName: params.customerName,
          upiId: params.upiId,
        },
      })
    );
  }

  return 'modal_opened';
}
