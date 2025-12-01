
// ... (imports remain same)
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { fetchDriverDailyLog } from '../services/apiService';
import { getDailyLogForDriverFromLocal } from '../services/storageService';
import type { DailyLogSubmission, FeedSubmission, MilkSubmission, QualitySubmission, AppSettings } from '../types';
import { SpinnerIcon, UserIcon, FeedIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, ArrowLeftIcon, CloudCheckIcon, CloudArrowUpIcon, CalendarDaysIcon, ChevronRightIcon } from './icons/Icons';
import FarmerDetails from './SubscriberDetails';
import type { Farmer } from '../types';
import { fetchFarmers } from '../services/apiService';

interface DailyLogProps {
  onBack: () => void;
  currentDateStr: string; // Passed from parent (App.tsx)
  onDateChange: (dateStr: string) => void; // Callback to update global date
  appSettings: AppSettings | null;
}

// ... (FarmerActivityCard component and helper types remain same)

interface FarmerActivity {
    farmer: { id: number, name: string, code: string };
    milk: MilkSubmission[];
    quality: QualitySubmission[];
    feed: FeedSubmission[];
    timestamp: number; // Latest timestamp for sorting
    isVerified: boolean; // If at least one item in this group is verified
}

const isMilkDetails = (details: any): details is { weight: string; shift: string } => {
    return details && typeof details === 'object';
};

const isFeedDetails = (details: any): details is { product_name: string; quantity: number; total_cost: number } => {
    return details && typeof details === 'object';
};

const isQualityDetails = (details: any): details is { fat: string; snf: string; density: string; water: string } => {
    return details && typeof details === 'object';
};


const FarmerActivityCard: React.FC<{ activity: FarmerActivity; onClick: () => void }> = ({ activity, onClick }) => {
    const { t } = useI18n();

    // Pre-process to intelligent pairing of Milk & Quality
    const shifts = ['Morning', 'Evening'] as const;
    const milkSubmissions = [...activity.milk];
    const qualitySubmissions = [...activity.quality];

    const transactions = shifts.map(shift => {
        // 1. Find Milk for this shift
        const milkIndex = milkSubmissions.findIndex(m => m.shift === shift);
        const milk = milkIndex !== -1 ? milkSubmissions[milkIndex] : null;

        // 2. Find best matching Quality
        let quality = null;
        let qualityIndex = -1;

        if (milk) {
            // Try to find quality within 6 hours
            qualityIndex = qualitySubmissions.findIndex(q => Math.abs(q.timestamp - milk.timestamp) < 6 * 60 * 60 * 1000);

            // Fallback: Check if quality timestamp hour roughly matches shift
            if (qualityIndex === -1 && qualitySubmissions.length > 0) {
                 qualityIndex = qualitySubmissions.findIndex(q => {
                    const hour = new Date(q.timestamp).getHours();
                    return shift === 'Morning' ? hour < 14 : hour >= 14;
                 });
            }
        } else {
            // No milk for this shift. Do we have a quality check that belongs to this shift?
            qualityIndex = qualitySubmissions.findIndex(q => {
                const hour = new Date(q.timestamp).getHours();
                return shift === 'Morning' ? hour < 14 : hour >= 14;
            });
        }

        if (qualityIndex !== -1) {
            quality = qualitySubmissions[qualityIndex];
            qualitySubmissions.splice(qualityIndex, 1);
        }

        if (milk) {
             milkSubmissions.splice(milkIndex, 1);
        }

        if (milk || quality) {
            return { shift, milk, quality };
        }
        return null;
    }).filter(Boolean);

    const feedItems = activity.feed;

    return (
        <div
            className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-2 cursor-pointer active:bg-gray-50 transition-colors group"
            onClick={onClick}
        >
            {/* Header */}
            <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-b border-gray-100">
                <div className="flex items-center space-x-2 overflow-hidden">
                    <div className="bg-blue-100 p-1 rounded-full flex-shrink-0">
                        <UserIcon className="h-3 w-3 text-blue-600" />
                    </div>
                    <div className="truncate">
                        <span className="font-bold text-gray-800 text-sm">{activity.farmer.name}</span>
                        <span className="text-xs text-gray-500 ml-1">({activity.farmer.code})</span>
                    </div>
                </div>
                <div className="flex items-center space-x-2 flex-shrink-0 pl-2">
                    <div className="text-[10px] text-gray-400">
                        {new Date(activity.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })}
                    </div>
                    {activity.isVerified ? (
                        <div title="Synced & Verified">
                            <CloudCheckIcon className="h-4 w-4 text-green-500" />
                        </div>
                    ) : (
                        <div title="Pending Sync">
                            <CloudArrowUpIcon className="h-4 w-4 text-gray-400" />
                        </div>
                    )}
                    <ChevronRightIcon className="h-4 w-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                </div>
            </div>

            {/* Combined Transaction Rows */}
            <div className="divide-y divide-gray-50">
                {transactions.map((tx, idx) => {
                    if (!tx) return null;
                    const { shift, milk, quality } = tx;
                    const isMilkProcessing = milk?.weight.includes('Processing');
                    const isQualityProcessing = quality?.fat?.includes('Processing');

                    return (
                        <div key={`${shift}-${idx}`} className="p-2 flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                                <div className={`w-1.5 h-8 rounded-full ${shift === 'Morning' ? 'bg-orange-300' : 'bg-indigo-300'}`}></div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold text-gray-500 leading-none mb-0.5">{t(`common.shift.${shift.toLowerCase() as 'morning' | 'evening'}`)}</p>
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center text-sm font-bold text-gray-800">
                                            {milk ? (
                                                isMilkProcessing ? (
                                                    <span className="text-blue-500 animate-pulse text-xs">Proc...</span>
                                                ) : (
                                                    <>
                                                        {milk.weight} <span className="text-xs font-normal text-gray-500 ml-0.5">L</span>
                                                    </>
                                                )
                                            ) : <span className="text-gray-300">-</span>}
                                        </div>

                                        {quality ? (
                                            <div className="text-xs bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200 flex items-center gap-2">
                                                {isQualityProcessing ? (
                                                    <span className="text-blue-500 animate-pulse">Proc...</span>
                                                ) : (
                                                    <>
                                                        <span className="font-medium text-gray-700">F:{quality.fat}</span>
                                                        <span className="w-px h-3 bg-gray-300"></span>
                                                        <span className="font-medium text-gray-700">S:{quality.snf}</span>
                                                    </>
                                                )}
                                            </div>
                                        ) : milk ? (
                                            <div className="text-[10px] text-orange-500 font-medium flex items-center bg-orange-50 px-1.5 py-0.5 rounded">
                                                <ExclamationTriangleIcon className="h-3 w-3 mr-1" />
                                                Pending Quality
                                            </div>
                                        ) : null}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}

                {feedItems.length > 0 && (
                    <div className="p-2 bg-amber-50/50">
                        {feedItems.map((feed, idx) => (
                            <div key={`feed-${idx}`} className="flex items-center justify-between py-1">
                                <div className="flex items-center space-x-2">
                                    <FeedIcon className="h-4 w-4 text-amber-500" />
                                    <span className="text-xs font-medium text-gray-800">{feed.product.name}</span>
                                </div>
                                <div className="text-right">
                                    <span className="text-xs font-bold text-gray-600 block">x{feed.quantity}</span>
                                    {feed.totalCost !== undefined && feed.totalCost > 0 && (
                                        <span className="text-[10px] text-amber-700 font-medium">₹{feed.totalCost.toFixed(0)}</span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

const DailyLog: React.FC<DailyLogProps> = ({ onBack, currentDateStr, onDateChange, appSettings }) => {
    // ... (rest of the file component logic)
    const { driver } = useAuth();
    const { t } = useI18n();
    const { addToast } = useToast();
    const [submissions, setSubmissions] = useState<DailyLogSubmission[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedFarmerForDetail, setSelectedFarmerForDetail] = useState<Farmer | null>(null);
    const [allFarmersCache, setAllFarmersCache] = useState<Farmer[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [shiftFilter, setShiftFilter] = useState<'All' | 'Morning' | 'Evening'>('All');

    const dateObj = useMemo(() => {
        const [y, m, d] = currentDateStr.split('-').map(Number);
        return new Date(y, m - 1, d);
    }, [currentDateStr]);

    const cycleShiftFilter = () => {
        setShiftFilter(prev => {
            if (prev === 'All') return 'Morning';
            if (prev === 'Morning') return 'Evening';
            return 'All';
        });
    };

    useEffect(() => {
        if (!driver) {
            setError("Driver not found.");
            setIsLoading(false);
            return;
        }

        const loadLog = async () => {
            setIsLoading(true);
            setError(null);

            let serverData: DailyLogSubmission[] = [];
            let localData: DailyLogSubmission[] = [];

            try {
                localData = getDailyLogForDriverFromLocal(driver.id, dateObj);
                try {
                    serverData = await fetchDriverDailyLog(driver.id, dateObj);
                } catch (serverError) {
                    console.warn("Failed to fetch server log, using local data.", serverError);
                    if (localData.length === 0) {
                        addToast("Could not fetch from server.", 'info');
                    }
                }

                const submissionMap = new Map<string, DailyLogSubmission>();
                serverData.forEach(sub => {
                    sub.verified = true;
                    submissionMap.set(sub.id, sub);
                });
                localData.forEach(sub => {
                    if (!submissionMap.has(sub.id)) {
                         submissionMap.set(sub.id, sub);
                    }
                });

                const combinedSubmissions = Array.from(submissionMap.values());
                combinedSubmissions.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                setSubmissions(combinedSubmissions);

            } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                setError(t('dailyLog.fetchingError'));
                addToast(message, 'error');
            } finally {
                setIsLoading(false);
            }
        };

        loadLog();
        fetchFarmers(undefined, 'All').then(setAllFarmersCache).catch(() => {});

    }, [driver, t, addToast, dateObj]);

    const groupedActivities = useMemo(() => {
        if (!driver) return [];
        const map = new Map<number, FarmerActivity>();

        submissions.forEach(sub => {
            const farmerId = sub.farmer.id;
            if (!map.has(farmerId)) {
                map.set(farmerId, {
                    farmer: sub.farmer,
                    milk: [],
                    quality: [],
                    feed: [],
                    timestamp: 0,
                    isVerified: false
                });
            }
            const entry = map.get(farmerId)!;
            const ts = new Date(sub.timestamp).getTime();
            if (ts > entry.timestamp) entry.timestamp = ts;
            if (sub.verified) entry.isVerified = true;

            if (sub.type === 'Milk' && isMilkDetails(sub.details)) {
                entry.milk.push({
                    id: sub.id,
                    timestamp: ts,
                    farmerId,
                    driverId: driver.id,
                    shift: (sub.details.shift || 'Morning') as 'Morning'|'Evening',
                    weight: sub.details.weight || '0',
                    images: [], audioNote: null
                });
            } else if (sub.type === 'Quality' && isQualityDetails(sub.details)) {
                entry.quality.push({
                    id: sub.id,
                    timestamp: ts,
                    farmerId,
                    driverId: driver.id,
                    fat: sub.details.fat || '',
                    snf: sub.details.snf || '',
                    density: sub.details.density || '',
                    water: sub.details.water || '',
                    images: [], audioNote: null
                });
            } else if (sub.type === 'Feed' && isFeedDetails(sub.details)) {
                entry.feed.push({
                    id: sub.id,
                    timestamp: ts,
                    farmerId,
                    driverId: driver.id,
                    product: { id: 0, name: sub.details.product_name || 'Unknown' },
                    quantity: sub.details.quantity || 0,
                    totalCost: sub.details.total_cost,
                    image: null, audioNote: null
                });
            }
        });

        let result = Array.from(map.values());

        result = result.filter(activity => {
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                const matchesName = activity.farmer.name.toLowerCase().includes(q);
                const matchesCode = activity.farmer.code.toLowerCase().includes(q);
                if (!matchesName && !matchesCode) return false;
            }
            return true;
        });

        if (shiftFilter !== 'All') {
            result = result.map(activity => {
                const filteredMilk = activity.milk.filter(m => m.shift === shiftFilter);
                return { ...activity, milk: filteredMilk };
            }).filter(activity => {
                return activity.milk.length > 0 || activity.feed.length > 0 || activity.quality.length > 0;
            });
        }

        return result.sort((a, b) => b.timestamp - a.timestamp);
    }, [submissions, driver, searchQuery, shiftFilter]);

    const stats = useMemo(() => {
        let totalMilk = 0;
        let totalFeedQuantity = 0;

        for (const activity of groupedActivities) {
            for (const milk of activity.milk) {
                const w = parseFloat(milk.weight);
                if (!isNaN(w)) totalMilk += w;
            }
            for (const feed of activity.feed) {
                totalFeedQuantity += (feed.quantity || 0);
            }
        }
        return { totalMilk, totalFeedQuantity };
    }, [groupedActivities]);

    const handleCardClick = (farmerPartial: {id: number, name: string, code: string}) => {
        const fullFarmer = allFarmersCache.find(f => f.id === farmerPartial.id);
        if (fullFarmer) {
            setSelectedFarmerForDetail(fullFarmer);
        } else {
            const minimalFarmer: Farmer = {
                id: farmerPartial.id,
                name: farmerPartial.name,
                code: farmerPartial.code,
                shifts: ['Morning'],
                status: 'Active'
            };
            setSelectedFarmerForDetail(minimalFarmer);
        }
    };

    if (selectedFarmerForDetail) {
        return (
            <FarmerDetails
                farmer={selectedFarmerForDetail}
                onBack={() => setSelectedFarmerForDetail(null)}
                view="milk"
                shift={shiftFilter === 'All' ? 'Morning' : shiftFilter}
                date={currentDateStr}
                initialTab="ledger"
                appSettings={appSettings || {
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
                }}
            />
        );
    }

    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-64">
                <SpinnerIcon className="h-10 w-10 animate-spin text-teal-600" />
            </div>
        );
    }

    if (error) {
        return <div className="text-center py-10 px-4 bg-red-50 text-red-700 rounded-lg shadow-sm"><p>{error}</p></div>;
    }

    return (
        <div className="flex flex-col h-[calc(100vh-12rem)]">
            {/* Header Section: Date Picker + Toolbar + Stats */}
            <div className="flex-shrink-0 space-y-2 mb-2">

                {/* Simple Date Picker */}
                <div className="bg-white p-2 rounded-lg shadow-sm flex items-center justify-between">
                     <div className="flex items-center gap-2">
                        <div className="bg-blue-50 p-1.5 rounded-full text-blue-600">
                            <CalendarDaysIcon className="h-4 w-4" />
                        </div>
                        <span className="text-sm font-bold text-gray-700">Log Date</span>
                     </div>
                     <input
                        type="date"
                        value={currentDateStr}
                        onChange={(e) => onDateChange(e.target.value)}
                        className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-md focus:ring-blue-500 focus:border-blue-500 block p-1.5"
                     />
                </div>

                {/* Consolidated Toolbar: Search | Shift | Stats */}
                <div className="bg-white p-1.5 rounded-lg shadow-sm flex items-center gap-2">

                    {/* Search Input */}
                    <div className="flex-grow min-w-0 relative h-9">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2">
                            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400" />
                        </div>
                        <input
                            type="search"
                            placeholder="Search..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="block w-full h-full rounded-md border border-gray-300 bg-gray-50 py-1 pl-8 pr-2 text-xs text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                    </div>

                    {/* Shift Toggle */}
                    <button
                        onClick={cycleShiftFilter}
                        className={`flex-shrink-0 h-9 px-2 rounded-md border font-medium text-xs transition-colors flex flex-col items-center justify-center min-w-[3rem] ${
                            shiftFilter === 'All' ? 'bg-gray-50 border-gray-300 text-gray-600' :
                            shiftFilter === 'Morning' ? 'bg-orange-50 border-orange-200 text-orange-700' :
                            'bg-indigo-50 border-indigo-200 text-indigo-700'
                        }`}
                    >
                        <span className="leading-none text-[9px] uppercase opacity-70 mb-0.5">Shift</span>
                        <span className="leading-none text-xs font-bold">
                            {shiftFilter === 'All' ? 'ALL' : shiftFilter === 'Morning' ? 'AM' : 'PM'}
                        </span>
                    </button>
                </div>

                {/* Compact Stats Row */}
                <div className="bg-teal-50 p-2 rounded-lg shadow-sm border border-teal-100 flex justify-around items-center h-12">
                    <div className="text-center">
                        <p className="text-[9px] uppercase text-teal-600 font-bold tracking-wider">{t('dailyLog.totalMilk')}</p>
                        <p className="text-lg font-extrabold text-teal-800 leading-none mt-0.5">
                            {stats.totalMilk.toFixed(1)} <span className="text-[10px] text-teal-600 font-medium">L</span>
                        </p>
                    </div>
                    <div className="h-6 w-px bg-teal-200/50"></div>
                    <div className="text-center">
                        <p className="text-[9px] uppercase text-teal-600 font-bold tracking-wider">{t('dailyLog.totalFeedSales')}</p>
                        <p className="text-lg font-extrabold text-teal-800 leading-none mt-0.5">
                            {stats.totalFeedQuantity}
                        </p>
                    </div>
                </div>
            </div>

            {/* List Area */}
            <div className="flex-1 overflow-y-auto rounded-lg bg-gray-100 p-1 min-h-0">
              {submissions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400">
                      <p className="text-sm">{t('dailyLog.noSubmissions')}</p>
                  </div>
              ) : groupedActivities.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400">
                      <MagnifyingGlassIcon className="h-8 w-8 mb-2 opacity-50" />
                      <p className="text-sm">{t('reports.noData')}</p>
                      <button
                          onClick={() => {setSearchQuery(''); setShiftFilter('All');}}
                          className="mt-2 text-xs text-blue-600 hover:underline"
                      >
                          Clear Filters
                      </button>
                  </div>
              ) : (
                <div className="space-y-2 pb-2">
                    {groupedActivities.map((activity) => (
                        <FarmerActivityCard
                            key={activity.farmer.id}
                            activity={activity}
                            onClick={() => handleCardClick(activity.farmer)}
                        />
                    ))}
                </div>
              )}
            </div>
        </div>
    );
};

export default DailyLog;
