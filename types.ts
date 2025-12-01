
// FIX: The original file had a circular dependency by importing from itself.
// The content has been replaced with the correct type definitions.
export interface Farmer {
  id: number;
  created_at?: string;
  name: string;
  code: string;
  mobile_number?: string;
  address?: string;
  village?: string; // Added for Indian context
  shifts: ('Morning' | 'Evening')[];
  lat?: number;
  lng?: number;
  status: 'Active' | 'Inactive';
  last_submission_date?: string;
  image_url?: string;
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;
  credit_limit?: number; // Added for credit control
  credit_mode?: 'Manual' | 'Auto'; // Added for dynamic credit
  cattle_type?: 'Cow' | 'Buffalo'; // Added for Standard Rate calculation
  is_deleted?: boolean; // Soft delete flag
}

export interface FeedProduct {
  id: number;
  name: string;
  image_url: string;
  price: number;
  is_deleted?: boolean; // Soft delete flag
}

export interface Driver {
  id: number;
  created_at?: string;
  name: string;
  mobile_number: string;
  preferred_language?: string;
  icon_config?: { [key: string]: string };
  is_deleted?: boolean; // Soft delete flag
}

// Defines a single step in the rate calculation
export interface RateSlab {
    cutoff: number; // The limit for this slab (e.g. up to 4.0 Fat)
    rate: number;   // Price adjustment per 0.1 unit within this slab
}

export type RateCalculationMethod = 'StandardSlab' | 'FatOnly' | 'FixedFatSnf' | 'TotalSolids' | 'ClrOnly' | 'LiterOnly';

export interface MilkRates {
  // Method Selection
  calculationMethod: RateCalculationMethod;

  // Method 1: Advanced Slab-Based Rates (Existing)
  // Arrays of slabs for progressive calculation
  fatSlabsPositive: RateSlab[]; // Increments above Std
  fatSlabsNegative: RateSlab[]; // Deductions below Std
  snfSlabsPositive: RateSlab[]; // Increments above Std
  snfSlabsNegative: RateSlab[]; // Deductions below Std

  // Cutoffs
  snfMaxCap: number; // e.g. 8.7 (No increment after this)

  // Cow Standards
  cowPrice: number;
  cowFatStd: number; // e.g. 3.5
  cowSnfStd: number; // e.g. 8.5

  // Buffalo Standards
  buffaloPrice: number;
  buffaloFatStd: number; // e.g. 6.0
  buffaloSnfStd: number; // e.g. 8.5 or 9.0

  // Method 2: FAT Only
  fatOnlyRate: number; // Rate per Fat Unit (e.g. 7.5 per fat)

  // Method 3: Fixed FAT + SNF (Linear)
  fixedBasePrice: number;
  fixedFatRate: number; // Rate per 1 Fat
  fixedSnfRate: number; // Rate per 1 SNF

  // Method 4: Total Solids
  tsRate: number; // Rate per 1 unit of (Fat + SNF)

  // Method 5: CLR Only
  clrOnlyRate: number; // Rate per 1 unit of CLR/Density

  // Method 6: Liter Only
  literOnlyRate: number; // Fixed price per liter regardless of quality
}

export interface AppSettings {
  showTotalMilkOnDashboard: boolean;
  allowFileUploads: boolean;
  autoDownloadImages: boolean;
  appName: string;
  appLogoUrl: string | null;
  // Credit Control Settings
  enableCreditCheck: boolean;
  creditLookbackDays: number;
  creditMilkPrice: number;
  creditRatio: number;
  // Rates
  milkRates: MilkRates;
}

export interface TelegramSettings {
  botToken: string;
  chatId: string;
}

export interface AdminAlert {
    id: number;
    created_at: string;
    message: string;
    is_read: boolean;
    farmer_id: number | null;
}

export interface AuditLogEntry {
    id: number;
    table_name: string;
    record_id: string;
    action: 'INSERT' | 'UPDATE' | 'DELETE' | 'SOFT_DELETE';
    changed_data: any;
    timestamp: string;
}

export interface NewMilkSubmission {
  uid?: string; // Idempotency Key for Deduplication
  farmerId: number;
  driverId: number;
  shift: 'Morning' | 'Evening';
  weight: string;
  images: string[];
  audioNote: string | null;
  createdAt?: number; // Added for sync consistency
}

export interface MilkSubmission extends NewMilkSubmission {
  id: string;
  timestamp: number;
  updatedAt?: number; // For "Edited" status
  isProcessing?: boolean; // UI Flag for pending queue items
}

export interface NewFeedSubmission {
  uid?: string; // Idempotency Key for Deduplication
  farmerId: number;
  driverId: number;
  product: FeedProduct;
  quantity: number;
  image: string | null;
  audioNote: string | null;
  pricePerUnit?: number;
  totalCost?: number;
  createdAt?: number; // Added for sync consistency
}

export interface FeedSubmission {
  id: string;
  timestamp: number;
  updatedAt?: number; // For "Edited" status
  farmerId: number;
  driverId: number;
  product: { id: number; name: string };
  quantity: number;
  image: string | null;
  audioNote: string | null;
  pricePerUnit?: number;
  totalCost?: number;
  isProcessing?: boolean; // UI Flag for pending queue items
}

export interface NewQualitySubmission {
  uid?: string; // Idempotency Key for Deduplication
  farmerId: number;
  driverId: number;
  images: string[];
  audioNote: string | null;
  fat: string;
  snf: string;
  density: string; // Changed from acidity
  water: string;
  createdAt?: number; // Added for sync consistency
}

export interface QualitySubmission extends NewQualitySubmission {
  id: string;
  timestamp: number;
  updatedAt?: number; // For "Edited" status
  isProcessing?: boolean; // UI Flag for pending queue items
}

export type PendingSubmission =
  | { type: 'milk'; payload: NewMilkSubmission }
  | { type: 'feed'; payload: NewFeedSubmission }
  | { type: 'quality'; payload: NewQualitySubmission };

export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

// --- Background Processing Queue Types ---

export interface MilkProcessingPayload {
  jobId: string;
  uid?: string; // Added: Pre-generated ID for consistency
  farmer: Farmer;
  driverId: number;
  shift: 'Morning' | 'Evening';
  rawImages: { id: string; base64: string }[];
  audioNote: string | null;
  manualWeight: string;
  location: { lat: number; lng: number } | null;
  timestamp: number; // for watermarking
  prompt: string; // for Gemini API
  appSettings: AppSettings;
}

export interface QualityProcessingPayload {
  jobId: string;
  uid?: string; // Added: Pre-generated ID for consistency
  farmer: Farmer;
  driverId: number;
  shift: 'Morning' | 'Evening';
  rawImages: { id: string; base64: string }[];
  audioNote: string | null;
  manualValues: {
    fat: string;
    snf: string;
    density: string; // Changed from acidity
    water: string;
  };
  location: { lat: number; lng: number } | null;
  timestamp: number; // for watermarking
  prompt: string; // for Gemini API
  appSettings: AppSettings;
}

export type ProcessingJob =
  | { type: 'milk'; payload: MilkProcessingPayload; retryCount?: number; }
  | { type: 'quality'; payload: QualityProcessingPayload; retryCount?: number; };

// --- Report Types ---
export interface AdminReportRow {
    submission_id: string;
    submission_type: 'Milk' | 'Feed' | 'Quality';
    timestamp: string;
    farmer_name: string;
    farmer_code: string;
    driver_name: string;
    details: {
        shift?: 'Morning' | 'Evening';
        weight?: string;
        product_name?: string;
        quantity?: number;
        total_cost?: number;
        fat?: string;
        snf?: string;
        density?: string; // Changed from acidity
        water?: string;
    };
}

export interface DailyLogSubmission {
    id: string;
    type: 'Milk' | 'Feed' | 'Quality';
    timestamp: string;
    farmer: { id: number, name: string, code: string };
    details: AdminReportRow['details'];
    verified?: boolean;
}

export interface FeedAssignment {
    id: string;
    created_at: string;
    farmer_id: number;
    product_id: number;
    quantity: number;
    status: 'Pending' | 'Delivered';
    otp: string;
    farmer?: Farmer;
    product?: FeedProduct;
}
