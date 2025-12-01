
import React, { useState, useEffect, useMemo } from 'react';
import type { Farmer, MilkSubmission, FeedSubmission, QualitySubmission, AppSettings } from '../types';
import MilkCollectionForm from './MilkCollectionForm';
import FeedSaleForm from './FeedSaleForm';
import QualityCheckForm from './QualityCheckForm';
import { ClockIcon, CameraIcon, SpinnerIcon, UserIcon, MapIcon, XCircleIcon } from './icons/Icons';
import { getSubmissionsForFarmer, removeSubmissionFromLocal, updateSubmissionInLocal } from '../services/storageService';
import { updateFarmer, fetchFarmerTransactions, updateMilkSubmission, updateFeedSubmission, updateQualitySubmission, deleteSubmission } from '../services/apiService';
import { processImage } from '../utils/imageUtils';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { MilkHistoryItem, FeedHistoryItem, QualityHistoryItem } from './HistoryItems';
import Camera from './Camera';
import { calculateMilkPrice } from '../utils/rateUtils';
import EditTransactionModal from './EditTransactionModal';

type View = 'milk' | 'quality' | 'feed';
type Tab = 'forms' | 'ledger';

interface Submissions {
  milk: MilkSubmission[];
  feed: FeedSubmission[];
  quality: QualitySubmission[];
}

interface FarmerDetailsProps {
  farmer: Farmer;
  onBack: () => void;
  view: View;
  shift: 'Morning' | 'Evening';
  date: string; // Global date from App
  initialTab?: Tab;
  appSettings: AppSettings;
  onMilkSuccess?: () => void;
}

const FarmerDetails: React.FC<FarmerDetailsProps> = ({ farmer, onBack, view, shift, date, initialTab = 'forms', appSettings, onMilkSuccess }) => {
  const { t } = useI18n();
  const { addToast } = useToast();
  const [history, setHistory] = useState<Submissions>({ milk: [], feed: [], quality: [] });
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Photo Update State
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);
  const [currentFarmerImage, setCurrentFarmerImage] = useState<string | undefined>(farmer.image_url);

  // Image Preview State
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Edit/Delete State
  const [editingItem, setEditingItem] = useState<{type: 'milk'|'feed'|'quality', item: any} | null>(null);

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
        // 1. Get Local Data (Pending & Recent Local)
        const localData = getSubmissionsForFarmer(farmer.id);

        // 2. Get Server Data (Confirmed History)
        const serverData = await fetchFarmerTransactions(farmer.id);

        // 3. Merge & Deduplicate with Smart Priority
        const mergeLists = <T extends { id: string, timestamp: number, updatedAt?: number }>(local: T[], server: T[]): T[] => {
            const map = new Map<string, T>();

            // Baseline: Server Data
            server.forEach(item => map.set(item.id, item));

            // Overlay: Local Data
            local.forEach(localItem => {
                const serverItem = map.get(localItem.id);
                if (!serverItem) {
                    // Item exists only locally (Pending/Offline)
                    map.set(localItem.id, localItem);
                } else {
                    // Item exists on both. Check which is newer.
                    // We compare timestamps to ensure we don't overwrite a recent local edit with stale server data.
                    const serverUpdate = serverItem.updatedAt || 0;
                    const localUpdate = localItem.updatedAt || 0;

                    if (localUpdate > serverUpdate) {
                        map.set(localItem.id, localItem);
                    }
                }
            });
            return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
        };

        setHistory({
            milk: mergeLists(localData.milk, serverData.milk as MilkSubmission[]),
            feed: mergeLists(localData.feed, serverData.feed as FeedSubmission[]),
            quality: mergeLists(localData.quality, serverData.quality as QualitySubmission[])
        });

    } catch (e) {
        console.error("Failed to load full history", e);
        setHistory(getSubmissionsForFarmer(farmer.id));
    } finally {
        setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
    setCurrentFarmerImage(farmer.image_url);
  }, [farmer.id, farmer.image_url]);

  const handleSubmissionSuccess = () => {
    loadHistory();
    onBack();
  };

  const handleQualitySubmissionSuccess = () => {
    loadHistory();
    onBack();
  }

  const totalFeedDebit = useMemo(() => {
    return history.feed.reduce((acc, item) => acc + (item.totalCost || 0), 0);
  }, [history]);

  const getMilkEarnings = (milkItem: MilkSubmission) => {
      if (!appSettings) return 0;
      const weight = parseFloat(milkItem.weight);
      if (isNaN(weight) || weight <= 0) return 0;

      // Find matching quality (heuristic: closest timestamp within 12 hours)
      const collectionTime = milkItem.timestamp;
      let matchedQuality: QualitySubmission | null = null;
      let minDiff = Infinity;

      for (const q of history.quality) {
          const diff = Math.abs(q.timestamp - collectionTime);
          if (diff < 12 * 60 * 60 * 1000) {
              if (diff < minDiff) {
                  minDiff = diff;
                  matchedQuality = q;
              }
          }
      }

      let price = appSettings.creditMilkPrice || 0; // Fallback price

      if (matchedQuality) {
          const fat = parseFloat(matchedQuality.fat) || 0;
          const snf = parseFloat(matchedQuality.snf) || 0;
          const clr = parseFloat(matchedQuality.density) || 0;

          let isCow = true;
          if (farmer.cattle_type) {
              isCow = farmer.cattle_type === 'Cow';
          } else {
              isCow = fat < 5.0;
          }

          price = calculateMilkPrice(fat, snf, appSettings.milkRates, isCow ? 'Cow' : 'Buffalo', clr);
      } else if (appSettings.milkRates.calculationMethod === 'LiterOnly') {
          price = appSettings.milkRates.literOnlyRate;
      }

      return weight * price;
  };

  // --- Smart Credit Limit Calculation (Advanced Slab-Based Model) ---
  const effectiveCreditLimit = useMemo(() => {
      if (!appSettings.enableCreditCheck) return 0;

      if (farmer.credit_mode === 'Manual') {
          return farmer.credit_limit || 0;
      } else if (farmer.credit_mode === 'Auto') {
          const days = appSettings.creditLookbackDays || 10;
          const cutoffTime = Date.now() - (days * 24 * 60 * 60 * 1000);
          const ratio = (appSettings.creditRatio || 50) / 100;

          const relevantMilk = history.milk.filter(m => m.timestamp >= cutoffTime);

          let totalValue = 0;
          relevantMilk.forEach(milk => {
              totalValue += getMilkEarnings(milk);
          });

          return Math.round(totalValue * ratio);
      }
      return 0;
  }, [farmer.credit_mode, farmer.credit_limit, farmer.cattle_type, appSettings, history.milk, history.quality]);


  // --- Profile Photo Logic ---
  const handlePhotoUpdate = async (file: File) => {
      setIsUpdatingPhoto(true);
      try {
          const base64 = await processImage(file, { maxWidth: 400, quality: 0.8 });
          const imageUrl = `data:image/jpeg;base64,${base64}`;
          await updateFarmer(farmer.id, { image_url: imageUrl });
          setCurrentFarmerImage(imageUrl);
          addToast("Profile photo updated!", 'success');
      } catch (e) {
          console.error("Failed to update profile photo", e);
          addToast("Failed to update photo.", 'error');
      } finally {
          setIsUpdatingPhoto(false);
      }
  };

  // --- Transaction Editing ---

  // Fraud Prevention: Only allow editing within 24 hours of creation
  const canEdit = (timestamp: number) => {
      const ONE_DAY_MS = 24 * 60 * 60 * 1000;
      return (Date.now() - timestamp) < ONE_DAY_MS;
  };

  const handleEdit = (type: 'milk'|'feed'|'quality', item: any) => {
      if (!canEdit(item.timestamp)) {
          addToast("Cannot edit records older than 24 hours.", 'error');
          return;
      }
      setEditingItem({ type, item });
  };

  const handleUpdateTransaction = async (id: string, updates: any) => {
      if (!editingItem) return;
      const type = editingItem.type;

      // Capture original state for revert
      const originalItem = history[type].find((item: any) => item.id === id);

      // 1. Optimistic UI Update
      setHistory(prev => ({
          ...prev,
          [type]: prev[type].map((item: any) =>
              item.id === id ? { ...item, ...updates, updatedAt: Date.now() } : item
          )
      }));

      // 2. Update Local Storage (to persist between reloads/offline)
      updateSubmissionInLocal(farmer.id, type, id, { ...updates, updatedAt: Date.now() });

      try {
          if (type === 'milk') await updateMilkSubmission(id, updates);
          if (type === 'feed') await updateFeedSubmission(id, updates);
          if (type === 'quality') await updateQualitySubmission(id, updates);
          addToast("Transaction updated.", 'success');
          // No need to reload history immediately since we updated optimistically
      } catch (e) {
          console.error(e);
          addToast("Failed to update on server. Reverting...", 'error');

          // Revert Local Storage
          if (originalItem) {
              updateSubmissionInLocal(farmer.id, type, id, originalItem);
          }

          loadHistory(); // Revert on failure
      }
  };

  const handleDelete = async (type: 'milk'|'feed'|'quality', id: string, timestamp: number) => {
      if (!id) {
          addToast("Invalid record ID.", 'error');
          return;
      }

      if (!canEdit(timestamp)) {
          addToast("Cannot delete records older than 24 hours.", 'error');
          return;
      }

      if (window.confirm("Are you sure you want to delete this record? This cannot be undone.")) {
          // 1. Optimistic Update: Immediately remove from UI
          const previousHistory = { ...history }; // Backup for revert

          setHistory(prev => ({
              ...prev,
              [type]: prev[type].filter((item: any) => item.id !== id)
          }));

          try {
              // 2. Delete from local storage/outbox first
              // This returns true if the item was ONLY local (pending)
              const wasPending = removeSubmissionFromLocal(id, farmer.id);

              // 3. Try server delete (if it wasn't just a local pending item)
              if (!wasPending) {
                  await deleteSubmission(type, id);
              }

              addToast("Record deleted.", 'success');

              // 4. Force reload to ensure server state matches UI
              // (This prevents ghost records if the server delete actually failed silently or partial sync occurred)
              setTimeout(() => loadHistory(), 500);

          } catch (e) {
              console.error("Delete failed:", e);
              addToast("Failed to delete from server. Restoring...", 'error');
              // Revert optimistic update
              setHistory(previousHistory);
          }
      }
  };

  const renderForm = () => {
    if (view === 'milk') {
        return <MilkCollectionForm
            farmer={farmer}
            shift={shift}
            initialDate={date}
            onSubmissionSuccess={() => {
                loadHistory();
                if (onMilkSuccess) {
                    onMilkSuccess();
                } else {
                    handleSubmissionSuccess();
                }
            }}
            appSettings={appSettings}
        />
    }
    if (view === 'quality') {
        return <QualityCheckForm
            farmer={farmer}
            shift={shift}
            initialDate={date}
            onSubmissionSuccess={handleQualitySubmissionSuccess}
            appSettings={appSettings}
        />
    }
    if (view === 'feed') {
        return <FeedSaleForm
            farmer={farmer}
            shift={shift}
            onSubmissionSuccess={handleSubmissionSuccess}
            appSettings={appSettings}
            currentFeedDebt={totalFeedDebit}
            effectiveCreditLimit={effectiveCreditLimit} // NEW: Pass calculated limit
        />
    }
    return null;
  }

  return (
    <div className="space-y-4">
      {isCameraOpen && <Camera onCapture={handlePhotoUpdate} onClose={() => setIsCameraOpen(false)} />}

      {/* Farmer Profile Card */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-start gap-4">
          <div className="relative group flex-shrink-0">
              <div
                  className="w-16 h-16 rounded-full bg-gray-100 overflow-hidden border border-gray-200 flex items-center justify-center cursor-pointer"
                  onClick={() => currentFarmerImage && setIsPreviewOpen(true)}
              >
                  {isUpdatingPhoto ? (
                      <SpinnerIcon className="h-6 w-6 text-blue-600 animate-spin" />
                  ) : currentFarmerImage ? (
                      <img src={currentFarmerImage} alt="" className="w-full h-full object-cover" />
                  ) : (
                      <UserIcon className="h-8 w-8 text-gray-400" />
                  )}
              </div>
              <button
                  onClick={(e) => { e.stopPropagation(); setIsCameraOpen(true); }}
                  className="absolute -bottom-1 -right-1 bg-white p-1.5 rounded-full shadow-md border border-gray-200 text-blue-600 active:bg-blue-50 z-10"
                  title="Update Photo"
              >
                  <CameraIcon className="h-3 w-3" />
              </button>
          </div>

          <div className="flex-1 min-w-0">
              <div className="flex justify-between items-start">
                  <div>
                      <h3 className="font-bold text-gray-900 leading-tight">{farmer.name}</h3>
                      <p className="text-xs text-gray-500">{farmer.code}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                      {farmer.village && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                              <MapIcon className="h-3 w-3 mr-1" />
                              {farmer.village}
                          </span>
                      )}
                      {farmer.cattle_type && (
                          <span className={`text-[10px] px-2 py-0.5 rounded border ${farmer.cattle_type === 'Cow' ? 'bg-orange-50 text-orange-700 border-orange-100' : 'bg-gray-800 text-white border-gray-600'}`}>
                              {farmer.cattle_type}
                          </span>
                      )}
                  </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-600">
                  {farmer.mobile_number && (
                      <div className="truncate">
                          <span className="text-gray-400 mr-1">Mob:</span> {farmer.mobile_number}
                      </div>
                  )}
                  {farmer.bank_name && (
                      <div className="truncate col-span-2">
                          <span className="text-gray-400 mr-1">Bank:</span> {farmer.bank_name}
                          {farmer.account_number && ` - ...${farmer.account_number.slice(-4)}`}
                      </div>
                  )}
              </div>
          </div>
      </div>

      <div className="flex border-b">
        <TabButton title={t('farmerDetails.formsTab')} isActive={activeTab === 'forms'} onClick={() => setActiveTab('forms')} />
        <TabButton title={t('farmerDetails.ledgerTab')} isActive={activeTab === 'ledger'} onClick={() => setActiveTab('ledger')} />
      </div>

      <main className="space-y-4">
        {activeTab === 'forms' && (
           <div className="space-y-4">
            {renderForm()}
          </div>
        )}
        {activeTab === 'ledger' && (
           <section className="space-y-4">
            <div className="bg-white p-4 rounded-lg shadow-md space-y-4">
                <div className="flex justify-between items-center">
                    <div>
                        <p className="text-xs text-gray-500 uppercase font-bold">Current Debt</p>
                        <p className="text-lg font-bold text-red-700">₹{totalFeedDebit.toFixed(0)}</p>
                    </div>
                    {effectiveCreditLimit > 0 && (
                        <div className="text-right">
                            <p className="text-xs text-gray-500 uppercase font-bold">Limit ({farmer.credit_mode || 'Manual'})</p>
                            <p className="text-lg font-bold text-blue-700">₹{effectiveCreditLimit.toFixed(0)}</p>
                        </div>
                    )}
                </div>
                {effectiveCreditLimit > 0 && (
                    <div className="w-full bg-gray-200 rounded-full h-2.5">
                        <div
                            className={`h-2.5 rounded-full ${totalFeedDebit > effectiveCreditLimit ? 'bg-red-600' : 'bg-blue-600'}`}
                            style={{ width: `${Math.min(100, (totalFeedDebit / effectiveCreditLimit) * 100)}%` }}
                        ></div>
                    </div>
                )}
            </div>
            <div className="flex items-center space-x-2">
              <ClockIcon className="h-6 w-6 text-gray-600"/>
              <h2 className="text-xl font-semibold text-gray-800">{t('farmerDetails.submissionHistory')}</h2>
              {isLoadingHistory && <SpinnerIcon className="h-4 w-4 animate-spin text-gray-500" />}
            </div>
            <div className="bg-white p-4 rounded-lg shadow-md space-y-6 max-h-96 overflow-y-auto">
              {history.milk.length === 0 && history.feed.length === 0 && history.quality.length === 0 ? (
                <p className="text-gray-500 text-center py-4">{t('farmerDetails.noSubmissions')}</p>
              ) : (
                <>
                  {history.milk.map(item => (
                      <MilkHistoryItem
                        key={`${item.id}-${item.updatedAt || 0}`} // Added updatedAt to key for instant re-render
                        item={item}
                        earnings={getMilkEarnings(item)}
                        isProcessing={item.isProcessing}
                        onEdit={canEdit(item.timestamp) ? () => handleEdit('milk', item) : undefined}
                        onDelete={canEdit(item.timestamp) ? () => handleDelete('milk', item.id, item.timestamp) : undefined}
                      />
                  ))}
                  {history.feed.map(item => (
                      <FeedHistoryItem
                        key={`${item.id}-${item.updatedAt || 0}`} // Added updatedAt
                        item={item}
                        isProcessing={item.isProcessing}
                        onEdit={canEdit(item.timestamp) ? () => handleEdit('feed', item) : undefined}
                        onDelete={canEdit(item.timestamp) ? () => handleDelete('feed', item.id, item.timestamp) : undefined}
                      />
                  ))}
                  {history.quality.map(item => (
                      <QualityHistoryItem
                        key={`${item.id}-${item.updatedAt || 0}`} // Added updatedAt
                        item={item}
                        isProcessing={item.isProcessing}
                        onEdit={canEdit(item.timestamp) ? () => handleEdit('quality', item) : undefined}
                        onDelete={canEdit(item.timestamp) ? () => handleDelete('quality', item.id, item.timestamp) : undefined}
                      />
                  ))}
                </>
              )}
            </div>
          </section>
        )}
      </main>

      {isPreviewOpen && currentFarmerImage && (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-95 backdrop-blur-sm p-4"
            onClick={() => setIsPreviewOpen(false)}
        >
            <div className="relative max-w-full max-h-full">
                <img
                    src={currentFarmerImage}
                    alt={farmer.name}
                    className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
                />
                <button
                    className="absolute -top-12 right-0 text-white p-2 hover:text-gray-300 transition-colors"
                    onClick={() => setIsPreviewOpen(false)}
                >
                    <XCircleIcon className="h-8 w-8" />
                </button>
            </div>
        </div>
      )}

      {editingItem && (
          <EditTransactionModal
              isOpen={true}
              onClose={() => setEditingItem(null)}
              type={editingItem.type}
              transaction={editingItem.item}
              onSave={handleUpdateTransaction}
          />
      )}

    </div>
  );
};

const TabButton: React.FC<{title: string; isActive: boolean; onClick: () => void;}> = ({title, isActive, onClick}) => (
    <button onClick={onClick} className={`px-4 py-2 text-sm font-medium transition-colors ${isActive ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
        {title}
    </button>
);

export default FarmerDetails;
