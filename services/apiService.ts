
import type {
  Farmer,
  FeedProduct,
  NewMilkSubmission,
  NewFeedSubmission,
  NewQualitySubmission,
  PendingSubmission,
  MilkSubmission,
  FeedSubmission,
  QualitySubmission,
  Driver,
  AppSettings,
  TelegramSettings,
  AdminAlert,
  MilkProcessingPayload,
  QualityProcessingPayload,
  ProcessingJob,
  DailyLogSubmission,
  FeedAssignment,
  AdminReportRow,
  RateSlab,
  RateCalculationMethod,
  AuditLogEntry,
  MilkRates
} from '../types';

import {
  readAllSubmissions,
  getFarmerIdsWithAnySubmission,
  addMilkCollection as storageAddMilk,
  addFeedSale as storageAddFeed,
  addQualityCheck as storageAddQuality,
  addSubmissionToOutbox,
  getPendingSubmissions,
  clearOutbox,
  saveOutbox,
  addJobToProcessingQueue,
  generateUUID
} from './storageService';

import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../supabaseConfig';

const extractErrorMessage = (error: any): string => {
  if (typeof error === 'string') return error;
  if (error && typeof error.message === 'string') return error.message;
  if (error && typeof error.error_description === 'string') return error.error_description;
  if (error && typeof error.error === 'string') return error.error;
  if (error && Array.isArray(error.errors) && error.errors.length > 0) {
    return error.errors.map(extractErrorMessage).join(', ');
  }
  if (error && typeof error.details === 'string' && typeof error.message === 'string') {
      return `${error.message}: ${error.details}`;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return 'An unknown error occurred.';
  }
};


const apiFetch = async (url: string, options: RequestInit = {}): Promise<any> => {
    const headers = new Headers(options.headers);
    headers.set('apikey', SUPABASE_ANON_KEY);
    headers.set('Authorization', `Bearer ${SUPABASE_ANON_KEY}`);

    if (options.body) {
        headers.set('Content-Type', 'application/json');
    }

    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 10000);

    try {
        const response = await fetch(url, { ...options, headers, signal: controller.signal });
        clearTimeout(id);

        if (!response.ok) {
            let errorData;
            try {
                const text = await response.text();
                try {
                    errorData = text ? JSON.parse(text) : { message: response.statusText };
                } catch {
                    errorData = { message: text || response.statusText };
                }
            } catch (parseError) {
                errorData = { message: response.statusText };
            }
            throw new Error(extractErrorMessage(errorData));
        }

        if (response.status === 204) {
            return null;
        }

        const text = await response.text();
        return text ? JSON.parse(text) : null;
    } catch (error: any) {
        clearTimeout(id);
        if (error.name === 'AbortError') {
            throw new Error('Network request timed out. Please check your connection.');
        }
        if (error instanceof TypeError && error.message === 'Failed to fetch') {
             throw new Error('Network request failed. This may be a CORS issue or a network connectivity problem.');
        }
        // Suppress console error for generic fetch failures to reduce noise
        if (!error.message.includes('Network request')) {
             console.warn("API Error:", error.message);
        }
        throw new Error(extractErrorMessage(error));
    }
};

let onlineStatus = navigator.onLine;
window.addEventListener('online', () => onlineStatus = true);
window.addEventListener('offline', () => onlineStatus = false);
export const isOnline = () => onlineStatus;
export const setOnlineStatus = (isOnline: boolean) => {
    onlineStatus = isOnline;
};

let isSyncing = false;
const FARMERS_CACHE_KEY = 'dairyAppFarmers';
const DB_VERSION_KEY = 'dairyAppDbVersion';

export const checkCacheValidity = async () => {
    if (!isOnline()) return;
    try {
        const response = await apiFetch(`${SUPABASE_URL}/rest/v1/app_config?select=db_version&id=eq.1`);
        const remoteVersion = response[0]?.db_version;
        const localVersion = localStorage.getItem(DB_VERSION_KEY);

        if (remoteVersion && remoteVersion !== localVersion) {
            console.log("Database version mismatch. Clearing local cache.");
            localStorage.removeItem(FARMERS_CACHE_KEY);
            localStorage.setItem(DB_VERSION_KEY, remoteVersion);
        }
    } catch (error) {
        const errorMessage = extractErrorMessage(error);
        console.warn("Failed to check cache validity (Non-fatal):", errorMessage);
    }
}

// Helper to handle API responses for Update/Delete
const handleMutationResponse = (data: any) => {
    if (data === null) return null; // 204 No Content (Success)
    if (Array.isArray(data) && data.length === 0) {
        throw new Error("Operation failed: Record not found or permission denied.");
    }
    return data;
};


// --- API Functions ---

export const fetchAppSettings = async (): Promise<AppSettings> => {
    const defaultSettings: AppSettings = {
        showTotalMilkOnDashboard: false,
        allowFileUploads: true,
        autoDownloadImages: true,
        appName: 'Shivansh Dairy',
        appLogoUrl: null,
        enableCreditCheck: false,
        creditLookbackDays: 10,
        creditMilkPrice: 0,
        creditRatio: 50,
        milkRates: {
            calculationMethod: 'StandardSlab',
            fatSlabsPositive: [],
            fatSlabsNegative: [],
            snfSlabsPositive: [],
            snfSlabsNegative: [],
            snfMaxCap: 99.9,
            cowPrice: 0,
            cowFatStd: 3.5,
            cowSnfStd: 8.5,
            buffaloPrice: 0,
            buffaloFatStd: 6.0,
            buffaloSnfStd: 8.5,
            fatOnlyRate: 0,
            fixedBasePrice: 0,
            fixedFatRate: 0,
            fixedSnfRate: 0,
            tsRate: 0,
            clrOnlyRate: 0,
            literOnlyRate: 0
        }
    };

    if (!isOnline()) {
        return defaultSettings;
    }

    try {
        const data = await apiFetch(`${SUPABASE_URL}/rest/v1/app_config?select=*&id=eq.1`);
        const settings = data[0];
        if (settings) {

            const parseSlabs = (json: any, defaultVal: any[] = []) => {
                if (!json) return defaultVal;
                return Array.isArray(json) ? json : (json.positive || json.negative || defaultVal);
            }

            let fatPos = parseSlabs(settings.rate_fat_slabs?.positive);
            let fatNeg = parseSlabs(settings.rate_fat_slabs?.negative);
            let snfPos = parseSlabs(settings.rate_snf_slabs?.positive);
            let snfNeg = parseSlabs(settings.rate_snf_slabs?.negative);

            // Fallback for flat rates if slabs are empty (backward compatibility)
            if (fatPos.length === 0 && settings.rate_fat_pos) fatPos = [{ cutoff: 100, rate: settings.rate_fat_pos }];
            if (fatNeg.length === 0 && settings.rate_fat_neg) fatNeg = [{ cutoff: 0, rate: settings.rate_fat_neg }];
            if (snfPos.length === 0 && settings.rate_snf_pos) snfPos = [{ cutoff: 100, rate: settings.rate_snf_pos }];
            if (snfNeg.length === 0 && settings.rate_snf_neg) snfNeg = [{ cutoff: 0, rate: settings.rate_snf_neg }];

            return {
                showTotalMilkOnDashboard: settings.show_total_milk_on_dashboard,
                allowFileUploads: settings.allow_file_uploads,
                autoDownloadImages: settings.auto_download_images,
                appName: settings.app_name || 'Shivansh Dairy',
                appLogoUrl: settings.app_logo_url || null,
                enableCreditCheck: settings.enable_credit_check || false,
                creditLookbackDays: settings.credit_lookback_days || 10,
                creditMilkPrice: settings.credit_milk_price || 0,
                creditRatio: settings.credit_ratio || 50,
                milkRates: {
                    calculationMethod: (settings.rate_calculation_method as RateCalculationMethod) || 'StandardSlab',
                    fatSlabsPositive: fatPos,
                    fatSlabsNegative: fatNeg,
                    snfSlabsPositive: snfPos,
                    snfSlabsNegative: snfNeg,
                    snfMaxCap: settings.rate_snf_max_cap || 99.9,

                    cowPrice: settings.rate_cow_price || 0,
                    cowFatStd: settings.rate_cow_fat_std || 3.5,
                    cowSnfStd: settings.rate_cow_snf_std || 8.5,
                    buffaloPrice: settings.rate_buffalo_price || 0,
                    buffaloFatStd: settings.rate_buffalo_fat_std || 6.0,
                    buffaloSnfStd: settings.rate_buffalo_snf_std || 8.5,

                    fatOnlyRate: settings.rate_fat_only_per_unit || 0,
                    fixedBasePrice: settings.rate_fixed_base_price || 0,
                    fixedFatRate: settings.rate_fixed_fat_rate || 0,
                    fixedSnfRate: settings.rate_fixed_snf_rate || 0,
                    tsRate: settings.rate_ts_rate || 0,
                    clrOnlyRate: settings.rate_clr_only_per_unit || 0,
                    literOnlyRate: settings.rate_liter_only_price || 0
                }
            };
        }
    } catch (e) {
        console.warn("Failed to fetch app settings, using defaults.", e);
    }

    return defaultSettings;
}

export const updateAppSettings = (settings: Partial<AppSettings>) => {
    const payload: { [key: string]: any } = {};
    if (settings.showTotalMilkOnDashboard !== undefined) payload.show_total_milk_on_dashboard = settings.showTotalMilkOnDashboard;
    if (settings.allowFileUploads !== undefined) payload.allow_file_uploads = settings.allowFileUploads;
    if (settings.autoDownloadImages !== undefined) payload.auto_download_images = settings.autoDownloadImages;
    if (settings.appName !== undefined) payload.app_name = settings.appName;
    if (settings.appLogoUrl !== undefined) payload.app_logo_url = settings.appLogoUrl;

    // Credit Config
    if (settings.enableCreditCheck !== undefined) payload.enable_credit_check = settings.enableCreditCheck;
    if (settings.creditLookbackDays !== undefined) payload.credit_lookback_days = settings.creditLookbackDays;
    if (settings.creditMilkPrice !== undefined) payload.credit_milk_price = settings.creditMilkPrice;
    if (settings.creditRatio !== undefined) payload.credit_ratio = settings.creditRatio;

    // Milk Rates
    if (settings.milkRates !== undefined) {
        payload.rate_calculation_method = settings.milkRates.calculationMethod;
        payload.rate_fat_slabs = {
            positive: settings.milkRates.fatSlabsPositive,
            negative: settings.milkRates.fatSlabsNegative
        };
        payload.rate_snf_slabs = {
            positive: settings.milkRates.snfSlabsPositive,
            negative: settings.milkRates.snfSlabsNegative
        };
        payload.rate_snf_max_cap = settings.milkRates.snfMaxCap;

        payload.rate_cow_price = settings.milkRates.cowPrice;
        payload.rate_cow_fat_std = settings.milkRates.cowFatStd;
        payload.rate_cow_snf_std = settings.milkRates.cowSnfStd;
        payload.rate_buffalo_price = settings.milkRates.buffaloPrice;
        payload.rate_buffalo_fat_std = settings.milkRates.buffaloFatStd;
        payload.rate_buffalo_snf_std = settings.milkRates.buffaloSnfStd;

        payload.rate_fat_only_per_unit = settings.milkRates.fatOnlyRate;
        payload.rate_fixed_base_price = settings.milkRates.fixedBasePrice;
        payload.rate_fixed_fat_rate = settings.milkRates.fixedFatRate;
        payload.rate_fixed_snf_rate = settings.milkRates.fixedSnfRate;
        payload.rate_ts_rate = settings.milkRates.tsRate;
        payload.rate_clr_only_per_unit = settings.milkRates.clrOnlyRate;
        payload.rate_liter_only_price = settings.milkRates.literOnlyRate;
    }

    if (Object.keys(payload).length === 0) {
        return Promise.resolve();
    }

    return apiFetch(`${SUPABASE_URL}/rest/v1/app_config?id=eq.1`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(payload),
    });
};

export const fetchAdminPassword = async (): Promise<string> => {
    const data = await apiFetch(`${SUPABASE_URL}/rest/v1/app_config?select=admin_password&id=eq.1`);
    return data[0]?.admin_password || 'admin';
};

export const updateAdminPassword = (password: string) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/app_config?id=eq.1`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ admin_password: password }),
    });
};

export const fetchTelegramSettings = async (): Promise<TelegramSettings | null> => {
    const data = await apiFetch(`${SUPABASE_URL}/rest/v1/telegram_config?select=bot_token,chat_id&id=eq.1`);
    const settings = data[0];
    if (settings) {
        return {
            botToken: settings.bot_token,
            chatId: settings.chat_id,
        };
    }
    return null;
}

export const updateTelegramSettings = (settings: TelegramSettings) => {
    const payload = {
        bot_token: settings.botToken,
        chat_id: settings.chatId,
    };
    return apiFetch(`${SUPABASE_URL}/rest/v1/telegram_config?id=eq.1`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(payload),
    });
};

// --- CRUD Operations (Updated for Soft Deletes) ---

export const fetchFarmers = async (shift?: 'Morning' | 'Evening', status: 'Active' | 'Inactive' | 'All' = 'Active'): Promise<Farmer[]> => {
    if (isOnline()) {
        try {
            let url = `${SUPABASE_URL}/rest/v1/farmers?select=*&is_deleted=eq.false&order=name.asc`;
            const filters = [];
            if (shift) {
                 filters.push(`shifts=cs.{${shift}}`);
            }
            if (status !== 'All') {
                filters.push(`status=eq.${status}`);
            }
             if (filters.length > 0) {
                url += `&${filters.join('&')}`;
            }
            const data = await apiFetch(url);
            if (!shift && status === 'All') {
                localStorage.setItem(FARMERS_CACHE_KEY, JSON.stringify(data));
            }
            return data;
        } catch (error) {
            console.warn("Fetching farmers failed, trying cache.", error);
            const cachedData = localStorage.getItem(FARMERS_CACHE_KEY);
            return cachedData ? JSON.parse(cachedData) : [];
        }
    } else {
        const cachedData = localStorage.getItem(FARMERS_CACHE_KEY);
        let allFarmers: Farmer[] = cachedData ? JSON.parse(cachedData) : [];
        if (status !== 'All') {
            allFarmers = allFarmers.filter(f => f.status === status);
        }
        if (shift) {
            allFarmers = allFarmers.filter(f => f.shifts.includes(shift));
        }
        return allFarmers;
    }
};

export const addFarmer = (farmer: Omit<Farmer, 'id' | 'created_at' | 'status' | 'last_submission_date'>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/farmers`, {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(farmer),
    });
};

export const updateFarmer = async (id: number, farmer: Partial<Farmer>) => {
    try {
        const cachedData = localStorage.getItem(FARMERS_CACHE_KEY);
        if (cachedData) {
            const allFarmers: Farmer[] = JSON.parse(cachedData);
            const index = allFarmers.findIndex(f => f.id === id);
            if (index !== -1) {
                allFarmers[index] = { ...allFarmers[index], ...farmer };
                localStorage.setItem(FARMERS_CACHE_KEY, JSON.stringify(allFarmers));
            }
        }
    } catch (e) {
        console.warn("Failed to update local farmer cache", e);
    }

    return apiFetch(`${SUPABASE_URL}/rest/v1/farmers?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(farmer),
    });
};

export const deleteFarmer = (id: number) => {
    // Soft delete
    return apiFetch(`${SUPABASE_URL}/rest/v1/farmers?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ is_deleted: true }),
    });
};

export const bulkUpdateFarmers = (updates: Partial<Farmer>[]) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/rpc/bulk_update_farmers`, {
        method: 'POST',
        body: JSON.stringify({ updates }),
    });
};

export const fetchFeedProducts = (): Promise<FeedProduct[]> => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/feed_products?select=*&is_deleted=eq.false&order=name.asc`);
};

export const addFeedProduct = (product: Omit<FeedProduct, 'id'>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/feed_products`, {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(product),
    });
};

export const updateFeedProduct = (id: number, product: Partial<FeedProduct>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/feed_products?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(product),
    });
};

export const deleteFeedProduct = (id: number) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/feed_products?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ is_deleted: true }),
    });
};

export const fetchDrivers = (): Promise<Driver[]> => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/drivers?select=id,name,mobile_number,preferred_language,icon_config&is_deleted=eq.false&order=name.asc`);
}

export const addDriver = (driver: Omit<Driver, 'id' | 'created_at'>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/drivers`, {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(driver),
    });
};

export const updateDriver = (id: number, driver: Partial<Driver>) => {
    const payload: { [key: string]: any } = { ...driver };
    delete payload.id;
    delete payload.created_at;

    return apiFetch(`${SUPABASE_URL}/rest/v1/drivers?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(payload),
    });
};

export const deleteDriver = (id: number) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/drivers?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ is_deleted: true }),
    });
};

// --- Transaction Editing ---

export const updateMilkSubmission = (id: string, updates: Partial<MilkSubmission>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/milk_submissions?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
            weight: updates.weight,
            shift: updates.shift,
            updated_at: new Date().toISOString()
        }),
    }).then(handleMutationResponse);
};

export const updateFeedSubmission = (id: string, updates: Partial<FeedSubmission>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/feed_submissions?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
            quantity: updates.quantity,
            total_cost: updates.totalCost,
            updated_at: new Date().toISOString()
        }),
    }).then(handleMutationResponse);
};

export const updateQualitySubmission = (id: string, updates: Partial<QualitySubmission>) => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/quality_submissions?id=eq.${id}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
            fat: updates.fat,
            snf: updates.snf,
            density: updates.density,
            water: updates.water,
            updated_at: new Date().toISOString()
        }),
    }).then(handleMutationResponse);
};

export const deleteSubmission = (type: 'milk' | 'feed' | 'quality', id: string) => {
    const table = type === 'milk' ? 'milk_submissions' : type === 'feed' ? 'feed_submissions' : 'quality_submissions';
    return apiFetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
        method: 'DELETE',
        headers: { 'Prefer': 'return=representation' },
    }).then(handleMutationResponse);
}

// --- Data Backup & RESTORE ---

export const fetchAllDataForBackup = async () => {
    if (!isOnline()) throw new Error("Must be online to backup.");

    const [farmers, milk, feed, quality, settings, products, drivers] = await Promise.all([
        apiFetch(`${SUPABASE_URL}/rest/v1/farmers?select=*`),
        apiFetch(`${SUPABASE_URL}/rest/v1/milk_submissions?select=*`),
        apiFetch(`${SUPABASE_URL}/rest/v1/feed_submissions?select=*`),
        apiFetch(`${SUPABASE_URL}/rest/v1/quality_submissions?select=*`),
        apiFetch(`${SUPABASE_URL}/rest/v1/app_config?select=*`),
        apiFetch(`${SUPABASE_URL}/rest/v1/feed_products?select=*`),
        apiFetch(`${SUPABASE_URL}/rest/v1/drivers?select=*`)
    ]);

    return {
        timestamp: new Date().toISOString(),
        version: "1.0",
        data: { farmers, milk, feed, quality, settings, products, drivers }
    };
};

export const restoreData = async (json: any) => {
    if (!isOnline()) throw new Error("Must be online to restore.");
    const { data } = json;

    // Helper for batch upsert with duplicate ignore
    const upsertBatch = async (table: string, records: any[]) => {
        if (!records || records.length === 0) return;
        const CHUNK_SIZE = 500;
        for (let i = 0; i < records.length; i += CHUNK_SIZE) {
            const chunk = records.slice(i, i + CHUNK_SIZE);
            await apiFetch(`${SUPABASE_URL}/rest/v1/${table}`, {
                method: 'POST',
                headers: { 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
                body: JSON.stringify(chunk)
            });
        }
    };

    // 1. Settings (Config) - Single row
    if (data.settings && data.settings.length > 0) {
        await apiFetch(`${SUPABASE_URL}/rest/v1/app_config?id=eq.1`, {
            method: 'PATCH',
            headers: { 'Prefer': 'return=minimal' },
            body: JSON.stringify(data.settings[0])
        });
    }

    // 2. Feed Products & Drivers (Dependencies)
    if (data.products) await upsertBatch('feed_products', data.products);
    if (data.drivers) await upsertBatch('drivers', data.drivers);

    // 3. Farmers (Core Entity)
    if (data.farmers) await upsertBatch('farmers', data.farmers);

    // 4. Submissions (Transactions)
    if (data.milk) await upsertBatch('milk_submissions', data.milk);
    if (data.quality) await upsertBatch('quality_submissions', data.quality);
    if (data.feed) await upsertBatch('feed_submissions', data.feed);
};

// --- Audit Logs ---
export const fetchAuditLogs = async (limit = 100, offset = 0): Promise<AuditLogEntry[]> => {
    if (!isOnline()) return [];
    return apiFetch(`${SUPABASE_URL}/rest/v1/audit_logs?select=*&order=timestamp.desc&limit=${limit}&offset=${offset}`);
};

export const fetchDriverDailyLog = async (driverId: number, date: Date = new Date()): Promise<DailyLogSubmission[]> => {
    const y = date.getFullYear();
    const m = date.getMonth();
    const d = date.getDate();
    const utcMidnight = Date.UTC(y, m, d, 0, 0, 0, 0);
    const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
    const startTs = utcMidnight - istOffsetMs;
    const endTs = startTs + (24 * 60 * 60 * 1000) - 1;

    const data: any[] = await apiFetch(`${SUPABASE_URL}/rest/v1/rpc/get_driver_daily_log`, {
        method: 'POST',
        body: JSON.stringify({
            driver_id_filter: driverId,
            date_filter: new Date(startTs).toISOString()
        }),
    });

    return data
        .filter(row => new Date(row.timestamp).getTime() <= endTs)
        .map((row) => ({
            id: row.submission_id,
            type: row.submission_type,
            timestamp: row.timestamp,
            farmer: {
                id: Number(row.farmer_id),
                name: row.farmer_name,
                code: row.farmer_code,
            },
            details: row.details,
        }));
};

export const fetchAdminReport = async (startDate: Date, endDate: Date, farmerId?: number): Promise<AdminReportRow[]> => {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const payload: any = {
        start_date: start.toISOString(),
        end_date: end.toISOString()
    };
    if (farmerId) {
        payload.farmer_id_filter = farmerId;
    }

    const data: AdminReportRow[] = await apiFetch(`${SUPABASE_URL}/rest/v1/rpc/get_admin_report`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return data;
};

export const fetchFarmerTransactions = async (farmerId: number) => {
    if (!isOnline()) return { milk: [], feed: [], quality: [] };
    const limit = 50;
    try {
        const [milk, feed, quality] = await Promise.all([
            apiFetch(`${SUPABASE_URL}/rest/v1/milk_submissions?select=*&farmer_id=eq.${farmerId}&order=timestamp.desc&limit=${limit}`),
            apiFetch(`${SUPABASE_URL}/rest/v1/feed_submissions?select=*,product:feed_products(name)&farmer_id=eq.${farmerId}&order=timestamp.desc&limit=${limit}`),
            apiFetch(`${SUPABASE_URL}/rest/v1/quality_submissions?select=*&farmer_id=eq.${farmerId}&order=timestamp.desc&limit=${limit}`)
        ]);

        return {
            milk: milk.map((m: any) => ({
                id: m.id,
                timestamp: new Date(m.timestamp).getTime(),
                updatedAt: m.updated_at ? new Date(m.updated_at).getTime() : undefined,
                farmerId: m.farmer_id,
                driverId: m.driver_id,
                shift: m.shift,
                weight: m.weight,
                images: m.images || [],
                audioNote: m.audio_note
            })),
            feed: feed.map((f: any) => ({
                id: f.id,
                timestamp: new Date(f.timestamp).getTime(),
                updatedAt: f.updated_at ? new Date(f.updated_at).getTime() : undefined,
                farmerId: f.farmer_id,
                driverId: f.driver_id,
                product: { id: f.product_id, name: f.product?.name || f.product_name },
                quantity: f.quantity,
                totalCost: f.total_cost,
                image: f.image,
                audioNote: f.audio_note
            })),
            quality: quality.map((q: any) => ({
                id: q.id,
                timestamp: new Date(q.timestamp).getTime(),
                updatedAt: q.updated_at ? new Date(q.updated_at).getTime() : undefined,
                farmerId: q.farmer_id,
                driverId: q.driver_id,
                fat: q.fat,
                snf: q.snf,
                density: q.density,
                water: q.water,
                images: q.images || [],
                audioNote: q.audio_note
            }))
        };
    } catch (e) {
        console.error("Failed to fetch farmer history:", e);
        return { milk: [], feed: [], quality: [] };
    }
}

export const loginDriver = async (mobileNumber: string): Promise<Driver | null> => {
    const data = await apiFetch(`${SUPABASE_URL}/rest/v1/drivers?select=id,name,mobile_number,preferred_language,icon_config&mobile_number=eq.${mobileNumber}&is_deleted=eq.false`);
    return data[0] || null;
}

export const fetchDashboardStats = async (shift: 'Morning' | 'Evening', dateStr?: string) => {
    const farmers = await fetchFarmers(shift, 'Active');
    const visitedFarmerIds = getFarmerIdsWithAnySubmission(dateStr);
    const allSubmissions = readAllSubmissions();

    const visitedFarmers = farmers.filter(s => visitedFarmerIds.has(s.id));
    const visitedCount = visitedFarmers.length;

    let totalMilk = 0;
    let totalFeedSold = 0;

    let dateString = dateStr;
    if (!dateString) {
        dateString = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    }

    const [y, m, d] = dateString.split('-').map(Number);
    const utcMidnight = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
    const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
    const startTs = utcMidnight - istOffsetMs;
    const endTs = startTs + (24 * 60 * 60 * 1000) - 1;

    for (const farmerId in allSubmissions) {
        const farmerSubmissions = allSubmissions[farmerId];
        farmerSubmissions.milk.forEach(milkSub => {
            if (milkSub.timestamp >= startTs && milkSub.timestamp <= endTs && milkSub.shift === shift) {
                const weight = parseFloat(milkSub.weight);
                if (!isNaN(weight)) {
                    totalMilk += weight;
                }
            }
        });
        farmerSubmissions.feed.forEach(feedSub => {
            if (feedSub.timestamp >= startTs && feedSub.timestamp <= endTs) {
                totalFeedSold += (feedSub.quantity || 0);
            }
        });
    }

    const remainingFarmers = farmers.filter(s => !visitedFarmerIds.has(s.id));

    let pendingAssignments: FeedAssignment[] = [];
    if (isOnline()) {
        try {
            pendingAssignments = await fetchPendingAssignments();
        } catch (e) {
            console.warn("Failed to fetch pending deliveries stats", e);
        }
    }

    return {
        visitedCount,
        totalCount: farmers.length,
        totalMilk,
        totalFeedSold,
        remainingFarmers,
        visitedFarmers,
        pendingAssignments
    };
};

export const postMilkSubmission = async (payload: Omit<MilkProcessingPayload, 'jobId' | 'uid'>) => {
    const uid = generateUUID();
    const hasImages = payload.rawImages && payload.rawImages.length > 0;

    const submission: NewMilkSubmission = {
        uid: uid,
        farmerId: payload.farmer.id,
        driverId: payload.driverId,
        shift: payload.shift,
        weight: payload.manualWeight || '0',
        images: [],
        audioNote: payload.audioNote,
        createdAt: payload.timestamp
    };

    storageAddMilk(submission);

    if (hasImages) {
        const job: ProcessingJob = {
            type: 'milk',
            payload: {
                ...payload,
                jobId: generateUUID(),
                uid: uid,
            }
        };
        addJobToProcessingQueue(job);
    } else {
        addSubmissionToOutbox({ type: 'milk', payload: submission });
        attemptAutoSync();
    }
};

export const bulkImportMilkSubmissions = async (submissions: any[]) => {
    const milkPayloads = submissions.map(s => ({
        id: generateUUID(),
        farmer_id: s.farmer_id,
        driver_id: s.driver_id,
        timestamp: s.timestamp,
        weight: s.weight,
        shift: s.shift,
        audio_note: null,
        images: []
    }));

    if (milkPayloads.length > 0) {
        await apiFetch(`${SUPABASE_URL}/rest/v1/milk_submissions`, {
            method: 'POST',
            headers: { 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
            body: JSON.stringify(milkPayloads)
        });
    }

    const qualityPayloads = submissions
        .filter(s => s.fat || s.snf || s.density || s.water)
        .map(s => ({
            id: generateUUID(),
            farmer_id: s.farmer_id,
            driver_id: s.driver_id,
            timestamp: s.timestamp,
            fat: s.fat || '',
            snf: s.snf || '',
            density: s.density || '',
            water: s.water || '',
            images: [],
            audio_note: null
        }));

    if (qualityPayloads.length > 0) {
        await apiFetch(`${SUPABASE_URL}/rest/v1/quality_submissions`, {
            method: 'POST',
            headers: { 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
            body: JSON.stringify(qualityPayloads)
        });
    }
};

export const postFeedSubmission = async (submission: NewFeedSubmission) => {
    const submissionWithId = { ...submission, uid: submission.uid || generateUUID() };

    storageAddFeed(submissionWithId);
    addSubmissionToOutbox({ type: 'feed', payload: submissionWithId });
    attemptAutoSync();
};

export const postQualitySubmission = async (payload: Omit<QualityProcessingPayload, 'jobId' | 'uid'>) => {
    const uid = generateUUID();
    const hasImages = payload.rawImages && payload.rawImages.length > 0;

    const submission: NewQualitySubmission = {
        uid: uid,
        farmerId: payload.farmer.id,
        driverId: payload.driverId,
        images: [],
        audioNote: payload.audioNote,
        fat: payload.manualValues.fat || '',
        snf: payload.manualValues.snf || '',
        density: payload.manualValues.density || '',
        water: payload.manualValues.water || '',
        createdAt: payload.timestamp
    };

    storageAddQuality(submission);

    if (hasImages) {
        const job: ProcessingJob = {
            type: 'quality',
            payload: {
                ...payload,
                jobId: generateUUID(),
                uid: uid,
            }
        };
        addJobToProcessingQueue(job);
    } else {
        addSubmissionToOutbox({ type: 'quality', payload: submission });
        attemptAutoSync();
    }
};

export const wipeAllData = async () => {
    return apiFetch(`${SUPABASE_URL}/rest/v1/rpc/wipe_all_data`, {
        method: 'POST',
    });
};

export const fetchUnreadAlerts = (): Promise<AdminAlert[]> => {
    if (!isOnline()) return Promise.resolve([]);
    return apiFetch(`${SUPABASE_URL}/rest/v1/admin_alerts?select=*&is_read=eq.false&order=created_at.desc`);
};

export const markAlertsAsRead = (alertIds: number[]) => {
    if (alertIds.length === 0) return Promise.resolve();
    return apiFetch(`${SUPABASE_URL}/rest/v1/admin_alerts?id=in.(${alertIds.join(',')})`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ is_read: true }),
    });
};

export const syncPendingSubmissions = async (): Promise<number> => {
    if (!isOnline()) throw new Error("Cannot sync while offline.");
    if (isSyncing) return 0;

    isSyncing = true;
    try {
        const outbox = getPendingSubmissions();
        if (outbox.length === 0) {
            isSyncing = false;
            return 0;
        }

        let outboxModified = false;
        const secureOutbox = outbox.map(item => {
            if (!item.payload.uid) {
                item.payload.uid = generateUUID();
                outboxModified = true;
            }
            return item;
        });

        if (outboxModified) {
            saveOutbox(secureOutbox);
        }

        const milkPayloads = secureOutbox
            .filter(s => s.type === 'milk')
            .map(s => {
                const p = s.payload as NewMilkSubmission;
                return {
                    id: p.uid,
                    farmer_id: p.farmerId,
                    driver_id: p.driverId,
                    timestamp: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
                    weight: p.weight,
                    images: p.images,
                    audio_note: p.audioNote,
                    shift: p.shift
                };
            });

        const feedPayloads = secureOutbox
            .filter(s => s.type === 'feed')
            .map(s => {
                const p = s.payload as NewFeedSubmission;
                return {
                    id: p.uid,
                    farmer_id: p.farmerId,
                    driver_id: p.driverId,
                    timestamp: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
                    product_id: p.product.id,
                    product_name: p.product.name,
                    quantity: p.quantity,
                    image: p.image,
                    audio_note: p.audioNote,
                    price_per_unit: p.pricePerUnit,
                    total_cost: p.totalCost,
                };
            });

        const qualityPayloads = secureOutbox
            .filter(s => s.type === 'quality')
            .map(s => {
                const p = s.payload as NewQualitySubmission;
                return {
                    id: p.uid,
                    farmer_id: p.farmerId,
                    driver_id: p.driverId,
                    timestamp: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
                    fat: p.fat,
                    snf: p.snf,
                    density: p.density,
                    water: p.water,
                    images: p.images,
                    audio_note: p.audioNote
                };
            });

        const promises: Promise<any>[] = [];

        const options = {
            method: 'POST',
            headers: { 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
        };

        if (milkPayloads.length > 0) {
            promises.push(apiFetch(`${SUPABASE_URL}/rest/v1/milk_submissions`, {
                ...options,
                body: JSON.stringify(milkPayloads)
            }));
        }
        if (feedPayloads.length > 0) {
            promises.push(apiFetch(`${SUPABASE_URL}/rest/v1/feed_submissions`, {
                ...options,
                body: JSON.stringify(feedPayloads)
            }));
        }
        if (qualityPayloads.length > 0) {
            promises.push(apiFetch(`${SUPABASE_URL}/rest/v1/quality_submissions`, {
                ...options,
                body: JSON.stringify(qualityPayloads)
            }));
        }

        await Promise.all(promises);

        clearOutbox();
        isSyncing = false;
        return outbox.length;
    } catch (error) {
        isSyncing = false;
        throw error;
    }
}

export const attemptAutoSync = async () => {
    if (isOnline() && !isSyncing) {
        if (getPendingSubmissions().length > 0) {
            try {
                console.log("Auto-syncing...");
                await syncPendingSubmissions();
                console.log("Auto-sync complete.");
            } catch (e) {
                console.warn("Auto-sync failed silently:", e);
            }
        }
    }
}

export const fetchPendingAssignments = async (): Promise<FeedAssignment[]> => {
    if (!isOnline()) return [];
    try {
        return await apiFetch(`${SUPABASE_URL}/rest/v1/feed_assignments?select=*,farmer:farmers(name,code),product:feed_products(name,image_url)&status=eq.Pending&order=created_at.desc`);
    } catch (error) {
        console.error("Failed to fetch assignments:", error);
        return [];
    }
};

export const assignFeed = async (farmerId: number, productId: number, quantity: number): Promise<FeedAssignment> => {
    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    const payload = {
        farmer_id: farmerId,
        product_id: productId,
        quantity: quantity,
        status: 'Pending',
        otp: otp
    };

    const response = await apiFetch(`${SUPABASE_URL}/rest/v1/feed_assignments`, {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify(payload),
    });
    return response[0];
};

export const verifyFeedDelivery = async (assignmentId: string, driverId: number, userOtp: string): Promise<boolean> => {
    const data = await apiFetch(`${SUPABASE_URL}/rest/v1/feed_assignments?id=eq.${assignmentId}&select=*`);
    const assignment = data[0];

    if (!assignment) throw new Error("Assignment not found");
    if (assignment.otp !== userOtp) throw new Error("Invalid OTP");
    if (assignment.status !== 'Pending') throw new Error("Already delivered");

    await apiFetch(`${SUPABASE_URL}/rest/v1/feed_assignments?id=eq.${assignmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Delivered', delivered_at: new Date().toISOString() })
    });

    const productData = await apiFetch(`${SUPABASE_URL}/rest/v1/feed_products?id=eq.${assignment.product_id}&select=*`);
    const product = productData[0];

    const now = Date.now();
    const submissionId = generateUUID();

    const submissionPayload = {
        id: submissionId,
        farmer_id: assignment.farmer_id,
        driver_id: driverId,
        timestamp: new Date(now).toISOString(),
        product_id: assignment.product_id,
        product_name: product ? product.name : 'Unknown Product',
        quantity: assignment.quantity,
        image: null,
        audio_note: null,
        price_per_unit: product ? product.price : 0,
        total_cost: product ? (product.price * assignment.quantity) : 0
    };

    await apiFetch(`${SUPABASE_URL}/rest/v1/feed_submissions`, {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
        body: JSON.stringify(submissionPayload)
    });

    const localSubmission: NewFeedSubmission = {
        uid: submissionId,
        farmerId: assignment.farmer_id,
        driverId: driverId,
        product: {
            id: assignment.product_id,
            name: product ? product.name : 'Unknown Product',
            image_url: product ? product.image_url : '',
            price: product ? product.price : 0
        },
        quantity: assignment.quantity,
        image: null,
        audioNote: null,
        pricePerUnit: product ? product.price : 0,
        totalCost: product ? (product.price * assignment.quantity) : 0,
        createdAt: now
    };
    storageAddFeed(localSubmission);

    return true;
};
