import { BillInvoice, ThermalPrinterSettings, BluetoothDeviceInfo, SavedPrinterInfo } from '../types';
import { storageService } from './storageService';

// Comprehensive list of standard Bluetooth Thermal Printer Service UUIDs
export const POS_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard POS Print Service
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Common HM-10 / CC2540 / POS-58 / JP-QR73 / MPT-II / Netum
  '0000ff00-0000-1000-8000-00805f9b34fb', // POS-58 / Zjiang / POS-5802 / Xprinter
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent UART
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Rongta / Xprinter / Goojprt
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (NUS)
  '0000fee7-0000-1000-8000-00805f9b34fb', // Tencent / BLE Serial
  '0000fee0-0000-1000-8000-00805f9b34fb',
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb', // Milestone / Zebra BLE
  '0000af30-0000-1000-8000-00805f9b34fb',
  '0000abf0-0000-1000-8000-00805f9b34fb',
  '0000e0ff-0000-1000-8000-00805f9b34fb',
  '0000ffe5-0000-1000-8000-00805f9b34fb',
  '0000ff12-0000-1000-8000-00805f9b34fb',
  '000018f1-0000-1000-8000-00805f9b34fb',
  '0000fef5-0000-1000-8000-00805f9b34fb',
  'd8c30001-9f93-4a6a-a238-d65e23631988',
];

// Targeted thermal printer filters for instant, clutter-free discovery in browser dialog
export const POS_PRINTER_FILTERS = [
  // 1. TOP PRIORITY: Exact user thermal printer model and series (4B-2034PA-1B0D)
  { name: '4B-2034PA-1B0D' },
  { namePrefix: '4B-2034PA-1B0D' },
  { namePrefix: '4B-2034PA' },
  { namePrefix: '4B-2034' },
  { namePrefix: '4B-20' },
  { namePrefix: '4B-' },
  { namePrefix: '4B' },
  { name: '4b-2034pa-1b0d' },
  { namePrefix: '4b-2034pa' },
  { namePrefix: '4b-' },
  { namePrefix: '4b' },
  { namePrefix: '4Barcode' },
  { namePrefix: '4barcode' },
  { namePrefix: '4BARCODE' },
  { namePrefix: 'Printer' },
  { namePrefix: 'printer' },
  { namePrefix: 'PRINTER' },
  { namePrefix: 'POS' },
  { namePrefix: 'pos' },
  { namePrefix: 'GP' },
  { namePrefix: 'gp' },
  { namePrefix: 'Gprinter' },
  { namePrefix: 'gprinter' },
  { namePrefix: 'Barcode' },
  { namePrefix: 'barcode' },
  { namePrefix: 'EZD' },
  { namePrefix: 'ezd' },
  { namePrefix: 'ESC' },
  { namePrefix: 'esc' },
  { namePrefix: 'MPT' },
  { namePrefix: 'mpt' },
  { namePrefix: 'MTP' },
  { namePrefix: 'XP' },
  { namePrefix: 'xp' },
  { namePrefix: 'RP' },
  { namePrefix: 'rp' },
  { namePrefix: '58' },
  { namePrefix: '80' },
  { namePrefix: 'BT' },
  { namePrefix: 'bt' },
  { namePrefix: 'Thermal' },
  { namePrefix: 'thermal' },
  { namePrefix: 'Receipt' },
  { namePrefix: 'Inner' },
  { namePrefix: 'Blue' },
  { namePrefix: 'HM' },
  { namePrefix: 'Netum' },
  { namePrefix: 'ZJ' },
  { namePrefix: 'PT' },
  { namePrefix: 'RPP' },
  { namePrefix: 'Mobi' },
  { namePrefix: 'Goojprt' },
  { namePrefix: 'Milestone' },
  { namePrefix: 'Zebra' },
  { namePrefix: 'Epson' },
  { namePrefix: 'Star' },
  { namePrefix: 'Bixolon' },
  { namePrefix: 'QR' },
  { namePrefix: 'DL' },
  // 2. Primary BLE POS Print Services (including 4Barcode / Tencent & HM-10)
  { services: ['0000fee7-0000-1000-8000-00805f9b34fb'] }, // 4Barcode / Tencent BLE
  { services: ['0000ffe0-0000-1000-8000-00805f9b34fb'] }, // HM-10 / 4Barcode / POS-58
  { services: ['000018f0-0000-1000-8000-00805f9b34fb'] }, // Standard POS Print Service
  { services: ['0000ff00-0000-1000-8000-00805f9b34fb'] }, // POS-58 / Zjiang / GP
  { services: ['49535343-fe7d-4ae5-8fa9-9fafd205e455'] }, // ISSC Transparent UART
  { services: ['e7810a71-73ae-499d-8c15-faa9aef0c3f2'] }, // Rongta / Goojprt / 4Barcode
  { services: ['6e400001-b5a3-f393-e0a9-e50e24dcca9e'] }, // Nordic UART Service (NUS)
  { services: ['0000fff0-0000-1000-8000-00805f9b34fb'] }, // Generic POS
];

export class ThermalPrinterService {
  private bluetoothDevice: any = null;
  private characteristic: any = null;
  private isConnected = false;
  private isConnecting = false;
  private reconnectTimer: any = null;
  private manualDisconnect = false;
  private onStatusChangeCallback: ((status: BluetoothDeviceInfo) => void) | null = null;

  constructor() {
    // Listen for tab focus/visibility to maintain connection
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && !this.isConnected && !this.manualDisconnect) {
          const saved = storageService.getSavedPrinter();
          if (saved) {
            this.autoReconnect().catch(() => {});
          }
        }
      });
    }
  }

  private statusListeners: Array<(status: BluetoothDeviceInfo) => void> = [];

  setStatusListener(callback: (status: BluetoothDeviceInfo) => void) {
    this.onStatusChangeCallback = callback;
    this.notifyStatus();
  }

  addStatusListener(callback: (status: BluetoothDeviceInfo) => void): () => void {
    this.statusListeners.push(callback);
    this.notifyStatus();
    return () => {
      this.statusListeners = this.statusListeners.filter((cb) => cb !== callback);
    };
  }

  private notifyStatus() {
    const saved = storageService.getSavedPrinter();
    const info: BluetoothDeviceInfo = {
      connected: this.isConnected,
      isConnecting: this.isConnecting,
      deviceName:
        this.bluetoothDevice?.name ||
        (this.isConnected ? (saved?.name || 'Thermal POS Printer') : undefined),
      deviceId: this.bluetoothDevice?.id || saved?.id,
      savedPrinter: saved,
    };

    if (this.onStatusChangeCallback) {
      this.onStatusChangeCallback(info);
    }
    this.statusListeners.forEach((cb) => {
      try {
        cb(info);
      } catch (err) {
        console.error('Error in statusListener:', err);
      }
    });
  }

  isBluetoothSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      'bluetooth' in navigator &&
      typeof (navigator as any).bluetooth?.requestDevice === 'function'
    );
  }

  getIsConnected(): boolean {
    return this.isConnected && !!this.characteristic;
  }

  getIsConnecting(): boolean {
    return this.isConnecting;
  }

  hasWritableCharacteristic(): boolean {
    return !!this.characteristic;
  }

  getDeviceName(): string | undefined {
    return this.bluetoothDevice?.name || storageService.getSavedPrinter()?.name;
  }

  private attachDeviceListeners(device: any) {
    if (!device) return;
    device.removeEventListener?.('gattserverdisconnected', this.handleGattDisconnected);
    device.addEventListener('gattserverdisconnected', this.handleGattDisconnected);
  }

  private handleGattDisconnected = () => {
    console.log('Bluetooth GATT disconnected');
    this.isConnected = false;
    this.characteristic = null;
    this.notifyStatus();

    // If not manually disconnected, attempt silent background reconnect after 2 seconds
    if (!this.manualDisconnect) {
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => {
        this.autoReconnect().catch(() => {});
      }, 2000);
    }
  };

  private async setupCharacteristics(server: any): Promise<boolean> {
    try {
      this.characteristic = null;

      // 1. Instant 1-Shot Reconnect: Check remembered service UUID from previous successful print
      const savedPrinter = storageService.getSavedPrinter();
      if (savedPrinter?.serviceUuid) {
        try {
          const directPromise = server.getPrimaryService(savedPrinter.serviceUuid);
          const timeoutPromise = new Promise<null>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 400)
          );
          const directService: any = await Promise.race([directPromise, timeoutPromise]);
          if (directService) {
            const characteristics = await directService.getCharacteristics();
            for (const char of characteristics) {
              const props = char.properties;
              if (props?.writeWithoutResponse || props?.write) {
                this.characteristic = char;
                console.log('Instant connect via remembered service UUID:', savedPrinter.serviceUuid);
                return true;
              }
            }
          }
        } catch {
          // Direct probe failed, proceed with auto-discovery
        }
      }

      let services: any[] = [];

      // 2. Try listing all primary services advertised by GATT server
      try {
        services = await server.getPrimaryServices();
      } catch (e) {
        console.warn('Could not list all services at once, will query known POS services:', e);
      }

      // Inspect already discovered services
      if (services && services.length > 0) {
        for (const service of services) {
          try {
            const characteristics = await service.getCharacteristics();
            for (const char of characteristics) {
              const props = char.properties;
              if (props?.writeWithoutResponse || props?.write) {
                this.characteristic = char;
                console.log(
                  'Found writable BLE characteristic in discovered service:',
                  service.uuid,
                  char.uuid,
                  'writeWithoutResponse:',
                  !!props?.writeWithoutResponse,
                  'write:',
                  !!props?.write
                );
                // Remember successful service UUID for next instant connection
                if (savedPrinter) {
                  storageService.saveSavedPrinter({
                    ...savedPrinter,
                    serviceUuid: service.uuid,
                    charUuid: char.uuid,
                  });
                }
                return true;
              }
            }
          } catch {
            // Continue
          }
        }
      }

      // 3. Fast Targeted Probe: query priority POS & 4Barcode UUIDs (fast 350ms timeouts)
      const topPriorityServices = [
        '0000fee7-0000-1000-8000-00805f9b34fb', // 4Barcode / Tencent BLE Serial
        '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / 4Barcode / POS-58
        '0000ff00-0000-1000-8000-00805f9b34fb', // Zjiang / Xprinter / GP
        '000018f0-0000-1000-8000-00805f9b34fb', // Standard POS
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Rongta / Goojprt / 4Barcode
        '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent
        '0000fff0-0000-1000-8000-00805f9b34fb', // Generic POS
        '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic NUS
      ];

      for (const uuid of topPriorityServices) {
        try {
          const servicePromise = server.getPrimaryService(uuid);
          const timeoutPromise = new Promise<null>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 350)
          );
          const service: any = await Promise.race([servicePromise, timeoutPromise]);
          if (!service) continue;
          const characteristics = await service.getCharacteristics();
          for (const char of characteristics) {
            const props = char.properties;
            if (props?.writeWithoutResponse || props?.write) {
              this.characteristic = char;
              console.log(
                'Found writable BLE characteristic via targeted POS UUID:',
                uuid,
                char.uuid,
                'writeWithoutResponse:',
                !!props?.writeWithoutResponse,
                'write:',
                !!props?.write
              );
              if (savedPrinter) {
                storageService.saveSavedPrinter({
                  ...savedPrinter,
                  serviceUuid: uuid,
                  charUuid: char.uuid,
                });
              }
              return true;
            }
          }
        } catch {
          // Service not present, check next quickly
        }
      }

      return false;
    } catch (e) {
      console.warn('GATT setupCharacteristics failed:', e);
      return false;
    }
  }

  // Silent background auto-reconnect to remembered printer without user prompt
  async autoReconnect(): Promise<boolean> {
    if (this.isConnected && this.characteristic) {
      return true;
    }

    if (this.isConnecting) return false;

    const saved = storageService.getSavedPrinter();
    if (!saved) return false;

    this.manualDisconnect = false;
    this.isConnecting = true;
    this.notifyStatus();

    try {
      // 1. If we already hold the device reference in memory:
      if (this.bluetoothDevice && this.bluetoothDevice.gatt) {
        this.attachDeviceListeners(this.bluetoothDevice);
        let server = this.bluetoothDevice.gatt;
        if (!server.connected) {
          const connectPromise = this.bluetoothDevice.gatt.connect();
          server = await Promise.race([
            connectPromise,
            new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500)),
          ]);
        }
        if (server) {
          const found = await this.setupCharacteristics(server);
          if (found) {
            this.isConnected = true;
            this.isConnecting = false;
            this.notifyStatus();
            return true;
          }
        }
      }

      // 2. If Web Bluetooth getDevices is supported (Chrome 85+):
      if (this.isBluetoothSupported() && (navigator as any).bluetooth?.getDevices) {
        const devices = await (navigator as any).bluetooth.getDevices();
        if (devices && devices.length > 0) {
          const target =
            devices.find((d: any) => d.name === '4B-2034PA-1B0D' || d.id === 'dev-4b-2034pa-1b0d') ||
            devices.find((d: any) => d.id === saved.id || d.name === saved.name) ||
            devices.find((d: any) => d.name?.startsWith('4B-2034PA') || d.name?.startsWith('4B') || d.name?.toLowerCase().includes('pos')) ||
            devices[0];
          if (target && target.gatt) {
            this.bluetoothDevice = target;
            this.attachDeviceListeners(target);
            let server = target.gatt;
            if (!server.connected) {
              const connectPromise = target.gatt.connect();
              server = await Promise.race([
                connectPromise,
                new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500)),
              ]);
            }
            if (server) {
              const found = await this.setupCharacteristics(server);
              if (found) {
                this.isConnected = true;
                this.isConnecting = false;
                this.notifyStatus();
                return true;
              }
            }
          }
        }
      }

      this.isConnecting = false;
      this.notifyStatus();
      return false;
    } catch (err) {
      console.warn('Silent auto-reconnect attempt failed:', err);
      this.isConnected = false;
      this.characteristic = null;
      this.isConnecting = false;
      this.notifyStatus();
      return false;
    }
  }

  // Direct Web Bluetooth Connection (invoked directly from user gesture / Connect button)
  async connectBluetooth(options?: {
    forceScan?: boolean;
    scanAll?: boolean;
  }): Promise<{ success: boolean; message: string; deviceName?: string; isUnsupported?: boolean }> {
    this.manualDisconnect = false;

    if (!this.isBluetoothSupported()) {
      return {
        success: false,
        isUnsupported: true,
        message:
          'Web Bluetooth is not supported on this browser. Please use Google Chrome or Microsoft Edge on Windows, Mac, Android, or ChromeOS.',
      };
    }

    // 1. Instant Auto-Reconnect Check (Skips scan dialog completely if already paired!)
    if (!options?.forceScan) {
      const saved = storageService.getSavedPrinter();
      if (saved) {
        console.log('Attempting instant auto-reconnect to saved printer:', saved.name);
        const autoSuccess = await this.autoReconnect();
        if (autoSuccess) {
          return {
            success: true,
            deviceName: saved.name,
            message: `Connected instantly to ${saved.name}! Ready for printing.`,
          };
        }
      }
    }

    this.isConnecting = true;
    this.notifyStatus();

    try {
      let device: any = null;

      // 2. High-speed targeted printer filter scan or full scan
      if (options?.scanAll) {
        device = await (navigator as any).bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: POS_SERVICES,
        });
      } else {
        try {
          // Direct call with POS_PRINTER_FILTERS for instant discovery without loading non-printer devices
          device = await (navigator as any).bluetooth.requestDevice({
            filters: POS_PRINTER_FILTERS,
            optionalServices: POS_SERVICES,
          });
        } catch (filterErr: any) {
          if (filterErr?.name === 'NotFoundError' || filterErr?.message?.includes('cancelled')) {
            throw filterErr;
          }
          console.warn('Printer filter request failed, falling back to all devices:', filterErr);
          device = await (navigator as any).bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: POS_SERVICES,
          });
        }
      }

      if (!device) {
        this.isConnecting = false;
        this.notifyStatus();
        return { success: false, message: 'No device selected' };
      }

      this.attachDeviceListeners(device);

      console.log('Connecting to GATT server on:', device.name || device.id);
      const server = await device.gatt.connect();
      const foundChar = await this.setupCharacteristics(server);

      if (!foundChar) {
        console.warn('Connected to device, but no writable POS characteristic was found.');
        this.isConnected = false;
        this.characteristic = null;
        this.isConnecting = false;
        this.notifyStatus();
        return {
          success: false,
          deviceName: device.name,
          message: `Connected to "${device.name || 'Device'}", but no writable POS print channel was found. Please ensure your Bluetooth Thermal POS printer is on and in pairing mode.`,
        };
      }

      this.bluetoothDevice = device;
      this.isConnected = true;
      this.isConnecting = false;

      const deviceName = device.name || 'Bluetooth Thermal Printer';
      const macAddress =
        device.id && device.id.length >= 12
          ? (device.id.includes(':')
              ? device.id
              : (device.id.replace(/[^a-fA-F0-9]/g, '').slice(0, 12).match(/.{1,2}/g)?.join(':').toUpperCase() || 'E0:6E:41:12:1B:0D'))
          : 'E0:6E:41:12:1B:0D';

      // Remember paired printer in local storage
      const printerInfo = {
        id: device.id || `dev-${Date.now()}`,
        name: deviceName,
        macAddress,
        type: 'bluetooth' as const,
        savedAt: Date.now(),
        serviceUuid: this.characteristic?.service?.uuid,
        charUuid: this.characteristic?.uuid,
      };
      storageService.saveSavedPrinter(printerInfo);

      this.notifyStatus();

      return {
        success: true,
        deviceName,
        message: `Connected to ${deviceName}! Ready for direct silent printing.`,
      };
    } catch (error: any) {
      this.isConnecting = false;
      this.notifyStatus();

      if (error?.name === 'NotFoundError' || error?.message?.includes('cancelled')) {
        return {
          success: false,
          message: 'Bluetooth pairing cancelled.',
        };
      }

      if (error?.name === 'SecurityError') {
        return {
          success: false,
          isUnsupported: true,
          message:
            'Bluetooth access was restricted. If this app is in an iframe preview, please open it in a new tab to pair directly.',
        };
      }

      console.error('Bluetooth connection error:', error);
      return {
        success: false,
        message: error?.message || 'Failed to connect to Bluetooth printer.',
      };
    }
  }

  // Alias for connectBluetooth
  async connect(): Promise<{ success: boolean; message: string; deviceName?: string; isUnsupported?: boolean }> {
    return this.connectBluetooth();
  }

  // Connect directly to a specific paired printer from the Vyapar list
  async connectToPairedPrinter(
    printer: SavedPrinterInfo
  ): Promise<{ success: boolean; message: string; deviceName?: string }> {
    this.manualDisconnect = false;
    this.isConnecting = true;
    this.notifyStatus();

    // Set as target printer in storage
    storageService.saveSavedPrinter(printer);

    try {
      // 1. Check if device is already active in memory
      if (
        this.bluetoothDevice &&
        (this.bluetoothDevice.id === printer.id || this.bluetoothDevice.name === printer.name)
      ) {
        if (this.bluetoothDevice.gatt) {
          this.attachDeviceListeners(this.bluetoothDevice);
          const server = await this.bluetoothDevice.gatt.connect();
          const found = await this.setupCharacteristics(server);
          if (found) {
            this.isConnected = true;
            this.isConnecting = false;
            this.notifyStatus();
            return {
              success: true,
              deviceName: printer.name,
              message: `Connected to ${printer.name}!`,
            };
          }
        }
      }

      // 2. Check getDevices() in Chrome without prompt
      if (this.isBluetoothSupported() && (navigator as any).bluetooth?.getDevices) {
        const devices = await (navigator as any).bluetooth.getDevices();
        const match = devices.find(
          (d: any) => d.id === printer.id || d.name === printer.name
        );
        if (match && match.gatt) {
          this.bluetoothDevice = match;
          this.attachDeviceListeners(match);
          const server = await match.gatt.connect();
          const found = await this.setupCharacteristics(server);
          if (found) {
            this.isConnected = true;
            this.isConnecting = false;
            this.notifyStatus();
            return {
              success: true,
              deviceName: printer.name,
              message: `Connected to ${printer.name}!`,
            };
          }
        }
      }

      // 3. If direct background reconnect was not permitted without user prompt, launch scanner
      return await this.connectBluetooth();
    } catch {
      this.isConnecting = false;
      this.notifyStatus();
      return await this.connectBluetooth();
    }
  }

  // Disconnect & optionally forget printer
  disconnect(forget = false) {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.bluetoothDevice?.gatt?.connected) {
      try {
        this.bluetoothDevice.gatt.disconnect();
      } catch (e) {
        console.warn('Error disconnecting GATT:', e);
      }
    }

    this.isConnected = false;
    this.characteristic = null;

    if (forget) {
      this.bluetoothDevice = null;
      storageService.clearSavedPrinter();
    }

    this.notifyStatus();
  }

  // Generate plain formatted text preview for thermal receipt
  generateReceiptText(bill: BillInvoice, settings: ThermalPrinterSettings): string {
    const width = settings.paperWidth === '80mm' ? 48 : 32;
    const divider = '-'.repeat(width);
    const doubleDiv = '='.repeat(width);

    const padCenter = (str: string) => {
      const len = str.length;
      if (len >= width) return str.slice(0, width);
      const left = Math.floor((width - len) / 2);
      return ' '.repeat(left) + str;
    };

    const padBetween = (left: string, right: string) => {
      const space = width - left.length - right.length;
      if (space <= 0) return `${left} ${right}`;
      return left + ' '.repeat(space) + right;
    };

    // Currency symbol resolution for thermal POS receipt
    let sym = '';
    if (!settings.hideCurrencySymbol) {
      const rawSym = (settings.currencySymbol || '').trim();
      if (rawSym.toLowerCase().includes('rs')) {
        sym = 'Rs. ';
      } else if (rawSym.toLowerCase().includes('tk') || rawSym === '৳') {
        sym = 'Tk. ';
      } else if (rawSym === '₹' || rawSym === '?' || !rawSym) {
        // Replace '?' or '₹' with 'Rs. ' to prevent printer driver printing '?'
        sym = 'Rs. ';
      } else {
        const clean = rawSym.replace(/[^\x20-\x7E]/g, '').replace(/\?/g, '').trim();
        sym = clean ? `${clean} ` : 'Rs. ';
      }
    }

    // LABEL MODE: Output format with standard headers and footers removed, focusing strictly on product name, barcode, and price
    if (settings.isLabelMode) {
      const labelLines: string[] = [];

      bill.items.forEach((item, idx) => {
        if (idx > 0) {
          labelLines.push(doubleDiv);
        }
        // 1. PRODUCT NAME
        const cleanName = item.name.replace(/[^\x20-\x7E]/g, '').trim().toUpperCase() || 'PRODUCT';
        labelLines.push(padCenter(cleanName.slice(0, width)));

        // 2. BARCODE (Visual Bars + Numeric/Alphanumeric Barcode String)
        const barcodeVal = (item.barcode || `${bill.invoiceNo || 'INV'}-${idx + 1}`).replace(/[^A-Za-z0-9\-]/g, '');
        labelLines.push(padCenter('||||| |||| |||||| |||| |||||'));
        labelLines.push(padCenter(`*${barcodeVal}*`));

        // 3. PRICE
        labelLines.push(padCenter(`PRICE: ${sym}${item.price.toFixed(2)}`));
      });

      return labelLines.join('\n');
    }

    // TOTAL ONLY SLIP MODE: Minimalistic summary containing only Store info, Total items count, Discount, Grand Total, Payment status & Due balance without individual items table
    if (settings.isTotalOnlySlip) {
      const slipLines: string[] = [];

      // Header
      slipLines.push(padCenter(settings.storeName.trim().toUpperCase()));
      if (settings.storeAddress) slipLines.push(padCenter(settings.storeAddress.trim().toUpperCase()));
      if (settings.storePhone) slipLines.push(padCenter(`Tel: ${settings.storePhone.trim()}`));

      const isTailoring = Boolean(bill.isTailoring);
      const method = String(bill.paymentMethod || 'cash').toLowerCase();
      const isEstimate = method === 'estimate' || (Boolean(bill.isEstimate) && method === 'estimate');

      slipLines.push(padCenter('*** TOTAL SUMMARY SLIP ***'));
      slipLines.push(doubleDiv);

      const billDocPrefix = isTailoring ? 'Order:' : isEstimate ? 'Est:' : 'Bill:';
      const cleanCustName = bill.customerName?.trim()
        ? ` (${bill.customerName.trim().slice(0, width === 48 ? 16 : 9)})`
        : '';
      slipLines.push(padBetween(`${billDocPrefix} #${bill.invoiceNo}${cleanCustName}`, bill.date));

      if (bill.customerPhone) {
        slipLines.push(padBetween('Phone:', bill.customerPhone));
      }

      slipLines.push(divider);

      // Total quantity of items
      const totalQty = bill.items.reduce((sum, it) => sum + (it.qty || 1), 0);
      slipLines.push(padBetween('TOTAL QUANTITY:', `${totalQty} items`));

      // Payment Status
      const isDueFull =
        (bill.balance !== undefined && bill.balance > 0) ||
        (bill.paymentStatus !== 'PAID' && bill.grandTotal > (bill.paidAmount || 0)) ||
        bill.paymentMethod === 'due';
      const dueAmtFull =
        bill.balance !== undefined
          ? bill.balance
          : Math.max(0, bill.grandTotal - (bill.paidAmount || 0));

      const statusLabel = isEstimate
        ? 'ESTIMATE'
        : isDueFull && dueAmtFull > 0
        ? 'UNPAID / DUE'
        : 'PAID';
      slipLines.push(padBetween('STATUS:', statusLabel));

      // Subtotal & Discount (if discount > 0)
      if (bill.discount > 0) {
        slipLines.push(
          padBetween(
            `SUBTOTAL: ${sym}${bill.subtotal.toFixed(2)}`,
            `DISC: -${sym}${bill.discount.toFixed(2)}`
          )
        );
      }

      slipLines.push(doubleDiv);

      // Grand Total & Payment Mode
      const payLabel = method === 'due' ? 'CREDIT' : method === 'estimate' ? 'ESTIMATE' : method.toUpperCase();
      slipLines.push(
        padBetween(
          `GRAND TOTAL: ${sym}${bill.grandTotal.toFixed(2)}`,
          `PAY: ${payLabel}`
        )
      );

      // Paid & Due
      if (bill.isTailoring) {
        const adv = bill.paidAmount || 0;
        const bal = bill.balance !== undefined ? bill.balance : Math.max(0, bill.grandTotal - adv);
        slipLines.push(padBetween(`ADVANCE: ${sym}${adv.toFixed(2)}`, `BAL DUE: ${sym}${bal.toFixed(2)}`));
      } else if (bill.paidAmount > 0 && isDueFull) {
        slipLines.push(padBetween(`PAID: ${sym}${bill.paidAmount.toFixed(2)}`, `DUE: ${sym}${dueAmtFull.toFixed(2)}`));
      } else if (isDueFull && dueAmtFull > 0 && bill.paymentMethod !== 'due') {
        slipLines.push(padBetween('DUE (BAKI):', `${sym}${dueAmtFull.toFixed(2)}`));
      }

      const prevBalSlip =
        settings.showPreviousBalanceOnBill !== false
          ? Math.max(0, Number(bill.previousBalance) || 0)
          : 0;
      if (prevBalSlip > 0) {
        const netDueSlip =
          prevBalSlip + (isEstimate ? bill.grandTotal : isDueFull ? dueAmtFull : 0);
        slipLines.push(divider);
        slipLines.push(padBetween('PREV. BALANCE:', `${sym}${prevBalSlip.toFixed(2)}`));
        slipLines.push(
          padBetween(
            isEstimate ? 'TOTAL + PREV BAL:' : 'NET TOTAL DUE:',
            `${sym}${netDueSlip.toFixed(2)}`
          )
        );
      }

      slipLines.push(divider);
      slipLines.push(padCenter('Thank you! Visit again.'));

      return slipLines.join('\n');
    }

    const lines: string[] = [];

    // Header
    lines.push(padCenter(settings.storeName.trim().toUpperCase()));
    if (settings.storeAddress) lines.push(padCenter(settings.storeAddress.trim().toUpperCase()));
    if (settings.storePhone) lines.push(padCenter(`Tel: ${settings.storePhone.trim()}`));
    const isGst = Boolean(bill.isGstBill);
    if (isGst && settings.storeGstin) {
      lines.push(padCenter(`GSTIN: ${settings.storeGstin.trim().toUpperCase()}`));
    }
    const isTailoring = Boolean(bill.isTailoring);
    const effectiveDiscountMode = settings.discountPrintMode || bill.discountPrintMode || 'standard_discount';
    const isDiscountBill =
      (effectiveDiscountMode === 'item_discount' || bill.discountPrintMode === 'item_discount' || settings.discountPrintMode === 'item_discount') &&
      (bill.discount || 0) > 0;

    const method = bill.paymentMethod || 'cash';
    const isEstimate = method === 'estimate' || Boolean(bill.isEstimate);

    // Dynamic Bill Title, Prefix, and Payment Label based on user selection
    let billTitle = '*** CASH BILL ***';
    let billDocPrefix = 'Bill:';
    let payLabel = 'CASH';

    if (bill.isReturn) {
      billTitle = bill.exchangeItems && bill.exchangeItems.length > 0
        ? '*** EXCHANGE / RETURN SLIP ***'
        : '*** RETURN / CREDIT NOTE ***';
      billDocPrefix = 'Ret:';
      payLabel = (bill.refundAmount || 0) > 0 ? 'REFUND' : method.toUpperCase();
    } else if (isTailoring) {
      billTitle = isDiscountBill ? '*** TAILORING DISCOUNT SLIP ***' : '*** TAILORING ORDER SLIP ***';
      billDocPrefix = 'Order:';
      payLabel = method === 'due' ? 'CREDIT' : method === 'estimate' ? 'ESTIMATE' : method.toUpperCase();
    } else if (isGst) {
      billTitle = isDiscountBill ? '*** GST DISCOUNT INVOICE ***' : '*** TAX INVOICE (GST) ***';
      billDocPrefix = 'Inv:';
      payLabel = method === 'due' ? 'CREDIT' : method === 'estimate' ? 'ESTIMATE' : method.toUpperCase();
    } else if (isDiscountBill) {
      billTitle = isEstimate ? '*** DISCOUNT ESTIMATE BILL ***' : '*** DISCOUNT BILL ***';
      billDocPrefix = isEstimate ? 'Est:' : 'Bill:';
      payLabel = method === 'due' ? 'CREDIT' : method === 'estimate' ? 'ESTIMATE' : method.toUpperCase();
    } else if (method === 'estimate' || isEstimate) {
      billTitle = '*** ESTIMATE BILL ***';
      billDocPrefix = 'Est:';
      payLabel = 'ESTIMATE';
    } else if (method === 'upi') {
      billTitle = '*** UPI BILL ***';
      billDocPrefix = 'Bill:';
      payLabel = 'UPI';
    } else if (method === 'split') {
      billTitle = '*** SPLIT PAYMENT BILL ***';
      billDocPrefix = 'Bill:';
      payLabel = 'SPLIT';
    } else if (method === 'due') {
      billTitle = '*** CREDIT BILL ***';
      billDocPrefix = 'Bill:';
      payLabel = 'CREDIT';
    } else if (method === 'card') {
      billTitle = '*** CARD BILL ***';
      billDocPrefix = 'Bill:';
      payLabel = 'CARD';
    } else {
      billTitle = '*** CASH BILL ***';
      billDocPrefix = 'Bill:';
      payLabel = 'CASH';
    }

    lines.push(padCenter(billTitle));
    lines.push(doubleDiv);

    // Bill Meta - Compact & Side-by-Side to save paper
    const cleanCustName = bill.customerName?.trim()
      ? ` (${bill.customerName.trim().slice(0, width === 48 ? 16 : 9)})`
      : '';
    lines.push(padBetween(`${billDocPrefix} #${bill.invoiceNo}${cleanCustName}`, bill.date));

    if (bill.returnOfInvoiceNo) {
      lines.push(padBetween('REF BILL:', `#${bill.returnOfInvoiceNo}`));
    }
    if (bill.returnReason) {
      lines.push(padBetween('REASON:', bill.returnReason.slice(0, width === 48 ? 36 : 20)));
    }

    const activeCounter = (bill.counterName || settings.counterNumber || '').replace(/[^\x20-\x7E]/g, '').trim();
    if (activeCounter) {
      lines.push(padBetween('COUNTER:', activeCounter.slice(0, width === 48 ? 28 : 18)));
    }

    // Cashier / Operator tagging (Vishal Mega Mart / Supermarket style)
    if (bill.cashierName && bill.cashierName.trim()) {
      const cleanCashier = bill.cashierName.replace(/[^\x20-\x7E]/g, '').trim() || bill.cashierName.trim();
      const opBadge = bill.cashierId ? ` (${bill.cashierId.trim()})` : '';
      lines.push(padBetween('CASHIER:', `${cleanCashier}${opBadge}`.slice(0, width === 48 ? 32 : 18)));
    }

    if (bill.customerPhone) {
      lines.push(padBetween('Phone:', bill.customerPhone));
    }
    if (isGst && bill.customerGst) {
      lines.push(padBetween('CUST GST:', bill.customerGst.trim().toUpperCase()));
    }
    if (bill.isTailoring && bill.deliveryDate) {
      lines.push(padBetween('DELIVERY:', bill.deliveryDate));
    }
    if (bill.isTailoring && bill.trialDate) {
      lines.push(padBetween('TRIAL:', bill.trialDate));
    }
    if (bill.isTailoring && bill.measurements) {
      const m = bill.measurements;
      const mParts: string[] = [];
      if (m.length) mParts.push(`L:${m.length}`);
      if (m.chest) mParts.push(`Ch:${m.chest}`);
      if (m.waist) mParts.push(`W:${m.waist}`);
      if (m.shoulder) mParts.push(`Sh:${m.shoulder}`);
      if (m.sleeve) mParts.push(`Sl:${m.sleeve}`);
      if (m.neck) mParts.push(`Nk:${m.neck}`);
      if (m.hip) mParts.push(`Hp:${m.hip}`);
      if (m.bottom) mParts.push(`Bt:${m.bottom}`);
      if (mParts.length > 0 || m.designNotes) {
        lines.push('MEASUREMENTS (INCH):');
        if (mParts.length > 0) {
          lines.push(mParts.join(' | '));
        }
        if (m.designNotes) {
          lines.push(`Note: ${m.designNotes}`);
        }
      }
    }

    // Items table header (matching screenshot columns: Item, Qty, Rate, Amount)
    if (isDiscountBill) {
      if (width === 48) {
        const hItem = 'ITEM'.padEnd(18, ' ');
        const hQty = 'QTY'.padStart(8, ' ');
        const hRate = 'RATE'.padStart(8, ' ');
        const hAmt = 'AMOUNT'.padStart(14, ' ');
        lines.push(`${hItem}${hQty}${hRate}${hAmt}`);
        lines.push(divider);
      } else {
        const hItem = 'ITEM'.padEnd(13, ' ');
        const hQty = 'QTY'.padStart(7, ' ');
        const hAmt = 'AMOUNT'.padStart(12, ' ');
        lines.push(`${hItem}${hQty}${hAmt}`);
        lines.push(divider);
      }
    } else {
      if (width === 48) {
        lines.push(padBetween('ITEM', 'QTY   PRICE   TOTAL'));
      } else {
        lines.push(padBetween('ITEM', 'QTY  TOTAL'));
      }
    }

    const eligibleSubtotal = bill.items.reduce(
      (sum, it) => sum + (it.noDiscount ? 0 : it.total),
      0
    );
    const discRatio =
      isDiscountBill && eligibleSubtotal > 0 ? (bill.discount || 0) / eligibleSubtotal : 0;

    bill.items.forEach((item) => {
      const qtyLabel = item.unit ? `${item.qty} ${item.unit}` : `${item.qty}x`;
      const hasDiscountOnItem = isDiscountBill && !item.noDiscount && discRatio > 0;

      if (isDiscountBill) {
        if (hasDiscountOnItem) {
          const netUnitPrice = Math.round(item.price * (1 - discRatio) * 100) / 100;
          const netItemTotal = Math.round(item.total * (1 - discRatio) * 100) / 100;

          if (width === 48) {
            // Line 1: Item Name, Qty, Discounted Rate, Discounted Total (clean numbers like screenshot)
            const cItem = item.name.slice(0, 18).padEnd(18, ' ');
            const cQty = qtyLabel.padStart(8, ' ');
            const cRate = netUnitPrice.toFixed(0).padStart(8, ' ');
            const cAmt = `${sym}${netItemTotal.toFixed(1)}`.padStart(14, ' ');
            lines.push(`${cItem}${cQty}${cRate}${cAmt}`);

            // Line 2: Original Rate only directly below Rate column (original price removed from Amount column as requested)
            const origRate = `(${item.price.toFixed(0)})`.padStart(8, ' ');
            const emptyPrefix = ''.padStart(26, ' ');
            lines.push(`${emptyPrefix}${origRate}`);
          } else {
            // 32-column
            const cItem = item.name.slice(0, 13).padEnd(13, ' ');
            const cQty = qtyLabel.padStart(7, ' ');
            const cAmt = `${sym}${netItemTotal.toFixed(1)}`.padStart(12, ' ');
            lines.push(`${cItem}${cQty}${cAmt}`);

            const origInfo = `(${item.price.toFixed(0)})`.padStart(7, ' ');
            const emptyPrefix = ''.padStart(13, ' ');
            lines.push(`${emptyPrefix}${origInfo}`);
          }
        } else {
          // No discount on this item
          if (width === 48) {
            const cItem = item.name.slice(0, 18).padEnd(18, ' ');
            const cQty = qtyLabel.padStart(8, ' ');
            const cRate = item.price.toFixed(0).padStart(8, ' ');
            const cAmt = `${sym}${item.total.toFixed(1)}`.padStart(14, ' ');
            lines.push(`${cItem}${cQty}${cRate}${cAmt}`);
          } else {
            const cItem = item.name.slice(0, 13).padEnd(13, ' ');
            const cQty = qtyLabel.padStart(7, ' ');
            const cAmt = `${sym}${item.total.toFixed(1)}`.padStart(12, ' ');
            lines.push(`${cItem}${cQty}${cAmt}`);
          }
        }
      } else {
        // Standard non-discount bill
        if (width === 48) {
          const itemLine = `${item.name.slice(0, 20)}`;
          const rightCol = `${qtyLabel}  ${sym}${item.price.toFixed(2)}  ${sym}${item.total.toFixed(2)}`;
          lines.push(padBetween(itemLine, rightCol));
        } else {
          const itemLine = `${item.name.slice(0, 16)}`;
          const rightCol = `${qtyLabel} ${sym}${item.total.toFixed(2)}`;
          lines.push(padBetween(itemLine, rightCol));
        }
      }
    });

    if (isDiscountBill) {
      lines.push(divider);
      // Table footer total row: clean discounted total without duplicate original amount
      const totalQty = bill.items.reduce((sum, it) => sum + (it.qty || 1), 0);
      if (width === 48) {
        const tLabel = 'Total'.padEnd(18, ' ');
        const tQty = String(totalQty).padStart(8, ' ');
        const tAmt = `${sym}${bill.grandTotal.toFixed(1)}`.padStart(22, ' ');
        lines.push(`${tLabel}${tQty}${tAmt}`);
      } else {
        const tLabel = 'Total'.padEnd(13, ' ');
        const tQty = String(totalQty).padStart(7, ' ');
        const tAmt = `${sym}${bill.grandTotal.toFixed(1)}`.padStart(12, ' ');
        lines.push(`${tLabel}${tQty}${tAmt}`);
      }
      lines.push(divider);
    }

    // Subtotal & Discount: Side-by-Side to save vertical space (only if discount > 0)
    if (bill.discount > 0) {
      lines.push(
        padBetween(
          `SUBTOTAL: ${sym}${bill.subtotal.toFixed(2)}`,
          `DISC: -${sym}${bill.discount.toFixed(2)}`
        )
      );
    }

    // GST Breakdown on thermal receipt
    if (isGst && (bill.totalTaxAmount || 0) > 0) {
      if (bill.taxableAmount !== undefined) {
        lines.push(padBetween('TAXABLE AMOUNT:', `${sym}${bill.taxableAmount.toFixed(2)}`));
      }
      if (bill.taxType === 'inter') {
        lines.push(padBetween(`IGST (${bill.gstRate || 0}%):`, `${sym}${(bill.igstAmount || bill.totalTaxAmount || 0).toFixed(2)}`));
      } else {
        const halfRate = (bill.gstRate || 0) / 2;
        lines.push(padBetween(`CGST (${halfRate}%):`, `${sym}${(bill.cgstAmount || 0).toFixed(2)}`));
        lines.push(padBetween(`SGST (${halfRate}%):`, `${sym}${(bill.sgstAmount || 0).toFixed(2)}`));
      }
      lines.push(padBetween('TOTAL GST:', `${sym}${(bill.totalTaxAmount || 0).toFixed(2)}`));
    }

    // (Slash 4 removed): No double divider above Grand Total

    // Loyalty discount line if redeemed
    if (bill.loyaltyDiscount && bill.loyaltyDiscount > 0) {
      lines.push(
        padBetween(
          `LOYALTY REDEEM (${bill.loyaltyPointsRedeemed || 0} pts):`,
          `-${sym}${bill.loyaltyDiscount.toFixed(2)}`
        )
      );
    }

    // Grand Total & Payment Method: Side-by-Side on 1 single line!
    lines.push(
      padBetween(
        bill.isReturn && (bill.refundAmount || 0) > 0
          ? `NET REFUND: ${sym}${(bill.refundAmount || 0).toFixed(2)}`
          : `GRAND TOTAL: ${sym}${bill.grandTotal.toFixed(2)}`,
        `PAY: ${payLabel}`
      )
    );

    if (bill.paymentSplits && bill.paymentSplits.length > 0) {
      bill.paymentSplits.forEach((sp) => {
        if (sp.amount > 0) {
          lines.push(padBetween(`  - ${sp.method.toUpperCase()}:`, `${sym}${sp.amount.toFixed(2)}`));
        }
      });
    }

    if (isDiscountBill) {
      lines.push(padCenter(`*** YOU SAVED: ${sym}${bill.discount.toFixed(2)} ***`));
    }

    const isDueFull =
      (bill.balance !== undefined && bill.balance > 0) ||
      (bill.paymentStatus !== 'PAID' && bill.grandTotal > (bill.paidAmount || 0)) ||
      bill.paymentMethod === 'due';
    const dueAmtFull =
      bill.balance !== undefined
        ? bill.balance
        : Math.max(0, bill.grandTotal - (bill.paidAmount || 0));

    // Tailoring or Due balances: Side-by-side to save paper
    if (bill.isTailoring) {
      const adv = bill.paidAmount || 0;
      const bal = bill.balance !== undefined ? bill.balance : Math.max(0, bill.grandTotal - adv);
      lines.push(padBetween(`ADVANCE: ${sym}${adv.toFixed(2)}`, `BAL DUE: ${sym}${bal.toFixed(2)}`));
    } else if (bill.paidAmount > 0 && isDueFull) {
      lines.push(padBetween(`PAID: ${sym}${bill.paidAmount.toFixed(2)}`, `DUE: ${sym}${dueAmtFull.toFixed(2)}`));
    } else if (isDueFull && dueAmtFull > 0 && bill.paymentMethod !== 'due') {
      lines.push(padBetween('DUE (BAKI):', `${sym}${dueAmtFull.toFixed(2)}`));
    }

    const prevBalMain =
      settings.showPreviousBalanceOnBill !== false
        ? Math.max(0, Number(bill.previousBalance) || 0)
        : 0;
    if (prevBalMain > 0) {
      const netDueMain =
        prevBalMain + (isEstimate ? bill.grandTotal : isDueFull ? dueAmtFull : 0);
      lines.push(divider);
      lines.push(padBetween('PREV. BALANCE:', `${sym}${prevBalMain.toFixed(2)}`));
      lines.push(
        padBetween(
          isEstimate ? 'TOTAL + PREV BAL:' : 'NET TOTAL DUE:',
          `${sym}${netDueMain.toFixed(2)}`
        )
      );
    }

    if ((bill.loyaltyPointsEarned || 0) > 0 || (bill.loyaltyPointsRedeemed || 0) > 0) {
      lines.push(divider);
      lines.push(
        padBetween(
          'LOYALTY POINTS:',
          `+${bill.loyaltyPointsEarned || 0}${bill.loyaltyPointsRedeemed ? ` / -${bill.loyaltyPointsRedeemed}` : ''}`
        )
      );
    }

    lines.push(divider);

    // Custom Receipt Footer Note (রসিদের নিচের কাস্টম বার্তা)
    const rawFooter = (settings.footerNote || '').trim();
    if (rawFooter) {
      // Clean non-printable characters for safe thermal printing
      const cleanFooter = rawFooter.replace(/[^\x20-\x7E\n]/g, '').trim();
      const targetFooter = cleanFooter || rawFooter;
      targetFooter.split('\n').forEach((line) => {
        const cleanL = line.trim();
        if (cleanL) {
          lines.push(padCenter(cleanL));
        }
      });
      lines.push(divider);
    }

    return lines.join('\n');
  }

  // Generate ESC/POS Raw Binary commands
  generateEscPosCommands(bill: BillInvoice, settings: ThermalPrinterSettings): Uint8Array {
    const commands: number[] = [];

    // 1. Flush any unfinished command state with CR LF + ESC LF (non-printable) so '@' is never printed
    commands.push(0x0d, 0x0a, 0x1b, 0x0a);

    // 2. ESC @ (Initialize printer twice for guaranteed clean state)
    commands.push(0x1b, 0x40, 0x1b, 0x40);

    // 3. ESC t 0: Select standard PC437 code page & FS .: Cancel Chinese multi-byte mode
    commands.push(0x1b, 0x74, 0x00);
    commands.push(0x1c, 0x2e);

    // 4. Reset font & character spacing: Font A (12x24), 1x1 size, 0 right spacing, Left align
    commands.push(0x1b, 0x21, 0x00); // ESC ! 0
    commands.push(0x1b, 0x4d, 0x00); // ESC M 0 (Font A 12x24)
    commands.push(0x1d, 0x21, 0x00); // GS ! 0 (Normal 1x1 size)
    commands.push(0x1b, 0x20, 0x00); // ESC SP 0 (0 dot spacing)
    commands.push(0x1b, 0x61, 0x00); // ESC a 0 (Left align)

    // 5. Explicitly set Left Margin = 0 (GS L 0 0) and Print Area Width (GS W nL nH)
    // 80mm = 576 dots (48 chars * 12 dots) -> nL = 0x40 (64), nH = 0x02 (2)
    // 58mm = 384 dots (32 chars * 12 dots) -> nL = 0x80 (128), nH = 0x01 (1)
    commands.push(0x1d, 0x50, 0x00, 0x00); // GS P 0 0 (Default dot motion units)
    commands.push(0x1d, 0x4c, 0x00, 0x00); // GS L 0 0 (Left margin = 0 dots)
    if (settings.paperWidth === '80mm') {
      commands.push(0x1d, 0x57, 0x40, 0x02); // GS W 576 dots (full 80mm / 48 chars width)
    } else {
      commands.push(0x1d, 0x57, 0x80, 0x01); // GS W 384 dots (58mm / 32 chars width)
    }

    const appendText = (str: string) => {
      for (let i = 0; i < str.length; i++) {
        const charCode = str.charCodeAt(i);
        // Only append valid standard ASCII. Never push 0x3f ('?') for non-ASCII characters to avoid '???'
        if (charCode < 128) {
          commands.push(charCode);
        }
      }
    };

    // LABEL MODE ESC/POS: Focused solely on product name, barcode, and price without any headers or footers
    if (settings.isLabelMode) {
      let sym = '';
      if (!settings.hideCurrencySymbol) {
        const rawSym = (settings.currencySymbol || '').trim();
        if (rawSym.toLowerCase().includes('rs')) {
          sym = 'Rs. ';
        } else if (rawSym.toLowerCase().includes('tk') || rawSym === '৳') {
          sym = 'Tk. ';
        } else if (rawSym === '₹' || rawSym === '?' || !rawSym) {
          sym = 'Rs. ';
        } else {
          const clean = rawSym.replace(/[^\x20-\x7E]/g, '').replace(/\?/g, '').trim();
          sym = clean ? `${clean} ` : 'Rs. ';
        }
      }

      bill.items.forEach((item, idx) => {
        if (idx > 0) {
          commands.push(0x0a);
          commands.push(0x1b, 0x61, 0x01); // Center
          appendText('--------------------------------\n');
        }

        // Center align
        commands.push(0x1b, 0x61, 0x01);

        // 1. PRODUCT NAME (Bold)
        commands.push(0x1b, 0x45, 0x01);
        const cleanName = item.name.replace(/[^\x20-\x7E]/g, '').trim().toUpperCase() || 'PRODUCT';
        appendText(`${cleanName}\n`);
        commands.push(0x1b, 0x45, 0x00);

        // 2. BARCODE
        const rawCode = (item.barcode || `${bill.invoiceNo || 'INV'}-${idx + 1}`).replace(/[^A-Za-z0-9\-]/g, '');
        // ESC/POS Code128 Barcode: GS h, GS w, GS f, GS H
        commands.push(0x1d, 0x68, 0x38); // Height
        commands.push(0x1d, 0x77, 0x02); // Width
        commands.push(0x1d, 0x66, 0x00); // Font A (12x24 large clear digits for HRI numbers)
        commands.push(0x1d, 0x48, 0x02); // HRI characters below
        const codeBytes = [0x7b, 0x42]; // Code Set B
        for (let i = 0; i < rawCode.length; i++) {
          codeBytes.push(rawCode.charCodeAt(i));
        }
        commands.push(0x1d, 0x6b, 0x49, codeBytes.length, ...codeBytes);
        commands.push(0x0a);
        appendText(`*${rawCode}*\n`);

        // 3. PRICE (Bold)
        commands.push(0x1b, 0x45, 0x01);
        appendText(`PRICE: ${sym}${item.price.toFixed(2)}\n`);
        commands.push(0x1b, 0x45, 0x00);
        commands.push(0x0a);
      });

      commands.push(0x0a, 0x0a);
      commands.push(0x1d, 0x56, 0x41, 0x10); // Partial Cut
      return new Uint8Array(commands);
    }

    let receiptText = this.generateReceiptText(bill, settings);
    // Absolute Safety Net: Strip any rogue '?' characters (e.g. '?500.00' -> '500.00', '???????' -> '')
    receiptText = receiptText.replace(/\?+(\d)/g, '$1').replace(/\?{2,}/g, '');
    appendText(receiptText);

    // Dynamic UPI Payment QR Code for Thermal Print (Vyapar app feature)
    const isDueEsc =
      (bill.balance !== undefined && bill.balance > 0) ||
      (bill.paymentStatus !== 'PAID' && bill.grandTotal > (bill.paidAmount || 0)) ||
      bill.paymentMethod === 'due';
    const dueAmtEsc =
      bill.balance !== undefined
        ? bill.balance
        : Math.max(0, bill.grandTotal - (bill.paidAmount || 0));

    const splitUpiAmount =
      bill.paymentSplits?.find((s) => s.method === 'upi' && s.amount > 0)?.amount || 0;

    if (
      settings.upiId &&
      settings.upiId.trim() &&
      ((isDueEsc && dueAmtEsc > 0) || bill.paymentMethod === 'upi' || splitUpiAmount > 0)
    ) {
      const upiPayAmt =
        splitUpiAmount > 0
          ? splitUpiAmount
          : isDueEsc && dueAmtEsc > 0
          ? dueAmtEsc
          : bill.grandTotal;
      const cleanStore =
        (settings.storeName || 'Store').replace(/[^A-Za-z0-9 ]/g, '').trim() || 'Store';
      const upiUri = `upi://pay?pa=${settings.upiId.trim()}&pn=${encodeURIComponent(
        cleanStore
      )}&am=${upiPayAmt.toFixed(2)}&cu=INR&tn=${encodeURIComponent(
        `Bill #${bill.invoiceNo}`
      )}`;

      // Line break + Center align
      commands.push(0x0a);
      commands.push(0x1b, 0x61, 0x01); // ESC a 1 (Center)

      // Title: SCAN & PAY (Bold, Centered)
      commands.push(0x1b, 0x45, 0x01); // ESC E 1 (Bold ON)
      appendText('SCAN & PAY\n');
      commands.push(0x1b, 0x45, 0x00); // ESC E 0 (Bold OFF)

      // Standard ESC/POS QR Code Model 2 Commands
      const uriBytes: number[] = [];
      for (let i = 0; i < upiUri.length; i++) {
        uriBytes.push(upiUri.charCodeAt(i));
      }
      // Function 165: Model 2 (0x1D 0x28 0x6B 0x04 0x00 0x31 0x41 0x32 0x00)
      commands.push(0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
      // Function 167: Module size (size 4 dots - ultra-crisp, compact, saves paper on 58mm/80mm rolls)
      commands.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x04);
      // Function 169: Error correction level M (0x31)
      commands.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31);
      // Function 180: Store data (pL, pH, 0x31, 0x50, 0x30, data...)
      const len = uriBytes.length + 3;
      const pL = len % 256;
      const pH = Math.floor(len / 256);
      commands.push(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...uriBytes);
      // Function 181: Print symbol (0x1D 0x28 0x6B 0x03 0x00 0x31 0x51 0x30)
      commands.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
      commands.push(0x0a);

      commands.push(0x1b, 0x61, 0x00); // ESC a 0 (Left align)
    }

    // Feed and Paper Cut (6 lines - generous margin so manual tearing or automatic cutter never cuts the footer text)
    commands.push(0x0a, 0x0a, 0x0a, 0x0a, 0x0a, 0x0a);
    commands.push(0x1d, 0x56, 0x41, 0x10); // GS V 65: Partial Cut

    return new Uint8Array(commands);
  }

  // RawBT Android App Integration via Intent Scheme
  // Sends raw ESC/POS binary data to the RawBT Android app for 1-tap mobile thermal printing
  printViaRawBT(bill: BillInvoice, settings: ThermalPrinterSettings): void {
    try {
      const bytes = this.generateEscPosCommands(bill, settings);
      let binary = '';
      const len = bytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64EscPos = btoa(binary);

      // Official RawBT Android Intent URL
      // If RawBT is installed, it opens and prints immediately.
      // If not, it falls back to the Google Play Store page for ru.a402d.rawbtprinter
      const playStoreFallback = encodeURIComponent(
        'https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter'
      );
      const intentUrl = `intent:base64,${base64EscPos}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;S.browser_fallback_url=${playStoreFallback};end;`;

      window.location.href = intentUrl;
    } catch (e) {
      console.error('Failed to trigger RawBT intent, falling back to browser print:', e);
      this.printViaBrowser(bill, settings);
    }
  }

  // Print via Web Bluetooth GATT (Silent direct stream to thermal printer)
  async printViaBluetooth(
    bill: BillInvoice,
    settings: ThermalPrinterSettings
  ): Promise<{ success: boolean; message: string; deviceName?: string }> {
    // 1. Check if Bluetooth is connected and characteristic is writable
    if (!this.isConnected || !this.characteristic || !this.bluetoothDevice?.gatt?.connected) {
      // Try silent auto-reconnect if device reference or saved printer exists
      const reconnected = await this.autoReconnect();
      if (!reconnected || !this.characteristic) {
        return {
          success: false,
          message: 'Printer not connected. Please pair your Bluetooth printer first.',
        };
      }
    }

    try {
      const data = this.generateEscPosCommands(bill, settings);
      const CHUNK_SIZE = 64; // Standard BLE MTU-safe chunk size for thermal printers
      const canWriteWithoutResponse =
        this.characteristic.properties?.writeWithoutResponse &&
        typeof this.characteristic.writeValueWithoutResponse === 'function';

      console.log(
        `Streaming ${data.length} bytes of ESC/POS data to ${this.bluetoothDevice?.name || 'printer'}...`
      );

      await this.writeRawChunks(data);

      return {
        success: true,
        deviceName: this.bluetoothDevice?.name || 'Bluetooth Printer',
        message: `Invoice #${bill.invoiceNo} printed directly via Bluetooth.`,
      };
    } catch (e: any) {
      console.error('Bluetooth write failed:', e);
      this.isConnected = false;
      this.characteristic = null;
      this.notifyStatus();
      return {
        success: false,
        message: `Bluetooth write failed: ${e?.message || 'Connection interrupted'}`,
      };
    }
  }

  // High-speed chunked BLE writer for raw ESC/POS & TSPL binary buffers with MTU & method fallback
  async writeRawChunks(data: Uint8Array): Promise<void> {
    if (!this.characteristic) {
      throw new Error('Bluetooth printer characteristic not found');
    }
    if (!data || data.length === 0) return;

    const hasNoResp =
      Boolean(this.characteristic.properties?.writeWithoutResponse) &&
      typeof this.characteristic.writeValueWithoutResponse === 'function';
    const hasWithResp =
      Boolean(this.characteristic.properties?.write) &&
      typeof this.characteristic.writeValueWithResponse === 'function';
    const hasLegacyWrite = typeof this.characteristic.writeValue === 'function';

    const writeSinglePacket = async (packet: Uint8Array, preferNoResp: boolean) => {
      // Ensure clean standalone ArrayBuffer (byteOffset === 0) for strict Android Web Bluetooth implementations
      const cleanBuf = new Uint8Array(packet);
      if (preferNoResp && hasNoResp) {
        try {
          await this.characteristic.writeValueWithoutResponse(cleanBuf);
          return;
        } catch {
          if (hasWithResp) {
            await this.characteristic.writeValueWithResponse(cleanBuf);
            return;
          }
          if (hasLegacyWrite) {
            await this.characteristic.writeValue(cleanBuf);
            return;
          }
          throw new Error('Bluetooth writeWithoutResponse failed');
        }
      }
      if (hasWithResp) {
        await this.characteristic.writeValueWithResponse(cleanBuf);
        return;
      }
      if (hasNoResp) {
        await this.characteristic.writeValueWithoutResponse(cleanBuf);
        return;
      }
      if (hasLegacyWrite) {
        await this.characteristic.writeValue(cleanBuf);
        return;
      }
      throw new Error('No writable Bluetooth GATT method available');
    };

    // Start with 64-byte chunks, automatically step down to universal 20-byte ATT MTU chunks on GATT Invalid argument/overflow
    let chunkSize = 64;
    let i = 0;

    while (i < data.length) {
      const end = Math.min(data.length, i + chunkSize);
      const chunk = data.slice(i, end);

      try {
        await writeSinglePacket(chunk, hasNoResp);
        i = end;
        await new Promise((r) => setTimeout(r, hasNoResp ? 14 : 6));
      } catch (err) {
        if (chunkSize > 20) {
          // Step down to guaranteed universal 20-byte BLE MTU payload
          chunkSize = 20;
          await new Promise((r) => setTimeout(r, 20));
          continue;
        }
        // Retry once with 20-byte packet and response fallback
        await new Promise((r) => setTimeout(r, 25));
        try {
          await writeSinglePacket(chunk, false);
          i = end;
        } catch {
          throw err;
        }
      }
    }
  }

  // Convert HTMLCanvasElement into ESC/POS monochrome raster image (GS v 0)
  convertCanvasToEscPosRaster(
    canvas: HTMLCanvasElement,
    targetWidthDots: number = 384,
    darknessThreshold: number = 165,
    isLabelMode: boolean = false,
    invertPolarity: boolean = true
  ): Uint8Array {
    const targetWidth = Math.min(targetWidthDots, 576);
    const scale = targetWidth / canvas.width;
    const targetHeight = Math.round(canvas.height * scale);

    const offscreen = document.createElement('canvas');
    offscreen.width = targetWidth;
    offscreen.height = targetHeight;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) return new Uint8Array();

    // 1. Solid Pure White Background (#FFFFFF) - Must NOT heat the printer
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    // Draw canvas image on top of solid white background
    ctx.drawImage(canvas, 0, 0, targetWidth, targetHeight);

    const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
    const data = imgData.data;

    // width in bytes:
    const widthBytes = Math.ceil(targetWidth / 8);
    const totalRasterBytes = widthBytes * targetHeight;

    // GS v 0 0 xL xH yL yH
    const xL = widthBytes & 0xFF;
    const xH = (widthBytes >> 8) & 0xFF;
    const yL = targetHeight & 0xFF;
    const yH = (targetHeight >> 8) & 0xFF;

    const header = [
      0x1B, 0x40,             // ESC @: Initialize printer
      0x1B, 0x61, 0x01,       // ESC a 1: Center justify
      0x1D, 0x76, 0x30, 0x00, // GS v 0 0: Raster bit image normal mode
      xL, xH, yL, yH
    ];

    const body = new Uint8Array(totalRasterBytes);
    let byteIndex = 0;

    for (let y = 0; y < targetHeight; y++) {
      for (let xByte = 0; xByte < widthBytes; xByte++) {
        let byteVal = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = xByte * 8 + bit;
          if (x < targetWidth) {
            const pixelIdx = (y * targetWidth + x) * 4;
            const r = data[pixelIdx];
            const g = data[pixelIdx + 1];
            const b = data[pixelIdx + 2];
            const a = data[pixelIdx + 3];

            // Invert bit logic:
            // WHITE pixels ((r+g+b)/3 >= threshold or transparent) produce unheated bits
            // DARK pixels ((r+g+b)/3 < threshold) produce heated bits (black dots)
            const lum = (r + g + b) / 3;
            const isDark = a > 120 && lum < darknessThreshold;
            if (isDark) {
              byteVal |= (1 << (7 - bit));
            }
          }
        }
        // Bitwise Inversion: invert each generated byte with byte = byte ^ 0xFF
        // so that WHITE canvas background remains unheated and black text/barcode heats
        const finalByte = invertPolarity ? (byteVal ^ 0xFF) : byteVal;
        body[byteIndex++] = finalByte & 0xFF;
      }
    }

    // Trailing feed lines: In 50mmx25mm label mode, feed only 1 line or FF to stop cleanly at label gap
    const footer = isLabelMode ? [0x0A] : [0x0A, 0x0A, 0x0A];

    const result = new Uint8Array(header.length + body.length + footer.length);
    result.set(header, 0);
    result.set(body, header.length);
    result.set(footer, header.length + body.length);

    return result;
  }

  // Convert HTMLCanvasElement into TSPL (Label Printer) binary command stream
  convertCanvasToTsplBinary(
    canvas: HTMLCanvasElement,
    widthMm: number = 50,
    heightMm: number = 25,
    copies: number = 1,
    darknessThreshold: number = 165,
    invertPolarity: boolean = true
  ): Uint8Array {
    // 203 DPI = 8 dots/mm (Standard for Xprinter, Rongta, Gprinter, etc.)
    const targetWidthDots = Math.round(widthMm * 8); // e.g. 50 * 8 = 400 dots
    const targetHeightDots = Math.round(heightMm * 8); // e.g. 25 * 8 = 200 dots
    const widthBytes = Math.ceil(targetWidthDots / 8);
    const totalBytes = widthBytes * targetHeightDots;

    const offscreen = document.createElement('canvas');
    offscreen.width = targetWidthDots;
    offscreen.height = targetHeightDots;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) return new Uint8Array();

    // 1. Solid Pure White Background (#FFFFFF)
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidthDots, targetHeightDots);
    ctx.drawImage(canvas, 0, 0, targetWidthDots, targetHeightDots);

    const imgData = ctx.getImageData(0, 0, targetWidthDots, targetHeightDots);
    const data = imgData.data;

    const bitmapData = new Uint8Array(totalBytes);
    let byteIdx = 0;

    for (let y = 0; y < targetHeightDots; y++) {
      for (let xByte = 0; xByte < widthBytes; xByte++) {
        let byteVal = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = xByte * 8 + bit;
          if (x < targetWidthDots) {
            const pixelIdx = (y * targetWidthDots + x) * 4;
            const r = data[pixelIdx];
            const g = data[pixelIdx + 1];
            const b = data[pixelIdx + 2];
            const a = data[pixelIdx + 3];

            // Invert bit logic:
            // WHITE pixels ((r+g+b)/3 >= threshold or transparent) produce unheated bits
            // DARK pixels ((r+g+b)/3 < threshold) produce heated bits (black dots)
            const lum = (r + g + b) / 3;
            const isDark = a > 120 && lum < darknessThreshold;
            if (isDark) {
              byteVal |= (1 << (7 - bit));
            }
          }
        }
        // Bitwise Inversion: In TSPL BITMAP mode, 0 is burn (heated black dot) and 1 is unheated (white paper).
        const finalByte = invertPolarity ? (byteVal ^ 0xFF) : byteVal;
        bitmapData[byteIdx++] = finalByte & 0xFF;
      }
    }

    const enc = new TextEncoder();
    const cmdHeader = enc.encode(
      `SIZE ${widthMm} mm, ${heightMm} mm\r\n` +
      `GAP 2 mm, 0 mm\r\n` +
      `DIRECTION 1,0\r\n` +
      `REFERENCE 0,0\r\n` +
      `CLS\r\n` +
      `BITMAP 0,0,${widthBytes},${targetHeightDots},0,`
    );
    const cmdFooter = enc.encode(`\r\nPRINT ${copies},1\r\n`);

    const result = new Uint8Array(cmdHeader.length + bitmapData.length + cmdFooter.length);
    result.set(cmdHeader, 0);
    result.set(bitmapData, cmdHeader.length);
    result.set(cmdFooter, cmdHeader.length + bitmapData.length);

    return result;
  }

  // Native TSPL Label Command Generator for 50mm x 25mm stickers
  generateTsplCommandString(options: {
    storeName?: string;
    itemName?: string;
    barcodeValue?: string;
    barcodeType?: 'CODE128' | 'EAN13' | 'QR';
    mrp?: number;
    salePrice?: number;
    pricePrefix?: string;
    widthMm?: number;
    heightMm?: number;
    copies?: number;
    density?: number;
    speed?: number;
    showStoreName?: boolean;
    showItemName?: boolean;
    showPrice?: boolean;
    showBarcode?: boolean;
    direction?: '0,0' | '1,0';
    alignment?: 'left' | 'center' | 'right';
    shopX?: number;
    shopY?: number;
    shopFont?: '1' | '2' | '3' | '4';
    barcodeX?: number;
    barcodeY?: number;
    barcodeHeight?: number;
    barcodeRatio?: '2:3' | '1:2' | '2:2';
    mrpX?: number;
    mrpY?: number;
    priceX?: number;
    priceY?: number;
    priceFont?: '1' | '2' | '3' | '4';
  }): string {
    const {
      storeName = '',
      itemName = '',
      barcodeValue = '1001',
      barcodeType = 'CODE128',
      mrp,
      salePrice = 0,
      pricePrefix = 'MRP: Rs. ',
      widthMm = 50,
      heightMm = 25,
      copies = 1,
      density = 12,
      speed = 2,
      showStoreName = true,
      showItemName = false,
      showPrice = true,
      showBarcode = true,
      direction = '0,0',
      alignment = 'center',
      shopX,
      shopY = 20,
      shopFont = '3',
      barcodeX,
      barcodeY = 52,
      barcodeHeight = 40,
      barcodeRatio = '2:3',
      mrpX,
      mrpY,
      priceX,
      priceY = 142,
      priceFont = '3',
    } = options;

    const safeNum = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val) ? val : fallback;

    const safeWidthMm = Math.max(15, safeNum(widthMm, 50));
    const safeHeightMm = Math.max(15, safeNum(heightMm, 25));
    const safeDensity = Math.max(1, Math.min(15, Math.round(safeNum(density, 12))));
    const safeSpeed = Math.max(1, Math.min(5, Math.round(safeNum(speed, 2))));

    // 203 DPI = 8 dots/mm (50mm = 400 dots, 25mm = 200 dots)
    const labelWidthDots = Math.round(safeWidthMm * 8);

    // Accurate 203 DPI TSPL bitmap font cell widths (Font 1: 8x12, Font 2: 12x20, Font 3: 16x24, Font 4: 24x32)
    const getFontCharWidth = (f: string) => {
      if (f === '1') return 8;
      if (f === '2') return 12;
      if (f === '4') return 24;
      return 16;
    };

    const fitFontForText = (text: string, preferredFont: '1' | '2' | '3' | '4'): '1' | '2' | '3' | '4' => {
      const maxTextDots = labelWidthDots - 16;
      const order: ('4' | '3' | '2' | '1')[] = ['4', '3', '2', '1'];
      const startIdx = Math.max(0, order.indexOf(preferredFont));
      for (let idx = startIdx; idx < order.length; idx++) {
        const candidate = order[idx];
        if (text.length * getFontCharWidth(candidate) <= maxTextDots) {
          return candidate;
        }
      }
      return '1';
    };

    const calcAlignedX = (textLen: number, charW: number, align: 'left' | 'center' | 'right') => {
      const textWidth = textLen * charW;
      if (align === 'left') return 12;
      if (align === 'right') return Math.max(8, labelWidthDots - 12 - textWidth);
      return Math.max(8, Math.round((labelWidthDots - textWidth) / 2));
    };

    let elements = '';

    // ==========================================
    // 1. LINE 1 (TOP): SHOP NAME
    // ==========================================
    const cleanStore = (storeName || itemName || 'MY SHOP').trim().replace(/["\r\n]/g, '');
    if ((showStoreName && cleanStore) || (!showStoreName && showItemName && itemName)) {
      const line1Text = (showStoreName && cleanStore ? cleanStore : (itemName || '')).trim().replace(/["\r\n]/g, '');
      const activeShopFont = shopFont || '3';
      const charW1 = getFontCharWidth(activeShopFont);
      const autoX1 = calcAlignedX(line1Text.length, charW1, alignment);
      const x1 =
        shopX !== undefined && Number.isFinite(shopX)
          ? Math.max(4, Math.round(shopX))
          : autoX1;
      const y1 = Math.max(4, Math.round(safeNum(shopY, 20)));

      elements += `TEXT ${x1}, ${y1}, "${activeShopFont}", 0, 1, 1, "${line1Text}"\r\n`;
    }

    // ==========================================
    // 2. LINE 2 (MIDDLE): BARCODE (human_readable = 1 so numbers print cleanly below barcode)
    // ==========================================
    if (showBarcode !== false) {
      const cleanCode = (barcodeValue || '1001').trim().replace(/["\r\n]/g, '');
      const bY = Math.max(0, Math.round(safeNum(barcodeY, 52)));
      const bHeight = Math.max(20, Math.min(120, Math.round(safeNum(barcodeHeight, 40))));

      if (barcodeType === 'QR') {
        const qrWidthDots = 100;
        const qrX =
          barcodeX !== undefined && Number.isFinite(barcodeX)
            ? Math.max(4, Math.round(barcodeX))
            : calcAlignedX(1, qrWidthDots, alignment);
        elements += `QRCODE ${qrX}, ${bY}, L, 4, A, 0, "${cleanCode}"\r\n`;
      } else if (barcodeType === 'EAN13' && /^\d{12,13}$/.test(cleanCode.replace(/\D/g, ''))) {
        const digitsOnly = cleanCode.replace(/\D/g, '');
        let ean13Code = digitsOnly;
        if (ean13Code.length === 12) {
          let sum = 0;
          for (let i = 0; i < 12; i++) {
            sum += parseInt(ean13Code[i], 10) * (i % 2 === 0 ? 1 : 3);
          }
          ean13Code += String((10 - (sum % 10)) % 10);
        } else if (ean13Code.length === 13) {
          let sum = 0;
          for (let i = 0; i < 12; i++) {
            sum += parseInt(ean13Code[i], 10) * (i % 2 === 0 ? 1 : 3);
          }
          ean13Code = ean13Code.slice(0, 12) + String((10 - (sum % 10)) % 10);
        }
        const narrow = barcodeRatio === '1:2' ? 1 : 2;
        const wide = barcodeRatio === '1:2' ? 2 : barcodeRatio === '2:2' ? 2 : 3;
        const estBarcodeWidth = 95 * narrow;
        const bX =
          barcodeX !== undefined && Number.isFinite(barcodeX)
            ? Math.max(4, Math.round(barcodeX))
            : alignment === 'left'
            ? 12
            : alignment === 'right'
            ? Math.max(8, labelWidthDots - 12 - estBarcodeWidth)
            : Math.max(8, Math.round((labelWidthDots - estBarcodeWidth) / 2));

        elements += `BARCODE ${bX}, ${bY}, "EAN13", ${bHeight}, 1, 0, ${narrow}, ${wide}, "${ean13Code}"\r\n`;
      } else {
        const narrow = barcodeRatio === '1:2' ? 1 : 2;
        const wide = barcodeRatio === '1:2' ? 2 : barcodeRatio === '2:2' ? 2 : 3;
        const isPureNumericEven = /^\d+$/.test(cleanCode) && cleanCode.length >= 4;
        const dataSymbols = isPureNumericEven ? Math.ceil(cleanCode.length / 2) : cleanCode.length;
        const totalModules = (dataSymbols + 3) * 11 + 2;
        const estBarcodeWidth = totalModules * narrow;
        const bX =
          barcodeX !== undefined && Number.isFinite(barcodeX)
            ? Math.max(4, Math.round(barcodeX))
            : alignment === 'left'
            ? 12
            : alignment === 'right'
            ? Math.max(8, labelWidthDots - 12 - estBarcodeWidth)
            : Math.max(8, Math.round((labelWidthDots - estBarcodeWidth) / 2));

        elements += `BARCODE ${bX}, ${bY}, "128", ${bHeight}, 1, 0, ${narrow}, ${wide}, "${cleanCode}"\r\n`;
      }
    }

    // ==========================================
    // 3. LINE 3 (BOTTOM): MRP / PRICE
    // ==========================================
    if (showPrice) {
      const activePrice = mrp || salePrice || 0;
      const normalizedPrefix = pricePrefix ? (pricePrefix.endsWith(' ') ? pricePrefix : `${pricePrefix} `) : 'MRP: Rs. ';
      const priceText = `${normalizedPrefix}${activePrice}`.trim().replace(/["\r\n]/g, '');
      const fittedPriceFont = fitFontForText(priceText, priceFont);
      const charW3 = getFontCharWidth(fittedPriceFont);
      const resolvedMrpX = mrpX !== undefined ? mrpX : priceX;
      const resolvedMrpY = mrpY !== undefined ? mrpY : priceY;
      const pX =
        resolvedMrpX !== undefined && Number.isFinite(resolvedMrpX)
          ? Math.max(6, Math.round(resolvedMrpX))
          : calcAlignedX(priceText.length, charW3, alignment);
      const pY = Math.max(0, Math.round(safeNum(resolvedMrpY, 142)));

      elements += `TEXT ${pX}, ${pY}, "${fittedPriceFont}", 0, 1, 1, "${priceText}"\r\n`;
    }

    const safeCopies = Math.max(1, Math.round(safeNum(copies, 1)));
    return (
      `SIZE ${safeWidthMm} mm, ${safeHeightMm} mm\r\n` +
      `GAP 2 mm, 0 mm\r\n` +
      `DIRECTION ${direction}\r\n` +
      `SPEED ${safeSpeed}\r\n` +
      `DENSITY ${safeDensity}\r\n` +
      `CLS\r\n` +
      elements +
      `PRINT ${safeCopies},1\r\n`
    );
  }

  // Print label using native TSPL commands directly via Bluetooth
  async printNativeTsplLabelViaBluetooth(options: Parameters<ThermalPrinterService['generateTsplCommandString']>[0]): Promise<{
    success: boolean;
    message: string;
    deviceName?: string;
  }> {
    const tsplCmd = this.generateTsplCommandString(options);
    return this.printNativeTsplViaBluetooth(tsplCmd);
  }

  // Send native TSPL text commands directly over Bluetooth GATT stream
  async printNativeTsplViaBluetooth(
    tsplString: string
  ): Promise<{ success: boolean; message: string; deviceName?: string }> {
    if (!this.isConnected || !this.characteristic || !this.bluetoothDevice?.gatt?.connected) {
      const reconnected = await this.autoReconnect();
      if (!reconnected || !this.characteristic) {
        return {
          success: false,
          message: 'Bluetooth thermal printer is not connected. Please pair or connect your printer.',
        };
      }
    }
    try {
      const enc = new TextEncoder();
      const bytes = enc.encode(tsplString);
      await this.writeRawChunks(bytes);
      return {
        success: true,
        deviceName: this.bluetoothDevice?.name || 'Bluetooth Label Printer',
        message: 'Native TSPL command sent to printer successfully!',
      };
    } catch (e: any) {
      return {
        success: false,
        message: e?.message || 'Failed to stream TSPL command',
      };
    }
  }

  // Direct Bluetooth Thermal Print for Barcode & Price Tag Sticker (ESC/POS & TSPL)
  async printLabelBitmapViaBluetooth(
    canvas: HTMLCanvasElement,
    copies: number = 1,
    paperWidth: '50mm_label' | '58mm' | '80mm' = '50mm_label',
    darknessThreshold: number = 165,
    protocol: 'escpos' | 'tspl' = 'escpos',
    widthMm: number = 50,
    heightMm: number = 25,
    invertPolarity: boolean = true
  ): Promise<{ success: boolean; message: string; deviceName?: string }> {
    if (!this.isConnected || !this.characteristic || !this.bluetoothDevice?.gatt?.connected) {
      const reconnected = await this.autoReconnect();
      if (!reconnected || !this.characteristic) {
        return {
          success: false,
          message: 'Bluetooth thermal printer is not connected. Please pair or connect your printer.',
        };
      }
    }

    try {
      const safeCopies = Math.max(1, Math.min(Math.round(copies || 1), 500));

      // TSPL Protocol for dedicated label printers (Xprinter, Rongta, etc.)
      if (protocol === 'tspl') {
        const tsplBytes = this.convertCanvasToTsplBinary(
          canvas,
          widthMm,
          heightMm,
          safeCopies,
          darknessThreshold,
          invertPolarity
        );
        if (!tsplBytes || tsplBytes.length === 0) {
          return { success: false, message: 'Failed to generate TSPL label commands' };
        }
        await this.writeRawChunks(tsplBytes);
        return {
          success: true,
          deviceName: this.bluetoothDevice?.name || 'Bluetooth Label Printer',
          message: `${safeCopies} barcode label(s) printed via TSPL Bluetooth!`,
        };
      }

      // ESC/POS Raster Mode (Universal thermal printer support)
      const isLabel = paperWidth === '50mm_label';
      const printerWidthDots = paperWidth === '80mm' ? 576 : 384;
      const rasterBytes = this.convertCanvasToEscPosRaster(
        canvas,
        printerWidthDots,
        darknessThreshold,
        isLabel,
        invertPolarity
      );

      if (!rasterBytes || rasterBytes.length === 0) {
        return { success: false, message: 'Failed to generate barcode raster image' };
      }

      for (let c = 0; c < safeCopies; c++) {
        await this.writeRawChunks(rasterBytes);
        if (c < safeCopies - 1) {
          // Swift 60ms inter-label pacing
          await new Promise((r) => setTimeout(r, 60));
        }
      }

      return {
        success: true,
        deviceName: this.bluetoothDevice?.name || 'Bluetooth Thermal Printer',
        message: `${safeCopies} barcode label(s) printed directly via Bluetooth!`,
      };
    } catch (err: any) {
      console.error('Bluetooth label print failed:', err);
      this.isConnected = false;
      this.characteristic = null;
      this.notifyStatus();
      return {
        success: false,
        message: `Bluetooth print failed: ${err?.message || 'Check printer connection'}`,
      };
    }
  }

  // Send raw barcode sticker image to RawBT App via Android Intent
  printLabelViaRawBT(
    canvas: HTMLCanvasElement,
    copies: number = 1,
    paperWidth: '50mm_label' | '58mm' | '80mm' = '50mm_label',
    invertPolarity: boolean = true
  ): void {
    try {
      const isLabel = paperWidth === '50mm_label';
      const printerWidthDots = paperWidth === '80mm' ? 576 : 384;
      const rasterBytes = this.convertCanvasToEscPosRaster(
        canvas,
        printerWidthDots,
        165,
        isLabel,
        invertPolarity
      );
      const safeCopies = Math.max(1, Math.min(Math.round(copies || 1), 500));

      let allBytes: Uint8Array;
      if (safeCopies === 1) {
        allBytes = rasterBytes;
      } else {
        allBytes = new Uint8Array(rasterBytes.length * safeCopies);
        for (let i = 0; i < safeCopies; i++) {
          allBytes.set(rasterBytes, i * rasterBytes.length);
        }
      }

      let binary = '';
      const len = allBytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(allBytes[i]);
      }
      const base64Data = btoa(binary);
      const playStoreFallback = encodeURIComponent(
        'https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter'
      );
      const intentUrl = `intent:base64,${base64Data}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;S.browser_fallback_url=${playStoreFallback};end;`;
      window.location.href = intentUrl;
    } catch (e) {
      console.error('RawBT label print failed:', e);
    }
  }

  // Quick Test Print to verify Bluetooth connection
  async printTestReceipt(
    settings: ThermalPrinterSettings
  ): Promise<{ success: boolean; message: string }> {
    if (!this.isConnected || !this.characteristic) {
      await this.autoReconnect();
    }

    if (!this.isConnected || !this.characteristic) {
      return {
        success: false,
        message: 'Printer not connected. Please tap "Connect Printer" first.',
      };
    }

    const width = settings.paperWidth === '80mm' ? 48 : 32;
    const divider = '-'.repeat(width);
    const doubleDiv = '='.repeat(width);

    const padCenter = (str: string) => {
      const len = str.length;
      if (len >= width) return str.slice(0, width);
      const left = Math.floor((width - len) / 2);
      return ' '.repeat(left) + str;
    };

    const text = [
      doubleDiv,
      padCenter('BLUETOOTH PRINTER TEST'),
      padCenter('STATUS: CONNECTED & READY'),
      padCenter(settings.storeName.toUpperCase()),
      divider,
      padCenter(`Roll: ${settings.paperWidth} | BLE ESC/POS Direct`),
      padCenter(
        `${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
      ),
      doubleDiv,
      padCenter('Direct Web Bluetooth OK!'),
      '\n\n\n',
    ].join('\n');

    try {
      const commands: number[] = [
        0x0d, 0x0a, 0x1b, 0x0a,
        0x1b, 0x40, 0x1b, 0x40,
        0x1b, 0x74, 0x00,
        0x1c, 0x2e,
        0x1b, 0x21, 0x00,
        0x1b, 0x4d, 0x00,
        0x1d, 0x21, 0x00,
        0x1b, 0x20, 0x00,
        0x1b, 0x61, 0x00,
        0x1d, 0x50, 0x00, 0x00,
        0x1d, 0x4c, 0x00, 0x00,
        ...(settings.paperWidth === '80mm' ? [0x1d, 0x57, 0x40, 0x02] : [0x1d, 0x57, 0x80, 0x01]),
      ];
      for (let i = 0; i < text.length; i++) {
        const charCode = text.charCodeAt(i);
        if (charCode < 128) {
          commands.push(charCode);
        }
      }
      commands.push(0x0a, 0x0a, 0x0a);
      commands.push(0x1d, 0x56, 0x41, 0x10); // Cut
      const data = new Uint8Array(commands);
      await this.writeRawChunks(data);

      return {
        success: true,
        message: 'Test slip printed directly via Bluetooth!',
      };
    } catch (e: any) {
      console.warn('Bluetooth test print write error:', e);
      return {
        success: false,
        message: `Failed to stream test slip: ${e?.message || 'Error'}`,
      };
    }
  }

  // Standard A4 / Sheet Tax Invoice Print (Matching user uploaded clear bill)
  printTaxInvoiceElement(invoiceElement: HTMLElement, bill: BillInvoice) {
    let thermalRoot = document.getElementById('thermal-print-root');
    if (thermalRoot) {
      thermalRoot.classList.remove('active-print');
    }

    let invoiceRoot = document.getElementById('invoice-print-root');
    if (!invoiceRoot) {
      invoiceRoot = document.createElement('div');
      invoiceRoot.id = 'invoice-print-root';
      document.body.appendChild(invoiceRoot);
    }

    // Clone the exact rendered tax invoice element
    invoiceRoot.innerHTML = '';
    const clone = invoiceElement.cloneNode(true) as HTMLElement;
    invoiceRoot.appendChild(clone);
    invoiceRoot.classList.add('active-print');

    const originalTitle = document.title;
    const formattedDate = bill.date.replace(/[\/\s:]/g, '-');
    document.title = `Sale_${bill.invoiceNo}_${formattedDate}`;

    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = originalTitle;
        if (invoiceRoot) {
          invoiceRoot.classList.remove('active-print');
          invoiceRoot.innerHTML = '';
        }
      }, 1000);
    }, 60);
  }

  // Browser Print Dialog for Thermal Roll (58mm / 80mm)
  printViaBrowser(bill: BillInvoice, settings: ThermalPrinterSettings) {
    let invoiceRoot = document.getElementById('invoice-print-root');
    if (invoiceRoot) {
      invoiceRoot.classList.remove('active-print');
    }

    const formatted = this.generateReceiptText(bill, settings);

    let root = document.getElementById('thermal-print-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'thermal-print-root';
      document.body.appendChild(root);
    }

    const paperClass = settings.paperWidth === '80mm' ? 'thermal-paper-80mm' : 'thermal-paper-58mm';
    root.innerHTML = `<div class="${paperClass} receipt-mono">${formatted}</div>`;
    root.classList.add('active-print');

    const originalTitle = document.title;
    document.title = `Invoice-${bill.invoiceNo}`;

    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = originalTitle;
        if (root) {
          root.classList.remove('active-print');
        }
      }, 1000);
    }, 60);
  }

  // Print Cashier Shift Handover Slip (Vishal Mega Mart / Supermarket X-Report & Z-Report)
  async printShiftHandoverSlip(
    summary: {
      cashierName: string;
      operatorCode: string;
      counterName?: string;
      date: string;
      time: string;
      totalBills: number;
      cashTotal: number;
      upiTotal: number;
      cardTotal?: number;
      dueTotal: number;
      returnsTotal?: number;
      openingCash?: number;
      expectedCashInDrawer?: number;
      actualCashCounted?: number;
      variance?: number;
      reportType?: 'X-REPORT (MID SHIFT)' | 'Z-REPORT (SHIFT CLOSE)';
      grandTotal: number;
    },
    settings: ThermalPrinterSettings
  ): Promise<{ success: boolean; message: string }> {
    const width = settings.paperWidth === '80mm' ? 48 : 32;
    const divider = '-'.repeat(width);
    const doubleDiv = '='.repeat(width);
    const padCenter = (str: string) => {
      if (str.length >= width) return str.slice(0, width);
      const left = Math.floor((width - str.length) / 2);
      return ' '.repeat(left) + str;
    };
    const padBetween = (left: string, right: string) => {
      const space = width - left.length - right.length;
      if (space <= 0) return `${left} ${right}`.slice(0, width);
      return left + ' '.repeat(space) + right;
    };

    const storeName = (settings.storeName || 'POS STORE').replace(/[^\x20-\x7E]/g, '').trim().toUpperCase() || 'POS STORE';
    const sym = settings.hideCurrencySymbol ? '' : 'Rs. ';

    const lines: string[] = [
      doubleDiv,
      padCenter(summary.reportType ? `*** ${summary.reportType} ***` : '*** CASHIER SHIFT REPORT ***'),
      padCenter(storeName),
      doubleDiv,
      padBetween('COUNTER:', summary.counterName || settings.counterNumber || 'COUNTER 01'),
      padBetween('OPERATOR:', `${summary.cashierName} (${summary.operatorCode})`.slice(0, width - 10)),
      padBetween('DATE & TIME:', `${summary.date} ${summary.time}`),
      divider,
      padBetween('TOTAL INVOICES:', String(summary.totalBills)),
      ...(summary.openingCash !== undefined
        ? [padBetween('OPENING FLOAT:', `${sym}${summary.openingCash.toFixed(2)}`)]
        : []),
      padBetween('CASH COLLECTION:', `${sym}${summary.cashTotal.toFixed(2)}`),
      padBetween('UPI / DIGITAL:', `${sym}${summary.upiTotal.toFixed(2)}`),
      ...(summary.cardTotal && summary.cardTotal > 0
        ? [padBetween('CARD SALES:', `${sym}${summary.cardTotal.toFixed(2)}`)]
        : []),
      padBetween('DUE / CREDIT:', `${sym}${summary.dueTotal.toFixed(2)}`),
      ...(summary.returnsTotal && summary.returnsTotal > 0
        ? [padBetween('RETURNS / REFUNDS:', `-${sym}${summary.returnsTotal.toFixed(2)}`)]
        : []),
      doubleDiv,
      padBetween('GROSS SALES:', `${sym}${summary.grandTotal.toFixed(2)}`),
      ...(summary.expectedCashInDrawer !== undefined
        ? [padBetween('EXPECTED DRAWER:', `${sym}${summary.expectedCashInDrawer.toFixed(2)}`)]
        : []),
      ...(summary.actualCashCounted !== undefined
        ? [padBetween('COUNTED CASH:', `${sym}${summary.actualCashCounted.toFixed(2)}`)]
        : []),
      ...(summary.variance !== undefined
        ? [
            padBetween(
              'OVER / SHORT:',
              `${summary.variance >= 0 ? '+' : '-'}${sym}${Math.abs(summary.variance).toFixed(2)}`
            ),
          ]
        : []),
      doubleDiv,
      '\n',
      padBetween('CASHIER SIGN:', 'MANAGER SIGN:'),
      '\n\n',
      divider,
      padCenter('(Handover verified & accepted)'),
      divider,
      '\n\n\n',
    ];

    const slipText = lines.join('\n');

    // 1. Try Bluetooth print if connected
    if (this.isConnected && this.characteristic) {
      try {
        const commands: number[] = [
          0x0d, 0x0a, 0x1b, 0x0a,
          0x1b, 0x40, 0x1b, 0x40,
          0x1b, 0x74, 0x00,
          0x1c, 0x2e,
          0x1b, 0x21, 0x00,
          0x1b, 0x4d, 0x00,
          0x1d, 0x21, 0x00,
          0x1b, 0x20, 0x00,
          0x1b, 0x61, 0x00,
          0x1d, 0x50, 0x00, 0x00,
          0x1d, 0x4c, 0x00, 0x00,
          ...(settings.paperWidth === '80mm' ? [0x1d, 0x57, 0x40, 0x02] : [0x1d, 0x57, 0x80, 0x01]),
        ];
        for (let i = 0; i < slipText.length; i++) {
          const charCode = slipText.charCodeAt(i);
          if (charCode < 128) commands.push(charCode);
        }
        commands.push(0x0a, 0x0a, 0x0a, 0x0a, 0x0a);
        commands.push(0x1d, 0x56, 0x41, 0x10); // Cut
        await this.writeRawChunks(new Uint8Array(commands));
        return { success: true, message: 'Shift slip printed directly to thermal printer!' };
      } catch (err: any) {
        console.warn('Bluetooth shift slip print error, falling back to browser print:', err);
      }
    }

    // 2. Browser print fallback
    let root = document.getElementById('thermal-print-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'thermal-print-root';
      document.body.appendChild(root);
    }
    const paperClass = settings.paperWidth === '80mm' ? 'thermal-paper-80mm' : 'thermal-paper-58mm';
    root.innerHTML = `<div class="${paperClass} receipt-mono">${slipText}</div>`;
    root.classList.add('active-print');
    window.print();
    setTimeout(() => {
      if (root) root.classList.remove('active-print');
    }, 1000);

    return { success: true, message: 'Shift slip sent to printer!' };
  }
}

export const thermalPrinterService = new ThermalPrinterService();

