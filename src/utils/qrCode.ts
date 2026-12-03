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

/**
 * Builds an HTTPS clickable Payment Page URL (/pay?...) hosted by this server
 * so WhatsApp makes the link clickable and renders both a 1-tap UPI Pay button and QR Code.
 */
export function buildDuePaymentPageUrl(params: {
  vpa: string;
  payeeName: string;
  amount: number;
  invoiceNo?: string | number;
  customerName?: string;
  note?: string;
  currencySymbol?: string;
  baseUrl?: string;
}): string {
  const origin =
    params.baseUrl ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  const cleanVpa = params.vpa.trim();
  if (!origin || !cleanVpa) return '';

  const qs = new URLSearchParams();
  qs.set('pa', cleanVpa);
  qs.set('pn', (params.payeeName || 'Store').trim().slice(0, 60));
  if (params.amount > 0) {
    qs.set('am', params.amount.toFixed(2));
  }
  if (params.invoiceNo !== undefined && String(params.invoiceNo).trim()) {
    qs.set('inv', String(params.invoiceNo).trim().slice(0, 32));
  }
  if (params.customerName && params.customerName.trim()) {
    qs.set('cn', params.customerName.replace(/\*/g, '').trim().slice(0, 50));
  }
  if (params.currencySymbol && params.currencySymbol.trim()) {
    qs.set('cur', params.currencySymbol.trim().slice(0, 8));
  }
  if (params.note && params.note.trim()) {
    qs.set('tn', params.note.trim().slice(0, 60));
  }
  return `${origin}/pay?${qs.toString()}`;
}

export interface GeneratedQrCardResult {
  file: File;
  dataUrl: string;
  filename: string;
}

/**
 * Generates a high-resolution, print-clean PNG Payment Card (Shop Name + Due Amount + Scannable UPI QR + UPI ID)
 * suitable for sharing directly on WhatsApp or downloading.
 */
export async function generateDueQrCardPng(params: {
  storeName: string;
  customerName?: string;
  invoiceNo?: string | number;
  amount: number;
  vpa: string;
  currencySymbol?: string;
}): Promise<GeneratedQrCardResult | null> {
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

    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      width: 360,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    });

    const qrImage = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = qrDataUrl;
    });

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
    ctx.fillText('UPI DUE PAYMENT QR', canvas.width / 2, 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(cleanStore.slice(0, 28), canvas.width / 2, 104);

    // Customer & Invoice meta pill line
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 22px sans-serif';
    const metaText = [cleanCustomer, invLabel].filter(Boolean).join('  •  ');
    ctx.fillText(metaText.slice(0, 42), canvas.width / 2, 182);

    // Due Amount box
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

    // QR frame
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(130, 324, 380, 380);
    ctx.drawImage(qrImage, 140, 334, 360, 360);

    // UPI ID footer
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`UPI: ${cleanVpa}`, canvas.width / 2, 744);

    ctx.fillStyle = '#64748b';
    ctx.font = '18px sans-serif';
    ctx.fillText('Scan with GPay, PhonePe, Paytm or any UPI App', canvas.width / 2, 784);

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return null;

    const safeTag = (params.invoiceNo || cleanCustomer || 'Due')
      .toString()
      .replace(/[^A-Za-z0-9_-]/g, '_');
    const filename = `Payment_QR_${safeTag}.png`;
    const file = new File([blob], filename, { type: 'image/png' });

    return { file, dataUrl, filename };
  } catch (err) {
    console.error('Error generating QR payment card:', err);
    return null;
  }
}

/**
 * Shares the generated QR Payment Card PNG along with bill/due message via Web Share API
 * (allowing WhatsApp to receive both the QR image and text + clickable pay link together),
 * or falls back cleanly to downloading the QR PNG + opening the WhatsApp link.
 */
export async function shareQrCardWithWhatsAppFallback(params: {
  card: GeneratedQrCardResult;
  title: string;
  text: string;
  whatsappUrl: string;
}): Promise<'shared' | 'downloaded_and_opened'> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.canShare === 'function' && nav.canShare({ files: [params.card.file] })) {
    try {
      await nav.share({
        files: [params.card.file],
        title: params.title,
        text: params.text,
      });
      return 'shared';
    } catch (err: any) {
      // If user explicitly dismissed native share sheet, don't force-open popup
      if (err?.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // Fallback: Download crisp QR PNG + open WhatsApp URL cleanly
  try {
    const dlLink = document.createElement('a');
    dlLink.href = params.card.dataUrl;
    dlLink.download = params.card.filename;
    document.body.appendChild(dlLink);
    dlLink.click();
    document.body.removeChild(dlLink);
  } catch {}

  try {
    const waLink = document.createElement('a');
    waLink.href = params.whatsappUrl;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';
    document.body.appendChild(waLink);
    waLink.click();
    document.body.removeChild(waLink);
  } catch {}

  return 'downloaded_and_opened';
}
