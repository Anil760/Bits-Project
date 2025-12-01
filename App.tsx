
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import ReactDOM from 'react-dom/client';
import FarmerList from './components/SubscriberList';
import FarmerDetails from './components/SubscriberDetails';
import type { Farmer, AppSettings, AdminAlert, FeedAssignment } from './types';
import { SpinnerIcon, ArrowRightOnRectangleIcon, ArrowLeftIcon, ShivanshLogo, LockClosedIcon, ExclamationTriangleIcon, BellIcon, BookOpenIcon, UserIcon, SyncIcon, BeakerIcon, FeedIcon, TruckIcon, CalendarDaysIcon, CloudCheckIcon, CloudArrowUpIcon } from './components/icons/Icons';
import { getFarmerIdsWithMilkSubmissions, getFarmerIdsWithAnySubmission, getPendingSubmissionsCount, getFarmerIdsWithMilkSubmissionsForShift, getFarmerIdsWithQualitySubmissionsForDate, getPendingSubmissions } from './services/storageService';
import { fetchDashboardStats, fetchFarmers, setOnlineStatus, isOnline, syncPendingSubmissions, checkCacheValidity, fetchAppSettings, fetchAdminPassword, fetchUnreadAlerts, markAlertsAsRead, attemptAutoSync } from './services/apiService';
import { useI18n } from './hooks/useI18n';
import { useToast } from './hooks/useToast';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseConfig';
import { useAuth } from './hooks/useAuth';
import SetupGuide from './components/SetupGuide';
import AdminPanel from './components/AdminPanel';
import ToastContainer from './components/ToastContainer';
import LoginScreen from './components/LoginScreen';
import Modal from './components/Modal';
import { useIcons } from './hooks/useIcons';
import { startProcessing as startProcessingService } from './services/processingService';
import ManualEntryModal from './components/ManualEntryModal';
import DailyLog from './components/DailyLog';
import FeedDeliveryList from './components/FeedDeliveryList';
import HTCDateWidget from './components/HTCDateWidget';
import ErrorBoundary from './components/ErrorBoundary';

type View = 'home' | 'milk' | 'quality' | 'feed' | 'admin' | 'log';
type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';
type DetailTab = 'forms' | 'ledger';
type ListMode = 'Assigned' | 'Pending';


const languageNames = {
    en: 'English',
    hi: 'हिन्दी',
    mr: 'मराठी'
};

const StatCard: React.FC<{
    title: string;
    value: string | number;
    total?: number;
    unit?: string;
    color?: 'blue' | 'green' | 'orange' | 'teal' | 'gray' | 'amber';
    variant?: 'filled' | 'outlined' | 'flat';
    onClick?: () => void;
    className?: string;
    icon?: React.ElementType<{className?: string}>;
}> = ({ title, value, total, unit, color = 'blue', variant = 'filled', onClick, className = '', icon: Icon }) => {

    const styles = {
        filled: {
            blue: 'bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-blue-200 shadow-md border-transparent',
            green: 'bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-emerald-200 shadow-md border-transparent',
            orange: 'bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-orange-200 shadow-md border-transparent',
            teal: 'bg-gradient-to-br from-teal-500 to-teal-600 text-white shadow-teal-200 shadow-md border-transparent',
            amber: 'bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-amber-200 shadow-md border-transparent',
            gray: 'bg-gradient-to-br from-gray-500 to-gray-600 text-white shadow-gray-200 shadow-md border-transparent',
        },
        outlined: {
            blue: 'bg-white border-2 border-blue-100 text-blue-700 shadow-sm',
            green: 'bg-white border-2 border-emerald-100 text-emerald-700 shadow-sm',
            orange: 'bg-white border-2 border-orange-100 text-orange-700 shadow-sm',
            teal: 'bg-white border-2 border-teal-100 text-teal-700 shadow-sm',
            amber: 'bg-white border-2 border-amber-100 text-amber-700 shadow-sm',
            gray: 'bg-white border-2 border-gray-100 text-gray-600 shadow-sm',
        },
        flat: { // Light background style
             blue: 'bg-blue-50 text-blue-800 border border-blue-100 shadow-sm',
             green: 'bg-emerald-50 text-emerald-800 border border-emerald-100 shadow-sm',
             orange: 'bg-orange-50 text-orange-800 border border-orange-100 shadow-sm',
             teal: 'bg-teal-50 text-teal-800 border border-teal-100 shadow-sm',
             amber: 'bg-amber-50 text-amber-800 border border-amber-100 shadow-sm',
             gray: 'bg-gray-50 text-gray-800 border border-gray-200 shadow-sm',
        }
    };

    const currentStyle = styles[variant][color] || styles[variant]['blue'];
    const buttonClass = onClick ? 'cursor-pointer active:scale-[0.98] transition-transform' : '';

    return (
        <div
            className={`relative overflow-hidden p-4 rounded-2xl ${currentStyle} ${buttonClass} ${className}`}
            onClick={onClick}
        >
            <div className="relative z-10 flex flex-col justify-between h-full min-h-[90px]">
                <div className="flex justify-between items-start">
                    <p className={`text-[10px] font-bold uppercase tracking-wider opacity-90 ${variant === 'filled' ? 'text-white' : ''}`}>{title}</p>
                    {Icon && <Icon className={`h-5 w-5 opacity-70 ${variant === 'filled' ? 'text-white' : ''}`} />}
                </div>
                <div className="mt-auto pt-2">
                    <p className="text-3xl font-bold leading-none tracking-tight">
                        {value}
                        {total !== undefined && <span className={`text-lg ml-1 opacity-80 ${variant !== 'filled' ? 'font-semibold' : 'font-normal'}`}>/ {total}</span>}
                        {unit && <span className="text-sm ml-1 opacity-80 font-medium">{unit}</span>}
                    </p>
                </div>
            </div>

            {/* Decorative Circle for visual flair on filled cards */}
            {variant === 'filled' && (
                <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-white opacity-10 rounded-full pointer-events-none mix-blend-overlay" />
            )}
        </div>
    );
};

const getTodayDateString = () => {
    // Hardcode Indian Timezone (IST) for the default date
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

const App: React.FC = () => {
  const { language, setLanguage, t } = useI18n();
  const { addToast } = useToast();
  const { getIcon } = useIcons();
  const { driver: currentDriver, logout } = useAuth();

  const isConfigured = (SUPABASE_URL as string) !== 'YOUR_supabase_url' && (SUPABASE_ANON_KEY as string) !== 'YOUR_SUPABASE_ANON_KEY';

  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);

  // Initialize Shift based on Time of Day (3 AM / 3 PM cutoff)
  const [shift, setShift] = useState<'Morning' | 'Evening'>(() => {
      const hour = new Date().getHours();
      // If between 3 AM (03:00) and 3 PM (15:00) -> Morning, else Evening
      if (hour >= 3 && hour < 15) {
          return 'Morning';
      } else {
          return 'Evening';
      }
  });

  // Global Date State - Initialize with IST Local Date
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());

  const [view, setView] = useState<View>('home');

  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [online, setOnline] = useState(isOnline());
  const [pendingCount, setPendingCount] = useState(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [isAdminPasswordModalOpen, setIsAdminPasswordModalOpen] = useState(false);
  const [isForgotPasswordModalOpen, setIsForgotPasswordModalOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasswordError, setAdminPasswordError] = useState('');
  const [appInitialized, setAppInitialized] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [listTitle, setListTitle] = useState('');
  const [filteredFarmersList, setFilteredFarmersList] = useState<Farmer[] | null>(null);
  const [initialDetailTab, setInitialDetailTab] = useState<DetailTab>('forms');

  // State for "Find by Code" feature
  const [isManualEntryModalOpen, setIsManualEntryModalOpen] = useState(false);
  const [allFarmers, setAllFarmers] = useState<Farmer[]>([]);
  const [isFindingFarmer, setIsFindingFarmer] = useState(false);
  const [manualEntryError, setManualEntryError] = useState<string | null>(null);

  // State for Admin Alerts
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);

  // State for Feed screen search and mode
  const [searchQuery, setSearchQuery] = useState('');
  const [feedMode, setFeedMode] = useState<'Sale' | 'Delivery'>('Sale');

  // State for Milk/Quality Collection list mode
  const [milkListMode, setMilkListMode] = useState<ListMode>('Assigned');
  const [qualityListMode, setQualityListMode] = useState<ListMode>('Assigned');

  // Trigger to force re-calculation of filtered lists after submissions
  const [submissionTrigger, setSubmissionTrigger] = useState(0);


  interface DashboardStats {
    visitedCount: number;
    totalCount: number;
    totalMilk: number;
    totalFeedSold: number;
    remainingFarmers: Farmer[];
    visitedFarmers: Farmer[];
    pendingAssignments?: FeedAssignment[];
  }

  const handleLogout = () => {
    logout();
  }

  const updatePendingCount = () => {
    setPendingCount(getPendingSubmissionsCount());
  }

  const loadAppSettings = useCallback(async () => {
      try {
          const settings = await fetchAppSettings();
          setAppSettings(settings);
      } catch (e) {
          console.warn("Failed to load app settings, using default:", e);
      }
  }, []);

  const handleAdminLogin = async () => {
    try {
        const correctPassword = await fetchAdminPassword();
        if (adminPassword === correctPassword) {
            setAdminPassword('');
            setAdminPasswordError('');
            setIsAdminPasswordModalOpen(false);
            setView('admin');
        } else {
            setAdminPasswordError(t('adminPanel.password.error'));
        }
    } catch (e) {
        setAdminPasswordError(t('adminPanel.password.fetchError'));
        console.error(e);
    }
  };

  const handleSync = async () => {
    setSyncStatus('syncing');
    try {
        const syncedCount = await syncPendingSubmissions();
        setSyncStatus('success');
        addToast(t('toasts.syncSuccess', { count: syncedCount.toString() }), 'success');
        updatePendingCount();
        loadDashboardData();
        setTimeout(() => setSyncStatus('idle'), 2000);
    } catch (error) {
        console.error("Sync failed:", error);
        addToast(t('toasts.syncFailed'), 'error');
        setSyncStatus('error');
        setTimeout(() => setSyncStatus('idle'), 3000);
    }
  }

  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      updatePendingCount();
      // Fetch stats specifically for the selected date and shift
      const stats = await fetchDashboardStats(shift, selectedDate);
      setDashboardStats(stats);
    } catch (error) {
      // Use warn to reduce noise for connectivity issues, as retries happen
      console.warn("Failed to load dashboard stats (likely network issue):", error);
    } finally {
      setIsLoading(false);
    }
  }, [shift, selectedDate]);

  const loadFarmers = useCallback(async () => {
    try {
        if (view === 'feed') {
            // For feed sales, show all farmers regardless of shift or status
            const subs = await fetchFarmers(undefined, 'All');
            setFarmers(subs);
        } else if (view === 'milk') {
            // Always fetch Active farmers for the shift initially
            const subs = await fetchFarmers(shift, 'Active');
            setFarmers(subs);
        } else if (view === 'quality') {
             const subs = await fetchFarmers(undefined, 'Active');
             setFarmers(subs);
        } else {
            const subs = await fetchFarmers(undefined, 'Active');
            setFarmers(subs);
        }
    } catch (error) {
        console.warn("Failed to load farmers (likely network issue):", error);
    }
  }, [shift, view]);

  const loadAlerts = useCallback(async () => {
    // Don't try to fetch if offline to prevent console errors
    if (!isOnline()) return;

    try {
        const unreadAlerts = await fetchUnreadAlerts();
        setAlerts(unreadAlerts);
    } catch (e) {
        // Suppress error logging for background alert fetches to avoid noise
        // console.error("Failed to fetch alerts:", e);
    }
  }, []);

  const handleMarkAlertsRead = async () => {
    const alertIds = alerts.map(a => a.id);
    if (alertIds.length > 0) {
        setAlerts([]); // Optimistic update
        setIsAlertsOpen(false);
        try {
            await markAlertsAsRead(alertIds);
        } catch (e) {
            console.error("Failed to mark alerts as read", e);
            loadAlerts(); // Revert on failure
        }
    }
  };


  // Effect for one-time application initialization (cache validity)
  useEffect(() => {
    const initApp = async () => {
      if (isConfigured) {
        // Safety timeout: If init takes longer than 10s, force render to avoid white screen
        const safetyTimer = setTimeout(() => {
            if (!appInitialized) {
                console.warn("Initialization timed out. Forcing render.");
                setAppInitialized(true);
                setIsLoading(false);
            }
        }, 10000);

        try {
            startProcessingService(); // Start background processor immediately

            // Run init tasks in parallel to speed up load
            await Promise.allSettled([
                checkCacheValidity(),
                loadAppSettings()
            ]);

            setAppInitialized(true);
        } catch (e: any) {
            console.error("Init Error:", e);
            const message = e.message || '';
             // Check for specific, common setup errors.
            if (message.includes("app_config") || message.includes("does not exist") || message.includes("get_driver_daily_log")) {
                setInitError("SCHEMA_SETUP_ERROR");
            } else {
                // For non-fatal errors, we still want to load the app (e.g. network fail)
                setAppInitialized(true);
            }
        } finally {
            clearTimeout(safetyTimer);
            setIsLoading(false); // Stop loading indicator
        }
      } else {
        setIsLoading(false);
      }
    };
    initApp();
  }, [isConfigured, loadAppSettings]);

  // Effect to set document title from app settings
  useEffect(() => {
    if (appSettings?.appName) {
      document.title = appSettings.appName;
    }
  }, [appSettings]);

  // Effect to clear search query when navigating away from feed view
  useEffect(() => {
    if (view !== 'feed') {
        setSearchQuery('');
    }
  }, [view]);

  // Effect for loading data once the app is initialized and the user is logged in
  useEffect(() => {
    if (!appInitialized || !currentDriver) {
        return;
    };

    // Poll for alerts periodically
    loadAlerts();
    const alertInterval = setInterval(loadAlerts, 60000);

    // NEW: Auto-Sync Interval
    const autoSyncInterval = setInterval(() => {
        attemptAutoSync();
    }, 10000); // Check every 10s if online and have data

    // NEW: UI Badge Update Interval (to reflect auto-syncs)
    const badgeInterval = setInterval(() => {
        updatePendingCount();
    }, 2000);

    // NEW: Handle Online/Offline Events Robustly
    const handleOnline = () => {
        setOnline(true);
        setOnlineStatus(true);
        attemptAutoSync();
    };
    const handleOffline = () => {
        setOnline(false);
        setOnlineStatus(false);
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (view === 'admin' || view === 'log') {
        clearInterval(alertInterval);
        return;
    }

    if (view === 'home') {
      loadDashboardData();
    } else {
      if (filteredFarmersList !== null) {
        // Use the pre-filtered list from dashboard navigation, do not reload.
      } else {
        loadFarmers();
        setListTitle(t(`viewTitle.${view}`));
      }
    }

    return () => {
        clearInterval(alertInterval);
        clearInterval(autoSyncInterval);
        clearInterval(badgeInterval);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
    };
  }, [shift, selectedDate, view, loadDashboardData, loadFarmers, appInitialized, currentDriver, filteredFarmersList, loadAlerts, t]);

  const handleBackToHome = () => {
    setView('home');
    setSelectedFarmer(null);
    updatePendingCount();
    setFilteredFarmersList(null);
    setListTitle('');
    loadAppSettings(); // Re-fetch settings when coming back from admin panel
  };

  const handleNavigation = (targetView: View) => {
    if (view !== targetView) { // Prevent unnecessary re-renders
      setSelectedFarmer(null);
      setFilteredFarmersList(null);
      setListTitle('');
      setMilkListMode('Assigned');
      setQualityListMode('Assigned');
      setView(targetView);
    }
  };

  const filteredFarmers = useMemo(() => {
    // MILK VIEW PIPELINE
    if (view === 'milk') {
        const idsWithMilk = getFarmerIdsWithMilkSubmissionsForShift(shift, selectedDate);

        if (milkListMode === 'Pending') {
            // Show ONLY those who have NOT submitted (Pending)
            return farmers.filter(s => !idsWithMilk.has(s.id));
        }

        if (milkListMode === 'Assigned') {
            // Show ALL farmers for the shift (Assigned)
            return farmers;
        }
        return farmers;
    }

    // QUALITY VIEW PIPELINE
    if (view === 'quality') {
        const idsWithMilk = getFarmerIdsWithMilkSubmissionsForShift(shift, selectedDate);
        const idsWithQuality = getFarmerIdsWithQualitySubmissionsForDate(selectedDate);

        if (qualityListMode === 'Pending') {
             // Show farmers who submitted Milk but NOT Quality
             return farmers.filter(s => idsWithMilk.has(s.id) && !idsWithQuality.has(s.id));
        }

        if (qualityListMode === 'Assigned') {
             // Show all farmers eligible for quality (submitted milk)
             return farmers.filter(s => idsWithMilk.has(s.id));
        }

        return farmers.filter(s => idsWithMilk.has(s.id));
    }

    if (view === 'feed' && searchQuery) {
        const lowerCaseQuery = searchQuery.toLowerCase();
        return farmers.filter(farmer =>
            farmer.name.toLowerCase().includes(lowerCaseQuery) ||
            farmer.code.toLowerCase().includes(lowerCaseQuery)
        );
    }
    return farmers;
  }, [view, farmers, searchQuery, milkListMode, qualityListMode, shift, selectedDate, submissionTrigger]);

  const handleSelectFarmer = (farmer: Farmer) => {
    const submittedFarmerIds = getFarmerIdsWithAnySubmission(selectedDate);
    const isVisited = submittedFarmerIds.has(farmer.id);
    const shouldShowLedgerFirst = (filteredFarmersList && isVisited);

    if (shouldShowLedgerFirst) {
      setInitialDetailTab('ledger');
    } else {
      setInitialDetailTab('forms');
    }
    setSelectedFarmer(farmer);
  };

  const handleSelectFarmerFromDashboard = (farmer: Farmer) => {
    setView('milk');
    setSelectedFarmer(farmer);
  };

  const handleShowVisitedList = () => {
    setListTitle(t('dashboard.visitedFarmersTitle'));
    setView('milk');
    setMilkListMode('Assigned');
  };

  const handleShowPendingList = () => {
    const pending = getPendingSubmissions();
    const pendingFarmerIds = new Set(pending.map(p => p.payload.farmerId));

    const sourceFarmers = dashboardStats ? [...dashboardStats.visitedFarmers, ...dashboardStats.remainingFarmers] : farmers;
    const pendingFarmers = sourceFarmers.filter(f => pendingFarmerIds.has(f.id));

    const uniquePendingFarmers = Array.from(new Map(pendingFarmers.map(f => [f.id, f])).values());

    setListTitle(t('dashboard.pendingSync'));
    setFilteredFarmersList(uniquePendingFarmers);
    setView('milk');
  };

  const handleBackToList = () => {
    setSelectedFarmer(null);
    updatePendingCount();
    setInitialDetailTab('forms'); // Reset to default tab view
    setSubmissionTrigger(prev => prev + 1);
  };

  const handleMilkCollectionSuccess = () => {
      handleBackToList();
  };

  const handleOpenManualEntry = async () => {
    setManualEntryError(null);
    setIsManualEntryModalOpen(true);
    if (allFarmers.length === 0) {
        try {
            const fetchedFarmers = await fetchFarmers(undefined, 'All');
            setAllFarmers(fetchedFarmers);
        } catch (e) {
            addToast("Could not load full farmer list.", 'error');
        }
    }
  };

  const handleFindFarmerByCode = async (code: string) => {
    setIsFindingFarmer(true);
    setManualEntryError(null);

    let farmerList = allFarmers;
    if (farmerList.length === 0) {
        try {
            farmerList = await fetchFarmers(undefined, 'All');
            setAllFarmers(farmerList);
        } catch (e) {
            setManualEntryError(t('manualEntry.fetchError'));
            setIsFindingFarmer(false);
            return;
        }
    }

    const farmer = farmerList.find(f => f.code.toLowerCase() === code.toLowerCase());
    await new Promise(resolve => setTimeout(resolve, 300));

    if (farmer) {
        if (farmer.status === 'Inactive') {
            setManualEntryError(`Farmer ${farmer.name} is currently inactive.`);
        } else {
            handleSelectFarmer(farmer);
            setIsManualEntryModalOpen(false);
        }
    } else {
        setManualEntryError(t('manualEntry.notFound', { code }));
    }

    setIsFindingFarmer(false);
  };

  if (initError) {
        return (
            <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
                <div className="max-w-lg w-full bg-white rounded-lg shadow p-8 text-center">
                    <ExclamationTriangleIcon className="h-12 w-12 mx-auto text-red-500" />
                    <h1 className="text-xl font-bold text-gray-800 mt-4">Application Error</h1>
                    <p className="text-gray-600 mt-2">Could not initialize the application.</p>
                    <pre className="bg-gray-100 text-left text-sm text-red-700 p-4 rounded-md mt-4 overflow-auto">
                        {initError}
                    </pre>
                </div>
            </div>
        );
  }

  if (!isConfigured) {
    return <SetupGuide />;
  }

  if (!appInitialized) {
    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-100">
            <SpinnerIcon className="h-12 w-12 animate-spin text-teal-600" />
        </div>
    );
  }

  if (!currentDriver) {
    return (
        <ErrorBoundary>
            <LoginScreen appSettings={appSettings} />
        </ErrorBoundary>
    );
  }

  const HomeIcon = getIcon('home');
  const MilkIcon = getIcon('milk');
  const QualityIcon = getIcon('quality');
  const FeedIconNav = getIcon('feed');
  const AdminIcon = getIcon('admin');
  const SyncIconNav = getIcon('sync');
  const LanguageIcon = getIcon('language');

  const getDisplayDate = () => {
      const [y, m, d] = selectedDate.split('-').map(Number);
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return `${d} ${months[m-1]}`;
  };

  const renderMainContent = () => {
      if (isLoading) {
          return (
            <div className="flex justify-center items-center h-64">
              <SpinnerIcon className="h-10 w-10 animate-spin text-teal-600" />
            </div>
          );
      }

      if (view === 'admin') {
          return <AdminPanel onBack={handleBackToHome} />;
      }

      if (view === 'log') {
          return (
            <DailyLog
                onBack={handleBackToHome}
                currentDateStr={selectedDate}
                onDateChange={setSelectedDate}
                appSettings={appSettings}
            />
          );
      }

      if (selectedFarmer) {
          return (
            <FarmerDetails
              farmer={selectedFarmer}
              onBack={handleBackToList}
              view={view as 'milk' | 'quality' | 'feed'}
              shift={shift}
              date={selectedDate} // Pass the global date
              initialTab={initialDetailTab}
              appSettings={appSettings!}
              onMilkSuccess={handleMilkCollectionSuccess}
            />
          );
      }

      if (view === 'home' && dashboardStats) {
          return (
            <div className="space-y-6">
                <HTCDateWidget
                    date={selectedDate}
                    onDateChange={setSelectedDate}
                    shift={shift}
                    onShiftChange={setShift}
                    totalMilk={appSettings?.showTotalMilkOnDashboard ? (dashboardStats?.totalMilk || 0) : undefined}
                />

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <StatCard
                        title={t('dashboard.visited')}
                        value={dashboardStats.visitedCount}
                        total={dashboardStats.totalCount}
                        onClick={handleShowVisitedList}
                        variant="filled"
                        color="blue"
                        icon={UserIcon}
                    />
                    {appSettings?.showTotalMilkOnDashboard && (
                        <StatCard
                            title={t('dashboard.totalMilk')}
                            value={dashboardStats.totalMilk.toFixed(2)}
                            unit={t('common.kgUnit')}
                            variant="flat"
                            color="teal"
                            icon={BeakerIcon}
                            onClick={() => handleNavigation('log')}
                        />
                    )}
                    <StatCard
                        title={t('dashboard.feedDelivered')}
                        value={dashboardStats.totalFeedSold}
                        variant="flat"
                        color="amber"
                        icon={FeedIcon}
                        onClick={() => handleNavigation('feed')}
                    />
                </div>
            </div>
          );
      }

      if (view === 'feed') {
          return (
              <div className="space-y-4">
                  <div className="flex justify-center pb-2">
                      <div className="inline-flex bg-gray-100 p-1 rounded-lg">
                          <button
                              onClick={() => setFeedMode('Sale')}
                              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${feedMode === 'Sale' ? 'bg-white shadow text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}
                          >
                              {t('feedSaleForm.directSale')}
                          </button>
                          <button
                              onClick={() => setFeedMode('Delivery')}
                              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${feedMode === 'Delivery' ? 'bg-white shadow text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}
                          >
                              {t('feedSaleForm.deliveries')}
                          </button>
                      </div>
                  </div>

                  {feedMode === 'Delivery' ? (
                      <FeedDeliveryList />
                  ) : (
                      <FarmerList
                          farmers={filteredFarmersList ?? filteredFarmers}
                          onSelectFarmer={handleSelectFarmer}
                          submittedFarmerIds={getFarmerIdsWithAnySubmission(selectedDate)}
                          view={view}
                          onOpenManualEntry={handleOpenManualEntry}
                          searchQuery={searchQuery}
                          onSearchChange={setSearchQuery}
                          listMode={milkListMode}
                          onListModeChange={setMilkListMode}
                      />
                  )}
              </div>
          )
      }

      if (view === 'home') {
          return <div className="p-4 text-center text-gray-500">{t('dashboard.loadingError') || 'Failed to load dashboard data.'}</div>;
      }

      return (
         <FarmerList
          farmers={filteredFarmersList ?? filteredFarmers}
          onSelectFarmer={handleSelectFarmer}
          submittedFarmerIds={getFarmerIdsWithAnySubmission(selectedDate)}
          view={view}
          onOpenManualEntry={handleOpenManualEntry}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          listMode={view === 'quality' ? qualityListMode : milkListMode}
          onListModeChange={view === 'quality' ? setQualityListMode : setMilkListMode}
        />
      );
  }

  return (
    <ErrorBoundary>
      <ToastContainer />
      <div className="min-h-screen bg-gray-100 font-sans text-gray-800">
        <header className="bg-white shadow-md fixed top-0 left-0 right-0 h-16 z-30 transition-all">
          <div className="container mx-auto px-4 h-full flex justify-between items-center">
            <div className="flex items-center space-x-3 flex-1 min-w-0">
                { selectedFarmer ? (
                    <>
                        <button onClick={handleBackToList} className="p-2 -ml-2 rounded-full active:bg-gray-200 transition-colors flex-shrink-0">
                            <ArrowLeftIcon className="h-6 w-6 text-gray-700" />
                        </button>
                        {selectedFarmer.image_url && (
                             <img src={selectedFarmer.image_url} alt="" className="h-9 w-9 rounded-full object-cover border border-gray-200 shadow-sm" />
                        )}
                        <div className="truncate">
                            <h1 className="text-lg font-bold text-gray-800 truncate leading-tight">{selectedFarmer.name}</h1>
                            <p className="text-xs text-gray-500 truncate">{selectedFarmer.code}</p>
                        </div>
                    </>
                ) : view !== 'home' ? (
                    <>
                        <button onClick={handleBackToHome} className="p-2 -ml-2 rounded-full active:bg-gray-200 transition-colors flex-shrink-0">
                            <ArrowLeftIcon className="h-6 w-6 text-gray-700" />
                        </button>
                        <div className="truncate">
                            <h1 className="text-lg font-bold text-gray-800 truncate">{listTitle || t(`viewTitle.${view}`)}</h1>
                            {(view === 'milk' || view === 'quality' || view === 'log') && (
                                 <p className="text-[10px] text-gray-500 font-medium">
                                    {getDisplayDate()} • {view !== 'log' ? t(`common.shift.${shift.toLowerCase()}`) : 'Daily Log'}
                                 </p>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        {appSettings?.appLogoUrl ? (
                        <img src={appSettings.appLogoUrl} alt="App Logo" className="h-9 object-contain flex-shrink-0" />
                        ) : (
                        <ShivanshLogo className="h-9 w-9 text-teal-600 flex-shrink-0" />
                        )}
                        <div className="truncate ml-2">
                            <h1 className="text-lg font-bold text-gray-800 leading-tight">{appSettings?.appName || 'Shivansh Dairy'}</h1>
                            {currentDriver && <p className="text-[10px] text-gray-500 leading-tight">{t('dashboard.welcome', { name: currentDriver.name })}</p>}
                        </div>
                    </>
                )}
            </div>

            <div className="flex items-center space-x-2">

                {/* Network Status Indicator */}
                {!online && (
                    <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-600 border border-red-200 animate-pulse">
                        OFFLINE
                    </span>
                )}

                <div className="relative">
                    <button
                        onClick={() => setIsAlertsOpen(!isAlertsOpen)}
                        className="relative p-2 rounded-full active:bg-gray-200 transition-colors"
                    >
                       <BellIcon className="h-6 w-6 text-gray-600" />
                       {alerts.length > 0 && <span className="absolute top-1 right-1 flex h-3 w-3 items-center justify-center rounded-full bg-red-500 ring-1 ring-white"></span>}
                    </button>
                    {isAlertsOpen && (
                         <div className="absolute right-0 mt-2 w-80 bg-white rounded-md shadow-lg z-40 ring-1 ring-black ring-opacity-5" onMouseLeave={() => setIsAlertsOpen(false)}>
                            <div className="p-4 border-b">
                                <h3 className="text-sm font-semibold text-gray-800">{t('alerts.title')}</h3>
                            </div>
                            <div className="max-h-80 overflow-y-auto">
                                {alerts.length > 0 ? alerts.map(alert => (
                                    <div key={alert.id} className="p-3 text-sm text-gray-700 border-b last:border-0">
                                        {alert.message}
                                        <p className="text-xs text-gray-400 mt-1">{new Date(alert.created_at).toLocaleString()}</p>
                                    </div>
                                )) : (
                                    <p className="p-4 text-sm text-gray-500">{t('alerts.noAlerts')}</p>
                                )}
                            </div>
                            {alerts.length > 0 && (
                                <div className="p-2 bg-gray-50">
                                    <button onClick={handleMarkAlertsRead} className="w-full text-center text-sm font-medium text-blue-600 active:text-blue-800">
                                        {t('alerts.markAllRead')}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="relative">
                    <button
                        onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
                        className="p-2 rounded-full active:bg-gray-200 transition-colors"
                    >
                       <LanguageIcon className="h-6 w-6 text-gray-600" />
                    </button>
                    {isLangMenuOpen && (
                        <div className="absolute right-0 mt-2 w-32 bg-white rounded-md shadow-lg z-40 ring-1 ring-black ring-opacity-5">
                            {Object.entries(languageNames).map(([code, name]) => (
                            <button
                                key={code}
                                onClick={() => { setLanguage(code as 'en' | 'hi' | 'mr'); setIsLangMenuOpen(false); }}
                                className={`block w-full text-left px-4 py-3 text-sm border-b last:border-0 ${language === code ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-gray-700'} active:bg-gray-100`}
                            >
                                {name}
                            </button>
                            ))}
                        </div>
                    )}
                </div>

                <button
                    onClick={handleSync}
                    disabled={syncStatus === 'syncing' || !online}
                    className={`relative flex items-center justify-center p-2 rounded-full active:bg-gray-200 disabled:opacity-50 transition-colors ${!online ? 'text-red-400' : 'text-blue-600'}`}
                    title={!online ? t('dashboard.offlineMessage') : t('tooltips.sync')}
                >
                    {syncStatus === 'syncing' ? <SpinnerIcon className="h-6 w-6 animate-spin" /> : <SyncIconNav className="h-6 w-6" />}

                    {/* Status Dot */}
                    <span className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full border-2 border-white ${online ? 'bg-green-500' : 'bg-red-500'}`}></span>

                    {pendingCount > 0 && <span className="absolute top-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-1 ring-white">{pendingCount}</span>}
                </button>

                <button
                    onClick={handleLogout}
                    className="p-2 rounded-full active:bg-gray-200 transition-colors text-gray-500 hover:text-red-600"
                    title={t('tooltips.logout')}
                >
                    <ArrowRightOnRectangleIcon className="h-6 w-6" />
                </button>
            </div>
          </div>
        </header>

        {/* Main Content Area with Padding for Fixed Header/Footer */}
        <main className="container mx-auto px-4 pt-20 pb-24 flex justify-center min-h-[calc(100vh-4rem)]">
            <div className="w-full max-w-4xl">
                {renderMainContent()}
            </div>
        </main>

        {/* Fixed Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.05)] z-30 pb-[env(safe-area-inset-bottom)] border-t border-gray-100">
            <div className="container mx-auto grid grid-cols-6 h-16">
                <NavButton icon={HomeIcon} label={t('nav.home')} isActive={view === 'home'} onClick={() => handleNavigation('home')} />
                <NavButton icon={MilkIcon} label={t('nav.milk')} isActive={view === 'milk'} onClick={() => handleNavigation('milk')} />
                <NavButton icon={QualityIcon} label={t('nav.quality')} isActive={view === 'quality'} onClick={() => handleNavigation('quality')} />
                <NavButton icon={FeedIconNav} label={t('nav.feed')} isActive={view === 'feed'} onClick={() => handleNavigation('feed')} />
                <NavButton icon={BookOpenIcon} label={t('nav.log')} isActive={view === 'log'} onClick={() => handleNavigation('log')} />
                <NavButton icon={AdminIcon} label={t('nav.admin')} isActive={view === 'admin'} onClick={() => setIsAdminPasswordModalOpen(true)} />
            </div>
        </nav>
      </div>

      <Modal
        isOpen={isAdminPasswordModalOpen}
        onClose={() => {
            setIsAdminPasswordModalOpen(false);
            setAdminPassword('');
            setAdminPasswordError('');
        }}
        title={t('adminPanel.password.title')}
      >
        <div className="space-y-4">
          <p>{t('adminPanel.password.prompt')}</p>
          <div>
            <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleAdminLogin()}
                className="w-full p-3 text-base border rounded-md focus:ring-2 focus:ring-blue-500 outline-none"
                autoFocus
                inputMode="numeric"
            />
             <button
                type="button"
                onClick={() => {
                    setIsAdminPasswordModalOpen(false);
                    setIsForgotPasswordModalOpen(true);
                }}
                className="text-xs text-blue-600 hover:underline mt-3 p-1"
              >
                {t('adminPanel.password.forgot')}
            </button>
          </div>
          {adminPasswordError && <p className="text-sm text-red-500">{adminPasswordError}</p>}
          <button
            onClick={handleAdminLogin}
            className="w-full bg-blue-600 text-white font-semibold py-3 px-4 rounded-md active:bg-blue-700 touch-manipulation"
          >
            {t('adminPanel.buttons.login')}
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={isForgotPasswordModalOpen}
        onClose={() => setIsForgotPasswordModalOpen(false)}
        title={t('adminPanel.password.forgotTitle')}
      >
        <div className="space-y-4 text-sm text-gray-700">
            <p dangerouslySetInnerHTML={{ __html: t('adminPanel.password.forgotInstructions')}} />
        </div>
      </Modal>

      <ManualEntryModal
        isOpen={isManualEntryModalOpen}
        onClose={() => {
            setIsManualEntryModalOpen(false);
            setManualEntryError(null);
        }}
        onFind={handleFindFarmerByCode}
        isLoading={isFindingFarmer}
        error={manualEntryError}
      />
    </ErrorBoundary>
  );
};

const NavButton: React.FC<{ icon: React.ElementType<{className?:string}>, label: string, isActive: boolean, onClick: () => void }> = ({ icon: Icon, label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className="group relative flex flex-col items-center justify-end h-full w-full pb-3 focus:outline-none touch-manipulation"
    >
        <div className={`
            absolute transition-all duration-300 cubic-bezier(0.4, 0, 0.2, 1) flex items-center justify-center
            ${isActive
                ? '-top-6 h-14 w-14 bg-gradient-to-br from-blue-600 to-blue-500 rounded-full shadow-lg shadow-blue-200/50 ring-4 ring-white transform scale-100'
                : 'top-2 h-6 w-6 bg-transparent scale-100'
            }
        `}>
            <Icon className={`transition-all duration-300 ${isActive ? 'h-7 w-7 text-white' : 'h-6 w-6 text-gray-400 group-hover:text-gray-600'}`} />
        </div>
        <span className={`text-[10px] font-medium leading-none transition-all duration-300 z-10 ${isActive ? 'text-blue-600 font-bold translate-y-0.5' : 'text-gray-400'}`}>
            {label}
        </span>
    </button>
);

export default App;
