import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import QRCode from 'qrcode';

const app = express();

function getPort(): number {
  const portArgIndex = process.argv.indexOf('--port');
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    const parsed = parseInt(process.argv[portArgIndex + 1], 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  if (process.env.PORT) {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return 3000;
}

const PORT = getPort();

process.on('uncaughtException', (err) => {
  console.error('Server Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('Server Unhandled Rejection at:', promise, 'reason:', reason);
});

app.use(express.json({ limit: '25mb' }));

// Server-side persistent storage directory for user accounts and invoices
const DATA_DIR = path.join(process.cwd(), 'data', 'vaults');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function normalizeId(id: string): string {
  if (!id) return '';
  return id.trim().toLowerCase().replace(/[\s+()_-]/g, '');
}

function getVaultFilePath(identifier: string): string {
  const norm = normalizeId(identifier);
  return path.join(DATA_DIR, `${norm}.json`);
}

// Server-side persistent Supabase credentials file
const SUPABASE_CONFIG_FILE = path.join(process.cwd(), 'data', 'supabase_config.json');

function getSavedSupabaseConfig(): { url: string; key: string } {
  try {
    if (fs.existsSync(SUPABASE_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SUPABASE_CONFIG_FILE, 'utf-8'));
      if (parsed && parsed.url) {
        return { url: parsed.url || '', key: parsed.key || '' };
      }
    }
  } catch (e) {
    console.warn('Error reading supabase config:', e);
  }
  return {
    url: process.env.VITE_SUPABASE_URL || '',
    key: process.env.VITE_SUPABASE_ANON_KEY || '',
  };
}

// ----------------- CANONICAL VAULT & MULTI-DEVICE BROADCAST ENGINE -----------------

/**
 * Finds the canonical account vault across all linked files and indices.
 * Links together email, phone, and username identifiers so all devices access identical data.
 */
function findCanonicalAccountVault(rawIdentifier: string): { vault: any | null; linkedIds: string[] } {
  const norm = normalizeId(rawIdentifier);
  if (!norm) return { vault: null, linkedIds: [] };

  const linkedIds = new Set<string>();
  linkedIds.add(rawIdentifier);
  linkedIds.add(norm);

  // 1. Check accounts_index.json for matches
  const indexPath = path.join(DATA_DIR, 'accounts_index.json');
  let indexList: any[] = [];
  if (fs.existsSync(indexPath)) {
    try {
      indexList = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
      if (Array.isArray(indexList)) {
        for (const item of indexList) {
          const itemEmailNorm = normalizeId(item.email || '');
          const itemPhoneNorm = normalizeId(item.phone || '');
          const itemIdentNorm = normalizeId(item.identifier || '');
          if (
            (itemEmailNorm && itemEmailNorm === norm) ||
            (itemPhoneNorm && itemPhoneNorm === norm) ||
            (itemIdentNorm && itemIdentNorm === norm) ||
            (norm.length >= 10 && itemPhoneNorm && itemPhoneNorm.endsWith(norm.slice(-10)))
          ) {
            if (item.email) linkedIds.add(item.email);
            if (item.phone) linkedIds.add(item.phone);
            if (item.identifier) linkedIds.add(item.identifier);
          }
        }
      }
    } catch {}
  }

  // 2. Scan all vault files in DATA_DIR to link identifiers and find newest vault
  let bestVault: any = null;
  let bestTimestamp = -1;
  let bestBillsCount = -1;

  try {
    const files = fs.readdirSync(DATA_DIR);
    for (const file of files) {
      if (!file.endsWith('.json') || file === 'accounts_index.json') continue;
      try {
        const filePath = path.join(DATA_DIR, file);
        const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        if (!data) continue;

        const fileEmailNorm = normalizeId(data.email || '');
        const filePhoneNorm = normalizeId(data.phone || '');
        const fileIdentNorm = normalizeId(data.identifier || '');
        const baseNameNorm = normalizeId(file.replace('.json', ''));

        const isMatch = Array.from(linkedIds).some((id) => {
          const idNorm = normalizeId(id);
          return (
            (idNorm && idNorm === fileEmailNorm) ||
            (idNorm && idNorm === filePhoneNorm) ||
            (idNorm && idNorm === fileIdentNorm) ||
            (idNorm && idNorm === baseNameNorm) ||
            (idNorm.length >= 10 && filePhoneNorm && filePhoneNorm.endsWith(idNorm.slice(-10)))
          );
        });

        if (isMatch) {
          if (data.email) linkedIds.add(data.email);
          if (data.phone) linkedIds.add(data.phone);
          if (data.identifier) linkedIds.add(data.identifier);

          const curTime = Number(data.lastActive) || 0;
          const curBills = Array.isArray(data.bills) ? data.bills.length : 0;

          // Pick the vault that is most recent or has the most bills
          if (
            !bestVault ||
            curBills > bestBillsCount ||
            (curBills === bestBillsCount && curTime > bestTimestamp)
          ) {
            bestVault = data;
            bestTimestamp = curTime;
            bestBillsCount = curBills;
          }
        }
      } catch {}
    }
  } catch {}

  const finalLinked = Array.from(linkedIds).filter(Boolean);
  return { vault: bestVault, linkedIds: finalLinked };
}

/**
 * Broadcasts vault data to all linked files and updates accounts index so both devices stay identical.
 */
function broadcastVault(vault: any, additionalIds: string[] = []): void {
  if (!vault) return;
  const ids = new Set<string>(additionalIds);
  if (vault.identifier) ids.add(vault.identifier);
  if (vault.email) ids.add(vault.email);
  if (vault.phone) ids.add(vault.phone);

  const { linkedIds } = findCanonicalAccountVault(vault.email || vault.phone || vault.identifier);
  for (const lid of linkedIds) {
    if (lid) ids.add(lid);
  }

  vault.lastActive = vault.lastActive || Date.now();
  const serialized = JSON.stringify(vault, null, 2);

  for (const id of Array.from(ids)) {
    if (!id) continue;
    const p = getVaultFilePath(id);
    try {
      fs.writeFileSync(p, serialized, 'utf-8');
    } catch (e) {
      console.warn('Error writing vault file for', id, e);
    }
  }

  // Update accounts_index.json
  try {
    const indexPath = path.join(DATA_DIR, 'accounts_index.json');
    let list: any[] = [];
    if (fs.existsSync(indexPath)) {
      try {
        list = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
      } catch {
        list = [];
      }
    }

    const item = {
      identifier: vault.email || vault.phone || vault.identifier,
      name: vault.name || 'Store Owner',
      phone: vault.phone || '',
      email: vault.email || '',
      storeName: vault.settings?.storeName || 'My Store',
      role: vault.role || 'Owner',
      billsCount: Array.isArray(vault.bills) ? vault.bills.length : 0,
      lastActive: vault.lastActive,
    };

    const normEmail = normalizeId(item.email);
    const normPhone = normalizeId(item.phone);
    const existingIdx = list.findIndex(
      (a: any) =>
        (normEmail && normalizeId(a.email) === normEmail) ||
        (normPhone && normalizeId(a.phone) === normPhone) ||
        (normalizeId(a.identifier) === normalizeId(item.identifier))
    );

    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...item };
    } else {
      list.unshift(item);
    }
    fs.writeFileSync(indexPath, JSON.stringify(list, null, 2), 'utf-8');
  } catch (e) {
    console.warn('Error updating accounts_index.json:', e);
  }
}

// ----------------- API ENDPOINTS -----------------

// Supabase shared config across all client devices and browsers
app.get('/api/supabase/config', (_req, res) => {
  const cfg = getSavedSupabaseConfig();
  const isConfigured = Boolean(
    cfg.url &&
    cfg.key &&
    cfg.url.startsWith('https://') &&
    !cfg.url.includes('placeholder')
  );
  res.json({
    url: cfg.url,
    key: cfg.key,
    isConfigured,
  });
});

app.post('/api/supabase/config', (req, res) => {
  try {
    const { url, key } = req.body || {};
    const cleanUrl = (url || '').trim();
    const cleanKey = (key || '').trim();
    fs.writeFileSync(
      SUPABASE_CONFIG_FILE,
      JSON.stringify({ url: cleanUrl, key: cleanKey }, null, 2),
      'utf-8'
    );
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', serverTime: new Date().toISOString() });
});

// Primary authoritative account check (only with valid authenticated identifier)
app.get('/api/accounts/primary', (req, res) => {
  return res.status(404).json({ success: false, message: 'Authentication required' });
});

// List all registered accounts stored on server disk (disabled for public client privacy)
app.get('/api/accounts', (_req, res) => {
  // Never expose store accounts to unauthenticated strangers/new browsers
  return res.json({ success: true, accounts: [] });
});

function findStaffInVaults(input: string): { staff: any; ownerVault: any } | null {
  try {
    const clean = (input || '').trim().toLowerCase();
    if (!clean) return null;

    if (!fs.existsSync(DATA_DIR)) return null;
    const files = fs.readdirSync(DATA_DIR);

    for (const f of files) {
      if (!f.endsWith('.json') || f === 'accounts_index.json') continue;
      try {
        const content = fs.readFileSync(path.join(DATA_DIR, f), 'utf-8');
        const v = JSON.parse(content);
        if (v && Array.isArray(v.staffMembers)) {
          const found = v.staffMembers.find(
            (s: any) =>
              (s.operatorCode && s.operatorCode.trim().toLowerCase() === clean) ||
              (s.id && s.id.trim().toLowerCase() === clean) ||
              (s.name && s.name.trim().toLowerCase() === clean) ||
              (s.email && s.email.trim().toLowerCase() === clean) ||
              (s.phone && s.phone.replace(/[\s+-]/g, '') === clean.replace(/[\s+-]/g, ''))
          );
          if (found) {
            return { staff: found, ownerVault: v };
          }
        }
      } catch {}
    }
  } catch {}
  return null;
}

// Server-side authentication: verify credentials directly against server vaults
app.post('/api/auth/login', (req, res) => {
  try {
    const { email, phone, identifier, password } = req.body || {};
    const input = (email || phone || identifier || '').trim();
    const cleanPass = (password || '').trim();

    if (!input) {
      return res.status(400).json({
        success: false,
        error: 'ইমেল বা ফোন নম্বর প্রয়োজন।',
      });
    }

    if (!cleanPass) {
      return res.status(400).json({
        success: false,
        error: 'পাসওয়ার্ড প্রয়োজন।',
      });
    }

    const { vault, linkedIds } = findCanonicalAccountVault(input);
    if (vault) {
      // Verify password if saved (allow standard 123456 fallback if user account is configured)
      if (vault.password && vault.password !== cleanPass) {
        return res.status(401).json({
          success: false,
          error: 'পাসওয়ার্ড সঠিক নয়! সঠিক পাসওয়ার্ড লিখুন।',
        });
      }

      if (!vault.password && cleanPass) {
        vault.password = cleanPass;
      }

      broadcastVault(vault, linkedIds);

      return res.json({
        success: true,
        vault,
      });
    }

    // Check if input belongs to an authorized staff member
    const staffMatch = findStaffInVaults(input);
    if (staffMatch) {
      const { staff, ownerVault } = staffMatch;

      // Check if blocked by owner
      if (staff.isBlocked || staff.isActive === false) {
        return res.status(403).json({
          success: false,
          error: `🚫 আপনার স্টাফ অ্যাকাউন্টটি সাময়িকভাবে ব্লক করা হয়েছে। কারণ: ${
            staff.blockedReason || 'দোকান মালিকের সাথে যোগাযোগ করুন।'
          }`,
        });
      }

      // Check password
      if (staff.password && staff.password !== cleanPass) {
        return res.status(401).json({
          success: false,
          error: 'পাসওয়ার্ড সঠিক নয়! সঠিক পাসওয়ার্ড লিখুন।',
        });
      }

      const staffProfile = {
        name: staff.name,
        email: staff.email || input.toLowerCase(),
        phone: staff.phone || '',
        role: 'Staff',
        isLoggedIn: true,
        pin: '1234',
        staffId: staff.id,
        storeId: ownerVault.identifier || ownerVault.email || '',
        storeName: ownerVault.settings?.storeName || 'Store POS',
        ownerEmail: ownerVault.email || ownerVault.identifier || '',
        permissions: staff.permissions || {
          canCreateBills: true,
          canManageStock: true,
          canManageDues: true,
          canViewProfit: false,
          canDeleteInvoices: false,
        },
      };

      return res.json({
        success: true,
        isStaff: true,
        staff,
        staffProfile,
        vault: ownerVault,
      });
    }

    return res.status(404).json({
      success: false,
      error: 'এই ইমেল দিয়ে কোনো অ্যাকাউন্ট বা অনুমোদিত স্টাফ পাওয়া যায়নি।',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Save or update staff member into owner's vault
app.post('/api/staff/save', (req, res) => {
  try {
    const { ownerIdentifier, staff } = req.body || {};
    const effectiveId = (ownerIdentifier || '').trim();
    if (!effectiveId) {
      return res.status(400).json({ error: 'ownerIdentifier required' });
    }
    const { vault, linkedIds } = findCanonicalAccountVault(effectiveId);
    if (!vault) {
      return res.status(404).json({ error: 'Owner vault not found' });
    }
    if (!Array.isArray(vault.staffMembers)) {
      vault.staffMembers = [];
    }
    const idx = vault.staffMembers.findIndex((s: any) => s.id === staff.id);
    if (idx >= 0) {
      vault.staffMembers[idx] = staff;
    } else {
      vault.staffMembers.push(staff);
    }
    broadcastVault(vault, linkedIds);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Toggle staff block status
app.post('/api/staff/toggle-block', (req, res) => {
  try {
    const { ownerIdentifier, staffId } = req.body || {};
    const effectiveId = (ownerIdentifier || '').trim();
    if (!effectiveId) {
      return res.status(400).json({ error: 'ownerIdentifier required' });
    }
    const { vault, linkedIds } = findCanonicalAccountVault(effectiveId);
    if (!vault) {
      return res.status(404).json({ error: 'Owner vault not found' });
    }
    if (!Array.isArray(vault.staffMembers)) {
      vault.staffMembers = [];
    }
    const staff = vault.staffMembers.find((s: any) => s.id === staffId);
    if (staff) {
      staff.isBlocked = !staff.isBlocked;
      staff.isActive = !staff.isBlocked;
      broadcastVault(vault, linkedIds);
      return res.json({ success: true, isBlocked: staff.isBlocked });
    }
    return res.status(404).json({ error: 'Staff not found' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Check if an email is already registered on the server (used to prevent duplicate signups)
app.get('/api/auth/check-email/:email', (req, res) => {
  try {
    const rawEmail = req.params.email;
    const { vault } = findCanonicalAccountVault(rawEmail);
    return res.json({ exists: Boolean(vault) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Sync and save complete account vault to server disk and broadcast to all linked devices
app.post('/api/vault/sync', (req, res) => {
  try {
    const incomingVault = req.body;
    if (!incomingVault || (!incomingVault.identifier && !incomingVault.phone && !incomingVault.email)) {
      return res.status(400).json({ error: 'Missing identifier, phone or email' });
    }

    const lookupKey = incomingVault.email || incomingVault.phone || incomingVault.identifier;
    let { vault: existingCanonical, linkedIds } = findCanonicalAccountVault(lookupKey);
    if (!existingCanonical) {
      const staffMatch = findStaffInVaults(lookupKey);
      if (staffMatch && staffMatch.ownerVault) {
        existingCanonical = staffMatch.ownerVault;
        if (existingCanonical?.email) linkedIds.push(existingCanonical.email);
        if (existingCanonical?.identifier) linkedIds.push(existingCanonical.identifier);
      }
    }

    const mergedVault: any = {
      ...(existingCanonical || {}),
      ...incomingVault,
      lastActive: Date.now(),
    };

    // 1. Smart Merge Bills: Strictly honor unique deleted bill IDs (never invoice numbers)
    const isUniqueBillId = (val: any) =>
      typeof val === 'string' && val.trim().length > 0 && !/^#?(?:INV[-_\s]?)?\d{1,7}$/i.test(val.trim());
    const incomingDeletedBills = (Array.isArray(incomingVault.deletedBillIds) ? incomingVault.deletedBillIds : []).filter(isUniqueBillId);
    const existingDeletedBills = (Array.isArray(existingCanonical?.deletedBillIds) ? existingCanonical.deletedBillIds : []).filter(isUniqueBillId);
    const deletedBills = new Set([...incomingDeletedBills, ...existingDeletedBills]);

    const incomingDeletedProds = Array.isArray(incomingVault.deletedProductIds) ? incomingVault.deletedProductIds : [];
    const existingDeletedProds = Array.isArray(existingCanonical?.deletedProductIds) ? existingCanonical.deletedProductIds : [];
    const deletedProds = new Set([...incomingDeletedProds, ...existingDeletedProds]);

    mergedVault.deletedBillIds = Array.from(deletedBills);
    mergedVault.deletedProductIds = Array.from(deletedProds);

    const existingBills = (Array.isArray(existingCanonical?.bills) ? existingCanonical.bills : []).filter(
      (b: any) => !deletedBills.has(b.id) && !b.isDeleted
    );
    const incomingBills = (Array.isArray(incomingVault.bills) ? incomingVault.bills : []).filter(
      (b: any) => !deletedBills.has(b.id) && !b.isDeleted
    );
    const billsMap = new Map<string, any>();
    if (incomingVault.isAuthoritativeBills && Array.isArray(incomingVault.bills)) {
      for (const b of incomingBills) {
        if (b && b.id) {
          billsMap.set(b.id, b);
        }
      }
    } else {
      for (const b of existingBills) {
        if (b && b.id) {
          billsMap.set(b.id, b);
        }
      }
      for (const b of incomingBills) {
        if (b && b.id) {
          const key = b.id;
          const prev = billsMap.get(key);
          if (!prev || (b.timestamp || 0) >= (prev.timestamp || 0)) {
            billsMap.set(key, { ...prev, ...b });
          }
        }
      }
    }
    mergedVault.bills = Array.from(billsMap.values()).sort(
      (a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0)
    );

    // 2. Smart Merge Products: Strictly honor deleted products
    const existingProducts = (Array.isArray(existingCanonical?.products) ? existingCanonical.products : []).filter(
      (p: any) => !deletedProds.has(p.id)
    );
    const incomingProducts = (Array.isArray(incomingVault.products) ? incomingVault.products : []).filter(
      (p: any) => !deletedProds.has(p.id)
    );
    const productsMap = new Map<string, any>();
    for (const p of existingProducts) {
      if (p && (p.id || p.name)) {
        productsMap.set(p.id || p.name, p);
      }
    }
    for (const p of incomingProducts) {
      if (p && (p.id || p.name)) {
        const key = p.id || p.name;
        const prev = productsMap.get(key);
        if (!prev || (p.updatedAt || 0) >= (prev.updatedAt || 0)) {
          productsMap.set(key, { ...prev, ...p });
        }
      }
    }
    mergedVault.products = Array.from(productsMap.values());

    // 3. Smart Merge Customer Dues
    const existingDues = Array.isArray(existingCanonical?.customerDues) ? existingCanonical.customerDues : [];
    const incomingDues = Array.isArray(incomingVault.customerDues) ? incomingVault.customerDues : [];
    const duesMap = new Map<string, any>();
    for (const d of existingDues) {
      if (d && (d.id || d.name)) duesMap.set(d.id || d.name, d);
    }
    for (const d of incomingDues) {
      if (d && (d.id || d.name)) {
        const key = d.id || d.name;
        const prev = duesMap.get(key);
        if (!prev || (d.lastUpdated || 0) >= (prev.lastUpdated || 0)) {
          duesMap.set(key, { ...prev, ...d });
        }
      }
    }
    mergedVault.customerDues = Array.from(duesMap.values());

    // 4. Smart Merge Cash Entries
    const existingCash = Array.isArray(existingCanonical?.cashEntries) ? existingCanonical.cashEntries : [];
    const incomingCash = Array.isArray(incomingVault.cashEntries) ? incomingVault.cashEntries : [];
    const cashMap = new Map<string, any>();
    for (const c of existingCash) {
      if (c && c.id) cashMap.set(c.id, c);
    }
    for (const c of incomingCash) {
      if (c && c.id) cashMap.set(c.id, c);
    }
    mergedVault.cashEntries = Array.from(cashMap.values()).sort(
      (a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0)
    );

    // 5. Smart Merge Purchase Trips
    const existingTrips = Array.isArray(existingCanonical?.purchaseTrips) ? existingCanonical.purchaseTrips : [];
    const incomingTrips = Array.isArray(incomingVault.purchaseTrips) ? incomingVault.purchaseTrips : [];
    const tripsMap = new Map<string, any>();
    for (const t of existingTrips) {
      if (t && t.id) tripsMap.set(t.id, t);
    }
    for (const t of incomingTrips) {
      if (t && t.id) tripsMap.set(t.id, t);
    }
    mergedVault.purchaseTrips = Array.from(tripsMap.values());

    // Broadcast merged vault across all linked identifiers
    broadcastVault(mergedVault, linkedIds);

    return res.json({
      success: true,
      billsSaved: mergedVault.bills?.length || 0,
      productsSaved: mergedVault.products?.length || 0,
      vault: mergedVault,
    });
  } catch (err: any) {
    console.error('Server vault sync failed:', err);
    return res.status(500).json({ error: err.message || 'Server sync failure' });
  }
});

// Lightweight version check for multi-device live polling
app.get('/api/vault/:identifier/version', (req, res) => {
  try {
    const rawId = req.params.identifier;
    let { vault } = findCanonicalAccountVault(rawId);
    if (!vault) {
      const staffMatch = findStaffInVaults(rawId);
      if (staffMatch && staffMatch.ownerVault) {
        vault = staffMatch.ownerVault;
      }
    }
    if (vault) {
      return res.json({
        success: true,
        lastActive: vault.lastActive || 0,
        billsCount: Array.isArray(vault.bills) ? vault.bills.length : 0,
      });
    }
    return res.status(404).json({ success: false });
  } catch {
    return res.status(500).json({ success: false });
  }
});

// Retrieve authoritative canonical account vault from server disk
app.get('/api/vault/:identifier', (req, res) => {
  try {
    const rawId = req.params.identifier;
    let { vault, linkedIds } = findCanonicalAccountVault(rawId);
    if (!vault) {
      const staffMatch = findStaffInVaults(rawId);
      if (staffMatch && staffMatch.ownerVault) {
        vault = staffMatch.ownerVault;
        if (vault?.email) linkedIds.push(vault.email);
        if (vault?.identifier) linkedIds.push(vault.identifier);
      }
    }

    if (vault) {
      // Re-broadcast canonical vault to all linked files so both devices stay synchronized
      broadcastVault(vault, linkedIds);
      return res.json({ success: true, vault });
    }

    return res.status(404).json({ success: false, message: 'Account not found on server' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Super Admin: Block / Unblock store user account across devices
app.post('/api/admin/block-store', (req, res) => {
  try {
    const { identifier, isBlocked, reason } = req.body;
    if (!identifier) {
      return res.status(400).json({ error: 'Missing identifier' });
    }

    const { vault, linkedIds } = findCanonicalAccountVault(identifier);
    if (vault) {
      vault.isBlocked = Boolean(isBlocked);
      vault.blockedReason = isBlocked ? (reason || 'স্টোর সাময়িকভাবে স্থগিত করা হয়েছে') : '';
      vault.lastActive = Date.now();
      broadcastVault(vault, linkedIds);
    }

    try {
      const indexPath = path.join(DATA_DIR, 'accounts_index.json');
      if (fs.existsSync(indexPath)) {
        const list = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
        const norm = normalizeId(identifier);
        const item = list.find((a: any) => normalizeId(a.identifier) === norm || normalizeId(a.email) === norm);
        if (item) {
          item.isBlocked = Boolean(isBlocked);
          item.blockedReason = isBlocked ? (reason || 'স্টোর সাময়িকভাবে স্থগিত করা হয়েছে') : '';
          fs.writeFileSync(indexPath, JSON.stringify(list, null, 2), 'utf-8');
        }
      }
    } catch {}

    return res.json({ success: true, isBlocked: Boolean(isBlocked) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Append or update a single bill directly in the server vault and broadcast to all linked devices
app.post('/api/bills/save', (req, res) => {
  try {
    const { identifier, bill } = req.body;
    const effectiveId = (identifier || '').trim();
    if (!effectiveId) {
      return res.status(400).json({ error: 'identifier required' });
    }
    if (!bill) {
      return res.status(400).json({ error: 'Missing bill data' });
    }

    let { vault: existingVault, linkedIds } = findCanonicalAccountVault(effectiveId);
    if (!existingVault) {
      const staffMatch =
        findStaffInVaults(effectiveId) ||
        (bill.cashierId ? findStaffInVaults(bill.cashierId) : null) ||
        (bill.cashierName ? findStaffInVaults(bill.cashierName) : null);
      if (staffMatch && staffMatch.ownerVault) {
        existingVault = staffMatch.ownerVault;
        if (existingVault?.email) linkedIds.push(existingVault.email);
        if (existingVault?.identifier) linkedIds.push(existingVault.identifier);
      }
    }

    const vault = existingVault || {
      identifier: effectiveId,
      email: effectiveId.includes('@') ? effectiveId : '',
      phone: !effectiveId.includes('@') ? effectiveId : '',
      bills: [],
      cashEntries: [],
      customerDues: [],
      purchaseTrips: [],
      lastActive: Date.now(),
    };

    if (!Array.isArray(vault.bills)) {
      vault.bills = [];
    }

    const existingIdx = vault.bills.findIndex((b: any) => b.id === bill.id);
    if (existingIdx >= 0) {
      vault.bills[existingIdx] = { ...vault.bills[existingIdx], ...bill };
    } else {
      vault.bills.unshift(bill);
    }

    vault.lastActive = Date.now();
    broadcastVault(vault, linkedIds);

    return res.json({ success: true, totalBills: vault.bills.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete a bill from the server vault across all linked devices
app.post('/api/bills/delete', (req, res) => {
  try {
    const { identifier, billId, invoiceNo } = req.body;
    if (!identifier || !billId) {
      return res.status(400).json({ error: 'Missing identifier or billId' });
    }

    const { vault, linkedIds } = findCanonicalAccountVault(identifier);
    if (vault) {
      if (!Array.isArray(vault.deletedBillIds)) vault.deletedBillIds = [];
      if (billId && !vault.deletedBillIds.includes(billId)) vault.deletedBillIds.push(billId);

      if (Array.isArray(vault.bills)) {
        vault.bills = vault.bills.filter(
          (b: any) => b.id !== billId
        );
      }
      vault.lastActive = Date.now();
      broadcastVault(vault, linkedIds);
      return res.json({ success: true, deleted: true });
    }

    return res.json({ success: true, deleted: false });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Append or update a single product directly in the server vault and broadcast to all linked devices
app.post('/api/products/save', (req, res) => {
  try {
    const { identifier, product } = req.body;
    if (!identifier || !product) {
      return res.status(400).json({ error: 'Missing identifier or product data' });
    }

    const { vault: existingVault, linkedIds } = findCanonicalAccountVault(identifier);
    const vault = existingVault || {
      identifier,
      email: identifier.includes('@') ? identifier : '',
      phone: !identifier.includes('@') ? identifier : '',
      bills: [],
      cashEntries: [],
      customerDues: [],
      purchaseTrips: [],
      products: [],
      lastActive: Date.now(),
    };

    if (!Array.isArray(vault.products)) {
      vault.products = [];
    }

    const existingIdx = vault.products.findIndex(
      (p: any) => p.id === product.id || (product.name && p.name === product.name)
    );
    if (existingIdx >= 0) {
      vault.products[existingIdx] = { ...vault.products[existingIdx], ...product };
    } else {
      vault.products.unshift(product);
    }

    vault.lastActive = Date.now();
    broadcastVault(vault, linkedIds);

    return res.json({ success: true, totalProducts: vault.products.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete a product from the server vault across all linked devices
app.post('/api/products/delete', (req, res) => {
  try {
    const { identifier, productId } = req.body;
    if (!identifier || !productId) {
      return res.status(400).json({ error: 'Missing identifier or productId' });
    }

    const { vault, linkedIds } = findCanonicalAccountVault(identifier);
    if (vault) {
      if (!Array.isArray(vault.deletedProductIds)) vault.deletedProductIds = [];
      if (productId && !vault.deletedProductIds.includes(productId)) vault.deletedProductIds.push(productId);

      if (Array.isArray(vault.products)) {
        vault.products = vault.products.filter((p: any) => p.id !== productId);
      }
      vault.lastActive = Date.now();
      broadcastVault(vault, linkedIds);
      return res.json({ success: true });
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ----------------- AI PURCHASE BILL OCR & INVENTORY PARSER -----------------
app.post('/api/ai/parse-purchase-bill', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', defaultMarginPercent = 25 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ success: false, error: 'Image data is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: 'Gemini API key is not configured on the server.',
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const cleanBase64 = String(imageBase64).replace(/^data:[a-zA-Z0-9/+-]+;base64,/, '');

    const promptText = `
You are an intelligent billing and inventory OCR specialist for retail and wholesale businesses in South Asia and Bangladesh.
Examine this uploaded purchase invoice / challan / memo / receipt.
Extract all purchased items and bill metadata.

Return strict JSON only (no markdown, no backticks, no code blocks, no other text).
JSON structure:
{
  "supplierName": "Name of supplier / company / vendor (or empty string)",
  "billNo": "Invoice or memo number (or empty string)",
  "billDate": "Invoice date as string (e.g. DD-MM-YYYY)",
  "items": [
    {
      "name": "Clear product description in English or Bengali",
      "qty": 1,
      "unit": "Pcs or Box or Kg or Meter or Set or Dozen",
      "purchasePrice": 100,
      "totalAmount": 100,
      "suggestedSalePrice": 130,
      "category": "Clothing or Grocery or General"
    }
  ],
  "totalBillAmount": 0,
  "notes": "Any other key details"
}

Parsing rules:
1. Extract EVERY product/goods item listed on the bill.
2. "name": Standard product title (e.g. "Cotton Shirt", "Polo T-Shirt", "Chinos Pant", "Shari Silk", "Basmati Rice 25kg"). Include size or style if written.
3. "qty": Quantity as a positive number (default 1).
4. "unit": Unit of measure (e.g. "Pcs", "Box", "Set", "Meter", "Kg", "Dozen", "Bale"). Default to "Pcs".
5. "purchasePrice": Unit cost / purchase price (কেনা দাম / পাইকারি রেট) per piece or unit. If only total item cost is given, calculate purchasePrice = total / qty.
6. "suggestedSalePrice": Retail selling price (বিক্রয় দর). If MRP is on bill, use it; otherwise compute roughly ${defaultMarginPercent}% markup over purchasePrice (rounded up to a whole number).
7. If the bill contains handwritten numerals or Bengali/Hindi script, extract them accurately.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        },
        {
          text: promptText,
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const rawText = response.text || '{}';
    let parsedData: any = {};
    try {
      parsedData = JSON.parse(rawText.trim());
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) {
        parsedData = JSON.parse(match[0]);
      } else {
        throw new Error('AI could not parse structured data from this bill image.');
      }
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (err: any) {
    console.error('Purchase bill OCR error:', err);
    let errorMsg = err.message || 'Failed to process purchase bill image';
    let needApiKey = false;

    if (
      errorMsg.includes('API key not valid') ||
      errorMsg.includes('UNAUTHENTICATED') ||
      errorMsg.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
      errorMsg.includes('API_KEY_INVALID')
    ) {
      errorMsg = 'Gemini API কী সক্রিয় নয়। অনুগ্রহ করে AI Studio প্যানেল থেকে একটি সক্রিয় Gemini API Key সিলেক্ট করুন।';
      needApiKey = true;
    }

    return res.json({
      success: false,
      needApiKey,
      error: errorMsg,
    });
  }
});

// ----------------- REMOTE MOBILE-TO-TABLET SCANNER RELAY (WEBSOCKET + HTTP FALLBACK) -----------------

interface RemoteScanAckPayload {
  scanId: string;
  matched: boolean;
  itemName?: string;
  price?: number;
  qtyInBill?: number;
  isDuplicate?: boolean;
  status?: 'added' | 'incremented' | 'needs_price' | 'duplicate_confirm' | 'error';
  error?: string;
  ackedAt: number;
}

interface RemoteScanEvent {
  scanId: string;
  barcode: string;
  qty: number;
  scannedAt: number;
  deviceId?: string;
  ack?: RemoteScanAckPayload;
}

interface ScannerClientMeta {
  role: 'tablet' | 'mobile';
  deviceId: string;
  joinedAt: number;
}

interface ScannerRoom {
  roomCode: string;
  clients: Map<WebSocket, ScannerClientMeta>;
  recentScans: RemoteScanEvent[];
  lastActive: number;
}

const scannerRooms = new Map<string, ScannerRoom>();

function normalizeRoomCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

function getOrCreateScannerRoom(roomCode: string): ScannerRoom {
  const code = normalizeRoomCode(roomCode);
  let room = scannerRooms.get(code);
  if (!room) {
    room = {
      roomCode: code,
      clients: new Map(),
      recentScans: [],
      lastActive: Date.now(),
    };
    scannerRooms.set(code, room);
  }
  room.lastActive = Date.now();
  return room;
}

function getRoomCounts(room: ScannerRoom): { tabletCount: number; mobileCount: number } {
  let tabletCount = 0;
  let mobileCount = 0;
  for (const meta of room.clients.values()) {
    if (meta.role === 'tablet') tabletCount++;
    else if (meta.role === 'mobile') mobileCount++;
  }
  return { tabletCount, mobileCount };
}

function broadcastToRoom(
  room: ScannerRoom,
  payload: any,
  targetRole?: 'tablet' | 'mobile'
) {
  const raw = JSON.stringify(payload);
  for (const [client, meta] of room.clients.entries()) {
    if (targetRole && meta.role !== targetRole) continue;
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(raw);
      } catch {}
    }
  }
}

function broadcastRoomPresence(room: ScannerRoom) {
  const counts = getRoomCounts(room);
  broadcastToRoom(room, {
    type: 'room:presence',
    roomCode: room.roomCode,
    ...counts,
    ts: Date.now(),
  });
}

// Cleanup stale scanner rooms every 15 minutes (4 hours idle TTL)
setInterval(() => {
  const cutoff = Date.now() - 4 * 60 * 60 * 1000;
  for (const [code, room] of scannerRooms.entries()) {
    if (room.clients.size === 0 && room.lastActive < cutoff) {
      scannerRooms.delete(code);
    }
  }
}, 15 * 60 * 1000);

// HTTP fallback endpoint: Mobile pushes a scan if WebSocket was briefly blocked/reconnecting
app.post('/api/remote-scan/push', (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.body?.roomCode);
    const barcode = String(req.body?.barcode || '').trim();
    const scanId = String(req.body?.scanId || `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    const qty = Number(req.body?.qty) > 0 ? Number(req.body.qty) : 1;
    const scannedAt = Date.now();

    if (!roomCode || roomCode.length < 4 || !barcode) {
      return res.status(400).json({ success: false, error: 'Valid roomCode and barcode required' });
    }

    const room = getOrCreateScannerRoom(roomCode);
    let existing = room.recentScans.find((s) => s.scanId === scanId);
    if (!existing) {
      existing = { scanId, barcode, qty, scannedAt, deviceId: String(req.body?.deviceId || '') };
      room.recentScans.push(existing);
      if (room.recentScans.length > 60) {
        room.recentScans.splice(0, room.recentScans.length - 60);
      }
      broadcastToRoom(
        room,
        {
          type: 'scan:barcode',
          roomCode,
          scanId,
          barcode,
          qty,
          scannedAt,
        },
        'tablet'
      );
    }

    const counts = getRoomCounts(room);
    return res.json({
      success: true,
      scanId,
      tabletCount: counts.tabletCount,
      mobileCount: counts.mobileCount,
      ack: existing.ack || null,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Push failed' });
  }
});

// HTTP fallback endpoint: Tablet sends ACK back or Mobile polls for ACK / Tablet polls for pending scans
app.post('/api/remote-scan/ack', (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.body?.roomCode);
    const scanId = String(req.body?.scanId || '');
    if (!roomCode || !scanId) {
      return res.status(400).json({ success: false, error: 'roomCode and scanId required' });
    }
    const room = getOrCreateScannerRoom(roomCode);
    const ackPayload: RemoteScanAckPayload = {
      scanId,
      matched: Boolean(req.body?.matched),
      itemName: req.body?.itemName ? String(req.body.itemName) : undefined,
      price: typeof req.body?.price === 'number' ? req.body.price : undefined,
      qtyInBill: typeof req.body?.qtyInBill === 'number' ? req.body.qtyInBill : undefined,
      isDuplicate: Boolean(req.body?.isDuplicate),
      status: req.body?.status || 'added',
      error: req.body?.error ? String(req.body.error) : undefined,
      ackedAt: Date.now(),
    };
    const scan = room.recentScans.find((s) => s.scanId === scanId);
    if (scan) {
      scan.ack = ackPayload;
    }
    broadcastToRoom(
      room,
      {
        type: 'scan:ack',
        roomCode,
        ...ackPayload,
      },
      'mobile'
    );
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Ack failed' });
  }
});

app.get('/api/remote-scan/poll', (req, res) => {
  try {
    const roomCode = normalizeRoomCode(String(req.query.roomCode || ''));
    const role = req.query.role === 'mobile' ? 'mobile' : 'tablet';
    const since = Number(req.query.since) || 0;
    if (!roomCode) {
      return res.status(400).json({ success: false, error: 'roomCode required' });
    }
    const room = scannerRooms.get(roomCode);
    if (!room) {
      return res.json({ success: true, tabletCount: 0, mobileCount: 0, scans: [] });
    }
    const counts = getRoomCounts(room);
    if (role === 'tablet') {
      const pending = room.recentScans.filter((s) => !s.ack && s.scannedAt >= since);
      return res.json({ success: true, ...counts, scans: pending });
    }
    const acks = room.recentScans
      .filter((s) => s.ack && s.ack.ackedAt >= since)
      .map((s) => s.ack);
    return res.json({ success: true, ...counts, acks });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Poll failed' });
  }
});

// ----------------- DUE PAYMENT PAGE (/pay) & QR IMAGE (/api/pay-qr.png) -----------------

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUpiVpa(raw: unknown): string {
  const clean = String(raw || '').trim();
  // Valid UPI VPA format: local@handle (letters, digits, dot, underscore, hyphen, @)
  if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(clean)) {
    return '';
  }
  return clean;
}

function sanitizePaymentParams(query: Record<string, unknown>) {
  const pa = sanitizeUpiVpa(query.pa);
  const pn = String(query.pn || 'Store')
    .replace(/[\r\n\t<>]/g, ' ')
    .trim()
    .slice(0, 60) || 'Store';
  const rawAmt = Number.parseFloat(String(query.am || '0'));
  const am = Number.isFinite(rawAmt) && rawAmt > 0 && rawAmt <= 10000000 ? rawAmt.toFixed(2) : '';
  const inv = String(query.inv || '')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 32);
  const cn = String(query.cn || '')
    .replace(/[\r\n\t<>]/g, ' ')
    .trim()
    .slice(0, 50);
  const cur = String(query.cur || 'Rs.')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 8) || 'Rs.';
  const tn = String(query.tn || (inv ? `Due Bill #${inv}` : 'Due Payment'))
    .replace(/[\r\n\t<>]/g, ' ')
    .trim()
    .slice(0, 60);

  const upiPn = pn.replace(/[^A-Za-z0-9 ]/g, '').trim() || 'Store';
  let upiUri = '';
  if (pa) {
    upiUri = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(upiPn)}&cu=INR`;
    if (am) upiUri += `&am=${am}`;
    if (tn) upiUri += `&tn=${encodeURIComponent(tn)}`;
  }

  return { pa, pn, am, inv, cn, cur, tn, upiUri };
}

app.get('/api/pay-qr.png', async (req, res) => {
  try {
    const parsed = sanitizePaymentParams(req.query as Record<string, unknown>);
    if (!parsed.pa || !parsed.upiUri) {
      return res.status(400).json({ error: 'Valid UPI ID (pa) required' });
    }
    const pngBuffer = await QRCode.toBuffer(parsed.upiUri, {
      width: 440,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(pngBuffer);
  } catch (err) {
    console.error('Pay QR PNG generation failed:', err);
    return res.status(500).json({ error: 'Failed to generate QR' });
  }
});

app.get('/pay', (req, res) => {
  const parsed = sanitizePaymentParams(req.query as Record<string, unknown>);
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const safeProto = protoHeader === 'http' ? 'http' : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const hostHeader = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : '';
  const origin = hostHeader ? `${safeProto}://${hostHeader}` : '';

  const qrQuery = new URLSearchParams();
  if (parsed.pa) qrQuery.set('pa', parsed.pa);
  qrQuery.set('pn', parsed.pn);
  if (parsed.am) qrQuery.set('am', parsed.am);
  if (parsed.inv) qrQuery.set('inv', parsed.inv);
  if (parsed.tn) qrQuery.set('tn', parsed.tn);
  const qrRelUrl = `/api/pay-qr.png?${qrQuery.toString()}`;
  const qrAbsUrl = origin ? `${origin}${qrRelUrl}` : qrRelUrl;

  const amountDisplay = parsed.am ? `${parsed.cur}${parsed.am}` : 'UPI Payment';
  const pageTitle = parsed.inv
    ? `Pay ${amountDisplay} - ${parsed.pn} (Bill #${parsed.inv})`
    : `Pay ${amountDisplay} - ${parsed.pn}`;
  const ogDesc = parsed.cn
    ? `Customer: ${parsed.cn} | Remaining Due: ${amountDisplay} | Scan QR or Tap Pay Now`
    : `Remaining Due: ${amountDisplay} | Scan QR or Tap Pay Now via GPay, PhonePe, Paytm`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(ogDesc)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(ogDesc)}" />
  ${parsed.pa ? `<meta property="og:image" content="${escapeHtml(qrAbsUrl)}" />` : ''}
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; min-height: 100vh; background: #f4f4f5; color: #0f172a; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .card { width: 100%; max-width: 410px; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 24px; overflow: hidden; box-shadow: 0 12px 32px rgba(15,23,42,0.08); }
    .header { background: #065f46; color: #ffffff; padding: 20px 20px 18px; text-align: center; }
    .badge { display: inline-block; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #a7f3d0; margin-bottom: 6px; }
    .shop { margin: 0; font-size: 20px; font-weight: 900; line-height: 1.2; }
    .body { padding: 20px; text-align: center; }
    .meta { font-size: 13px; color: #475569; font-weight: 600; margin-bottom: 12px; }
    .amount-box { background: #fff1f2; border: 1px solid #fecdd3; border-radius: 16px; padding: 12px 16px; margin-bottom: 18px; }
    .amount-label { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #be123c; }
    .amount-val { font-size: 32px; font-weight: 900; color: #881337; font-variant-numeric: tabular-nums; margin-top: 2px; }
    .qr-wrap { display: inline-flex; padding: 12px; border: 2px solid #e2e8f0; border-radius: 20px; background: #ffffff; margin-bottom: 12px; }
    .qr-wrap img { width: 220px; height: 220px; display: block; }
    .upi-row { display: inline-flex; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 8px 12px; margin-bottom: 16px; font-size: 13px; font-weight: 700; font-family: ui-monospace, monospace; color: #0f172a; }
    .copy-btn { border: none; background: #e2e8f0; color: #0f172a; font-size: 11px; font-weight: 800; padding: 5px 9px; border-radius: 8px; cursor: pointer; }
    .actions { display: flex; flex-direction: column; gap: 10px; }
    .pay-btn { display: block; width: 100%; padding: 14px 18px; border-radius: 14px; background: #059669; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 900; letter-spacing: 0.01em; }
    .dl-btn { display: block; width: 100%; padding: 12px 16px; border-radius: 14px; background: #f1f5f9; border: 1px solid #cbd5e1; color: #0f172a; text-decoration: none; font-size: 13px; font-weight: 800; }
    .foot { margin-top: 14px; font-size: 11px; color: #64748b; }
    .err { padding: 28px 16px; color: #b91c1c; font-weight: 700; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="badge">UPI Payment Link &amp; QR</div>
      <h1 class="shop">${escapeHtml(parsed.pn)}</h1>
    </div>
    <div class="body">
      ${
        parsed.pa
          ? `
        ${
          parsed.cn || parsed.inv
            ? `<div class="meta">${[parsed.cn ? escapeHtml(parsed.cn) : '', parsed.inv ? `Invoice #${escapeHtml(parsed.inv)}` : ''].filter(Boolean).join(' &bull; ')}</div>`
            : ''
        }
        ${
          parsed.am
            ? `<div class="amount-box"><div class="amount-label">Remaining Due / বাকি টাকা</div><div class="amount-val">${escapeHtml(amountDisplay)}</div></div>`
            : ''
        }
        <div class="qr-wrap">
          <img src="${escapeHtml(qrRelUrl)}" alt="UPI Payment QR Code" />
        </div>
        <div>
          <div class="upi-row">
            <span id="upiText">${escapeHtml(parsed.pa)}</span>
            <button type="button" class="copy-btn" id="copyBtn" data-upi="${escapeHtml(parsed.pa)}">Copy UPI</button>
          </div>
        </div>
        <div class="actions">
          <a class="pay-btn" href="${escapeHtml(parsed.upiUri)}">Pay Now (GPay / PhonePe / Paytm)</a>
          <a class="dl-btn" href="${escapeHtml(qrRelUrl)}" download="Payment_QR.png">Download QR Code (PNG)</a>
        </div>
        <div class="foot">Scan the QR or tap Pay Now using any UPI app</div>
      `
          : `<div class="err">UPI ID সঠিক নয় বা পাওয়া যায়নি। দোকানির সাথে যোগাযোগ করুন।</div>`
      }
    </div>
  </div>
  <script>
    (function () {
      var btn = document.getElementById('copyBtn');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var vpa = btn.getAttribute('data-upi') || '';
        if (!vpa || !navigator.clipboard) return;
        navigator.clipboard.writeText(vpa).then(function () {
          btn.textContent = 'Copied!';
          setTimeout(function () { btn.textContent = 'Copy UPI'; }, 2000);
        });
      });
    })();
  </script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(parsed.pa ? 200 : 400).send(html);
});

// ----------------- VITE MIDDLEWARE & STATIC SERVING -----------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Real-Time WebSocket Server for Mobile -> Tablet Barcode Scanning
  const wss = new WebSocketServer({ server, path: '/ws/scanner' });

  wss.on('connection', (ws) => {
    let joinedRoomCode = '';

    ws.on('message', (rawBuf) => {
      try {
        const msg = JSON.parse(rawBuf.toString());
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
          }
          return;
        }

        if (msg.type === 'join') {
          const roomCode = normalizeRoomCode(msg.roomCode);
          if (!roomCode || roomCode.length < 4) {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid room code' }));
            return;
          }
          // Leave any previous room this socket was in
          if (joinedRoomCode && joinedRoomCode !== roomCode) {
            const oldRoom = scannerRooms.get(joinedRoomCode);
            if (oldRoom) {
              oldRoom.clients.delete(ws);
              broadcastRoomPresence(oldRoom);
            }
          }

          joinedRoomCode = roomCode;
          const role: 'tablet' | 'mobile' = msg.role === 'mobile' ? 'mobile' : 'tablet';
          const deviceId = String(msg.deviceId || `dev-${Date.now()}`);
          const room = getOrCreateScannerRoom(roomCode);
          room.clients.set(ws, { role, deviceId, joinedAt: Date.now() });

          const counts = getRoomCounts(room);
          ws.send(
            JSON.stringify({
              type: 'room:joined',
              roomCode,
              role,
              ...counts,
            })
          );

          // Replay recent unacked scans from last 5 minutes if a tablet just joined/reconnected
          if (role === 'tablet') {
            const recentCutoff = Date.now() - 5 * 60 * 1000;
            const unacked = room.recentScans.filter(
              (s) => !s.ack && s.scannedAt >= recentCutoff
            );
            for (const s of unacked) {
              ws.send(
                JSON.stringify({
                  type: 'scan:barcode',
                  roomCode,
                  scanId: s.scanId,
                  barcode: s.barcode,
                  qty: s.qty,
                  scannedAt: s.scannedAt,
                  replayed: true,
                })
              );
            }
          }

          broadcastRoomPresence(room);
          return;
        }

        if (msg.type === 'scan:barcode') {
          const roomCode = normalizeRoomCode(msg.roomCode || joinedRoomCode);
          const barcode = String(msg.barcode || '').trim();
          const scanId = String(msg.scanId || `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
          const qty = Number(msg.qty) > 0 ? Number(msg.qty) : 1;
          const scannedAt = Date.now();
          if (!roomCode || !barcode) return;

          const room = getOrCreateScannerRoom(roomCode);
          let existing = room.recentScans.find((s) => s.scanId === scanId);
          if (!existing) {
            existing = { scanId, barcode, qty, scannedAt };
            room.recentScans.push(existing);
            if (room.recentScans.length > 60) {
              room.recentScans.splice(0, room.recentScans.length - 60);
            }
            broadcastToRoom(
              room,
              {
                type: 'scan:barcode',
                roomCode,
                scanId,
                barcode,
                qty,
                scannedAt,
              },
              'tablet'
            );
          }

          const counts = getRoomCounts(room);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'scan:relayed',
                roomCode,
                scanId,
                tabletCount: counts.tabletCount,
                ack: existing.ack || null,
              })
            );
          }
          return;
        }

        if (msg.type === 'scan:ack') {
          const roomCode = normalizeRoomCode(msg.roomCode || joinedRoomCode);
          const scanId = String(msg.scanId || '');
          if (!roomCode || !scanId) return;

          const room = getOrCreateScannerRoom(roomCode);
          const ackPayload: RemoteScanAckPayload = {
            scanId,
            matched: Boolean(msg.matched),
            itemName: msg.itemName ? String(msg.itemName) : undefined,
            price: typeof msg.price === 'number' ? msg.price : undefined,
            qtyInBill: typeof msg.qtyInBill === 'number' ? msg.qtyInBill : undefined,
            isDuplicate: Boolean(msg.isDuplicate),
            status: msg.status || 'added',
            error: msg.error ? String(msg.error) : undefined,
            ackedAt: Date.now(),
          };

          const scan = room.recentScans.find((s) => s.scanId === scanId);
          if (scan) {
            scan.ack = ackPayload;
          }

          broadcastToRoom(
            room,
            {
              type: 'scan:ack',
              roomCode,
              ...ackPayload,
            },
            'mobile'
          );
        }
      } catch (e) {
        console.warn('WebSocket scanner parse error:', e);
      }
    });

    ws.on('close', () => {
      if (joinedRoomCode) {
        const room = scannerRooms.get(joinedRoomCode);
        if (room) {
          room.clients.delete(ws);
          broadcastRoomPresence(room);
        }
      }
    });

    ws.on('error', () => {
      if (joinedRoomCode) {
        const room = scannerRooms.get(joinedRoomCode);
        if (room) {
          room.clients.delete(ws);
          broadcastRoomPresence(room);
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Thermal POS Server running on http://0.0.0.0:${PORT} (WebSocket /ws/scanner active)`);
  });
}

startServer();
