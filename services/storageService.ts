
import type {
    MilkSubmission,
    FeedSubmission,
    QualitySubmission,
    NewMilkSubmission,
    NewFeedSubmission,
    NewQualitySubmission,
    PendingSubmission,
    ProcessingJob,
    Farmer,
    DailyLogSubmission
} from '../types';

const SUBMISSIONS_KEY = 'dairyAppSubmissions';
const OUTBOX_KEY = 'dairyAppOutbox';
const PROCESSING_QUEUE_KEY = 'dairyAppProcessingQueue';
const FARMERS_CACHE_KEY = 'dairyAppFarmers';
const LOCATION_CANDIDATES_KEY = 'dairyAppLocationCandidates';

// --- Utils ---

export const generateUUID = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        try {
            return crypto.randomUUID();
        } catch (e) {
            // Fallback
        }
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

interface Submissions {
  milk: MilkSubmission[];
  feed: FeedSubmission[];
  quality: QualitySubmission[];
}

type AllSubmissions = Record<number, Submissions>;

// --- Main Submissions Storage ---

export const readAllSubmissions = (): AllSubmissions => {
  try {
    const data = localStorage.getItem(SUBMISSIONS_KEY);
    return data ? JSON.parse(data) : {};
  } catch (error) {
    console.error("Failed to read from localStorage", error);
    return {};
  }
};

const writeAllSubmissions = (data: AllSubmissions) => {
  try {
    localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Failed to write to localStorage", error);
  }
};

// --- Outbox (Pending Submissions) Storage ---

export const getPendingSubmissions = (): PendingSubmission[] => {
    try {
        const data = localStorage.getItem(OUTBOX_KEY);
        return data ? JSON.parse(data) : [];
    } catch (error) {
        console.error("Failed to read outbox from localStorage", error);
        return [];
    }
};

export const saveOutbox = (data: PendingSubmission[]) => {
    try {
        localStorage.setItem(OUTBOX_KEY, JSON.stringify(data));
    } catch (error) {
        console.error("Failed to write outbox to localStorage", error);
    }
}

export const addSubmissionToOutbox = (submission: PendingSubmission) => {
    try {
        const outbox = getPendingSubmissions();
        outbox.push(submission);
        saveOutbox(outbox);
    } catch (e) {
        if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
            console.warn("Storage full! Attempting to save submission without images.");
            const liteSubmission = JSON.parse(JSON.stringify(submission));

            if (liteSubmission.type === 'milk') {
                (liteSubmission.payload as NewMilkSubmission).images = [];
            } else if (liteSubmission.type === 'quality') {
                (liteSubmission.payload as NewQualitySubmission).images = [];
            } else if (liteSubmission.type === 'feed') {
                (liteSubmission.payload as NewFeedSubmission).image = null;
            }

            const outbox = getPendingSubmissions();
            outbox.push(liteSubmission);
            saveOutbox(outbox);
        } else {
            throw e;
        }
    }
};

export const clearOutbox = () => {
    saveOutbox([]);
};

export const getPendingSubmissionsCount = (): number => {
    return getPendingSubmissions().length;
};

// --- Background Processing Queue ---

const getProcessingQueue = (): ProcessingJob[] => {
    try {
        const data = localStorage.getItem(PROCESSING_QUEUE_KEY);
        return data ? JSON.parse(data) : [];
    } catch (error) {
        console.error("Failed to read processing queue from localStorage", error);
        return [];
    }
};

const writeProcessingQueue = (jobs: ProcessingJob[]) => {
    try {
        localStorage.setItem(PROCESSING_QUEUE_KEY, JSON.stringify(jobs));
    } catch (error) {
        console.error("Failed to write processing queue to localStorage", error);
        if (error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
             console.warn("Storage full. Stripping images from processing queue to save metadata.");
             const leanJobs = jobs.map(job => {
                 const leanPayload = { ...job.payload };
                 if ('rawImages' in leanPayload) {
                     leanPayload.rawImages = [];
                 }
                 return { ...job, payload: leanPayload };
             });
             try {
                 localStorage.setItem(PROCESSING_QUEUE_KEY, JSON.stringify(leanJobs));
             } catch (e2) {
                 console.error("Critical: Even lean queue could not be saved.", e2);
             }
        }
    }
};

export const addJobToProcessingQueue = (job: ProcessingJob) => {
    const queue = getProcessingQueue();
    queue.push(job);
    writeProcessingQueue(queue);
};

export const peekFirstJobFromQueue = (): ProcessingJob | null => {
    const queue = getProcessingQueue();
    if (queue.length === 0) {
        return null;
    }
    return queue[0];
};

export const updateFirstJobInQueue = (updatedJob: ProcessingJob) => {
    const queue = getProcessingQueue();
    if (queue.length === 0) return;

    queue[0] = updatedJob;
    writeProcessingQueue(queue);
};

export const removeFirstJobFromQueue = () => {
    const queue = getProcessingQueue();
    if (queue.length === 0) return;
    queue.shift();
    writeProcessingQueue(queue);
};

// --- Public API ---

export const getSubmissionsForFarmer = (farmerId: number): Submissions => {
  const allSubmissions = readAllSubmissions();
  const raw = (allSubmissions[farmerId] || {}) as any;
  const submissions: Submissions = {
      milk: Array.isArray(raw.milk) ? raw.milk : [],
      feed: Array.isArray(raw.feed) ? raw.feed : [],
      quality: Array.isArray(raw.quality) ? raw.quality : [],
  };

  // --- MERGE PROCESSING QUEUE ITEMS ---
  const processingQueue = getProcessingQueue();
  processingQueue.forEach(job => {
      if (job.payload.farmer.id === farmerId) {
          if (job.type === 'milk') {
              submissions.milk.unshift({
                  id: job.payload.uid || job.payload.jobId,
                  timestamp: job.payload.timestamp,
                  farmerId: farmerId,
                  driverId: job.payload.driverId,
                  shift: job.payload.shift,
                  weight: job.payload.manualWeight || 'Processing...',
                  images: [],
                  audioNote: null,
                  isProcessing: true
              });
          } else if (job.type === 'quality') {
              const v = job.payload.manualValues;
              submissions.quality.unshift({
                  id: job.payload.uid || job.payload.jobId,
                  timestamp: job.payload.timestamp,
                  farmerId: farmerId,
                  driverId: job.payload.driverId,
                  fat: v.fat || '',
                  snf: v.snf || '',
                  density: v.density || '',
                  water: v.water || '',
                  images: [],
                  audioNote: null,
                  isProcessing: true
              });
          }
      }
  });

  submissions.milk.sort((a: MilkSubmission, b: MilkSubmission) => b.timestamp - a.timestamp);
  submissions.feed.sort((a: FeedSubmission, b: FeedSubmission) => b.timestamp - a.timestamp);
  submissions.quality.sort((a: QualitySubmission, b: QualitySubmission) => b.timestamp - a.timestamp);

  return submissions;
};

export const removeSubmissionFromLocal = (id: string, farmerId: number): boolean => {
    let wasPending = false;

    // 1. Remove from Outbox
    const outbox = getPendingSubmissions();
    const newOutbox = outbox.filter(item => {
        const uid = (item.payload as any).uid || (item.payload as any).id;
        if (uid === id) wasPending = true;
        return uid !== id;
    });
    if (outbox.length !== newOutbox.length) {
        saveOutbox(newOutbox);
    }

    // 2. Remove from Processing Queue
    const queue = getProcessingQueue();
    const newQueue = queue.filter(job => {
        const uid = job.payload.uid || job.payload.jobId;
        if (uid === id) wasPending = true;
        return uid !== id;
    });
    if (queue.length !== newQueue.length) {
        writeProcessingQueue(newQueue);
    }

    // 3. Remove from Local History Cache
    const allSubmissions = readAllSubmissions();
    const sub = allSubmissions[farmerId];
    if (sub) {
        let changed = false;
        if (sub.milk && sub.milk.some(s => s.id === id)) {
            sub.milk = sub.milk.filter(s => s.id !== id);
            changed = true;
        }
        if (sub.feed && sub.feed.some(s => s.id === id)) {
            sub.feed = sub.feed.filter(s => s.id !== id);
            changed = true;
        }
        if (sub.quality && sub.quality.some(s => s.id === id)) {
            sub.quality = sub.quality.filter(s => s.id !== id);
            changed = true;
        }
        if (changed) {
            allSubmissions[farmerId] = sub;
            writeAllSubmissions(allSubmissions);
        }
    }

    return wasPending;
}

export const updateSubmissionInLocal = (
    farmerId: number,
    type: 'milk' | 'feed' | 'quality',
    id: string,
    updates: any
) => {
    const allSubmissions = readAllSubmissions();
    const sub = allSubmissions[farmerId];
    if (!sub) return;

    let changed = false;

    if (type === 'milk' && sub.milk) {
        const index = sub.milk.findIndex(s => s.id === id);
        if (index !== -1) {
            sub.milk[index] = { ...sub.milk[index], ...updates };
            changed = true;
        }
    } else if (type === 'feed' && sub.feed) {
        const index = sub.feed.findIndex(s => s.id === id);
        if (index !== -1) {
            sub.feed[index] = { ...sub.feed[index], ...updates };
            changed = true;
        }
    } else if (type === 'quality' && sub.quality) {
        const index = sub.quality.findIndex(s => s.id === id);
        if (index !== -1) {
            sub.quality[index] = { ...sub.quality[index], ...updates };
            changed = true;
        }
    }

    if (changed) {
        allSubmissions[farmerId] = sub;
        writeAllSubmissions(allSubmissions);
    }
}

export const getFarmerIdsWithMilkSubmissions = (): Set<number> => {
    const allSubmissions = readAllSubmissions();
    const ids = new Set<number>();

    for (const farmerId in allSubmissions) {
        if (allSubmissions[farmerId]?.milk?.length > 0) {
            ids.add(Number(farmerId));
        }
    }

    const processingQueue = getProcessingQueue();
    for (const job of processingQueue) {
        if (job.type === 'milk') {
            ids.add(job.payload.farmer.id);
        }
    }

    return ids;
}

// HARDCODED IST LOGIC (UTC+05:30)
const getTimeRange = (dateStr?: string) => {
    let targetDateStr = dateStr;
    if (!targetDateStr) {
        // Default to Today in IST
        targetDateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    }

    // targetDateStr is "YYYY-MM-DD"
    const [y, m, d] = targetDateStr.split('-').map(Number);

    // Construct UTC Midnight for the given date
    const utcMidnight = Date.UTC(y, m - 1, d, 0, 0, 0, 0);

    // IST Offset: 5 hours 30 minutes in milliseconds
    const istOffsetMs = (5 * 60 + 30) * 60 * 1000;

    // Start of day in IST (e.g., 00:00 IST) corresponds to (Previous Day 18:30 UTC)
    // So we subtract the offset from UTC midnight of the target day.
    const start = utcMidnight - istOffsetMs;

    // End is 24 hours later minus 1ms
    const end = start + (24 * 60 * 60 * 1000) - 1;

    return { start, end };
}

export const getFarmerIdsWithMilkSubmissionsForShift = (shift: 'Morning' | 'Evening', dateStr?: string): Set<number> => {
    const allSubmissions = readAllSubmissions();
    const ids = new Set<number>();

    const { start, end } = getTimeRange(dateStr);

    for (const farmerId in allSubmissions) {
        const farmerSubs = allSubmissions[farmerId];
        if (farmerSubs?.milk?.some(sub => sub.shift === shift && sub.timestamp >= start && sub.timestamp <= end)) {
            ids.add(Number(farmerId));
        }
    }

    const processingQueue = getProcessingQueue();
    for (const job of processingQueue) {
        if (job.type === 'milk' && job.payload.shift === shift && job.payload.timestamp >= start && job.payload.timestamp <= end) {
            ids.add(job.payload.farmer.id);
        }
    }

    return ids;
}

export const getFarmerIdsWithQualitySubmissionsForDate = (dateStr?: string): Set<number> => {
    const allSubmissions = readAllSubmissions();
    const ids = new Set<number>();

    const { start, end } = getTimeRange(dateStr);

    for (const farmerId in allSubmissions) {
        const farmerSubs = allSubmissions[farmerId];
        if (farmerSubs?.quality?.some(sub => sub.timestamp >= start && sub.timestamp <= end)) {
            ids.add(Number(farmerId));
        }
    }

    const processingQueue = getProcessingQueue();
    for (const job of processingQueue) {
        if (job.type === 'quality' && job.payload.timestamp >= start && job.payload.timestamp <= end) {
            ids.add(job.payload.farmer.id);
        }
    }

    return ids;
}

export const getFarmerIdsWithAnySubmission = (dateStr?: string): Set<number> => {
    const allSubmissions = readAllSubmissions();
    const ids = new Set<number>();

    let start: number, end: number;
    if (dateStr) {
        const range = getTimeRange(dateStr);
        start = range.start;
        end = range.end;
    }

    const isInRange = (ts: number) => {
        if (!dateStr) return true; // If no date provided, assume all time (legacy behavior) or just check existance
        return ts >= start && ts <= end;
    }

    for (const farmerId in allSubmissions) {
        const s = allSubmissions[farmerId];
        const hasMilk = s?.milk?.some(sub => isInRange(sub.timestamp));
        const hasFeed = s?.feed?.some(sub => isInRange(sub.timestamp));
        const hasQuality = s?.quality?.some(sub => isInRange(sub.timestamp));

        if (hasMilk || hasFeed || hasQuality) {
            ids.add(Number(farmerId));
        }
    }

    const processingQueue = getProcessingQueue();
    for (const job of processingQueue) {
        if (isInRange(job.payload.timestamp)) {
            ids.add(job.payload.farmer.id);
        }
    }

    return ids;
}


export const addMilkCollection = (submission: NewMilkSubmission) => {
    const allSubmissions = readAllSubmissions();
    const farmerSubmissions = allSubmissions[submission.farmerId] || { milk: [], feed: [], quality: [] };

    const newSubmission: MilkSubmission = {
        ...submission,
        id: submission.uid || generateUUID(),
        timestamp: submission.createdAt || Date.now(),
        images: []
    };

    farmerSubmissions.milk = [newSubmission, ...(farmerSubmissions.milk || [])];
    farmerSubmissions.feed = farmerSubmissions.feed || [];
    farmerSubmissions.quality = farmerSubmissions.quality || [];

    allSubmissions[submission.farmerId] = farmerSubmissions;

    writeAllSubmissions(allSubmissions);
}

export const addFeedSale = (submission: NewFeedSubmission) => {
    const allSubmissions = readAllSubmissions();
    const farmerSubmissions = allSubmissions[submission.farmerId] || { milk: [], feed: [], quality: [] };

    const newSubmission: FeedSubmission = {
        ...submission,
        id: submission.uid || generateUUID(),
        timestamp: submission.createdAt || Date.now(),
        product: { id: submission.product.id, name: submission.product.name },
        image: null,
        // Explicitly ensure totalCost is saved
        totalCost: submission.totalCost || 0,
        pricePerUnit: submission.pricePerUnit || 0
    };

    farmerSubmissions.feed = [newSubmission, ...(farmerSubmissions.feed || [])];
    farmerSubmissions.milk = farmerSubmissions.milk || [];
    farmerSubmissions.quality = farmerSubmissions.quality || [];

    allSubmissions[submission.farmerId] = farmerSubmissions;

    writeAllSubmissions(allSubmissions);
}

export const addQualityCheck = (submission: NewQualitySubmission) => {
    const allSubmissions = readAllSubmissions();
    const farmerSubmissions = allSubmissions[submission.farmerId] || { milk: [], feed: [], quality: [] };

    const newSubmission: QualitySubmission = {
        ...submission,
        id: submission.uid || generateUUID(),
        timestamp: submission.createdAt || Date.now(),
        images: []
    };

    farmerSubmissions.quality = [newSubmission, ...(farmerSubmissions.quality || [])];
    farmerSubmissions.milk = farmerSubmissions.milk || [];
    farmerSubmissions.feed = farmerSubmissions.feed || [];

    allSubmissions[submission.farmerId] = farmerSubmissions;

    writeAllSubmissions(allSubmissions);
}

export const getDailyLogForDriverFromLocal = (driverId: number, date: Date = new Date()): DailyLogSubmission[] => {
    try {
        const farmersData = localStorage.getItem(FARMERS_CACHE_KEY);
        const allFarmers: Farmer[] = farmersData ? JSON.parse(farmersData) : [];
        const farmerMap = new Map<number, { id: number; name: string; code: string }>();
        allFarmers.forEach(f => farmerMap.set(f.id, { id: f.id, name: f.name, code: f.code }));

        const dailyLog: DailyLogSubmission[] = [];

        // Use IST logic to filter local storage for the log as well
        // Convert the Date object to YYYY-MM-DD string in IST first
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${d}`;

        const { start: startTime, end: endTime } = getTimeRange(dateStr);

        const getFarmerInfo = (id: number) => {
            return farmerMap.get(id) || { id, name: `Unknown Farmer (${id})`, code: '???' };
        };

        const allSubmissions = readAllSubmissions();
        const isWithinRange = (ts: number) => ts >= startTime && ts <= endTime;

        for (const farmerIdStr in allSubmissions) {
            const farmerId = parseInt(farmerIdStr, 10);
            const farmerDetails = getFarmerInfo(farmerId);
            const farmerSubmissions = allSubmissions[farmerId];

            if (Array.isArray(farmerSubmissions.milk)) {
                farmerSubmissions.milk.filter(s => s.driverId === driverId && isWithinRange(s.timestamp)).forEach(s => {
                    dailyLog.push({ id: s.id, type: 'Milk', timestamp: new Date(s.timestamp).toISOString(), farmer: farmerDetails, details: { shift: s.shift, weight: s.weight } });
                });
            }
            if (Array.isArray(farmerSubmissions.feed)) {
                farmerSubmissions.feed.filter(s => s.driverId === driverId && isWithinRange(s.timestamp)).forEach(s => {
                    dailyLog.push({ id: s.id, type: 'Feed', timestamp: new Date(s.timestamp).toISOString(), farmer: farmerDetails, details: { product_name: s.product.name, quantity: s.quantity, total_cost: s.totalCost } });
                });
            }
            if (Array.isArray(farmerSubmissions.quality)) {
                farmerSubmissions.quality.filter(s => s.driverId === driverId && isWithinRange(s.timestamp)).forEach(s => {
                    dailyLog.push({ id: s.id, type: 'Quality', timestamp: new Date(s.timestamp).toISOString(), farmer: farmerDetails, details: { fat: s.fat, snf: s.snf, density: s.density, water: s.water } });
                });
            }
        }

        const processingQueue = getProcessingQueue();
        const queuedJobs = processingQueue.filter(j => j.payload.driverId === driverId && isWithinRange(j.payload.timestamp));

        queuedJobs.forEach(job => {
            const farmerDetails = {
                id: job.payload.farmer.id,
                name: job.payload.farmer.name,
                code: job.payload.farmer.code
            };

            if (job.type === 'milk') {
                const weightDisplay = job.payload.manualWeight && parseFloat(job.payload.manualWeight) > 0
                    ? job.payload.manualWeight
                    : 'Processing...';

                dailyLog.push({
                    id: job.payload.uid || job.payload.jobId,
                    type: 'Milk',
                    timestamp: new Date(job.payload.timestamp).toISOString(),
                    farmer: farmerDetails,
                    details: {
                        shift: job.payload.shift,
                        weight: weightDisplay,
                    }
                });
            } else if (job.type === 'quality') {
                const v = job.payload.manualValues;
                const hasValues = v.fat || v.snf;

                dailyLog.push({
                    id: job.payload.uid || job.payload.jobId,
                    type: 'Quality',
                    timestamp: new Date(job.payload.timestamp).toISOString(),
                    farmer: farmerDetails,
                    details: {
                        fat: hasValues ? v.fat : 'Processing...',
                        snf: hasValues ? v.snf : 'Processing...',
                        density: hasValues ? v.density : 'Processing...',
                        water: hasValues ? v.water : 'Processing...'
                    }
                });
            }
        });

        dailyLog.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        return dailyLog;
    } catch (error) {
        console.error("Failed to get daily log from local storage", error);
        return [];
    }
};

export const clearTransactionData = () => {
    try {
        localStorage.removeItem(SUBMISSIONS_KEY);
        localStorage.removeItem(OUTBOX_KEY);
        localStorage.removeItem(PROCESSING_QUEUE_KEY);
        localStorage.removeItem(LOCATION_CANDIDATES_KEY);
        console.log("Local transaction data cleared.");
    } catch (error) {
        console.error("Failed to clear local transaction data", error);
    }
};

// --- Location Candidates for Auto-Geotagging ---

export const addLocationCandidate = (farmerId: number, location: {lat: number, lng: number}) => {
    try {
        const all = JSON.parse(localStorage.getItem(LOCATION_CANDIDATES_KEY) || '{}');
        const candidates = all[farmerId] || [];
        candidates.push(location);

        if (candidates.length > 20) {
            candidates.splice(0, candidates.length - 20);
        }

        all[farmerId] = candidates;
        localStorage.setItem(LOCATION_CANDIDATES_KEY, JSON.stringify(all));
        return candidates;
    } catch { return []; }
}

export const clearLocationCandidates = (farmerId: number) => {
     try {
        const all = JSON.parse(localStorage.getItem(LOCATION_CANDIDATES_KEY) || '{}');
        if (all[farmerId]) {
            delete all[farmerId];
            localStorage.setItem(LOCATION_CANDIDATES_KEY, JSON.stringify(all));
        }
    } catch { }
}
