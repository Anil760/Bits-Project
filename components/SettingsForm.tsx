
import React, { useState, useRef, useEffect } from 'react';
import type { AppSettings } from '../types';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { SpinnerIcon, CameraIcon, TrashIcon, ExclamationTriangleIcon, SyncIcon, CurrencyRupeeIcon, ClockIcon, ArrowDownTrayIcon, ArrowUpTrayIcon } from './icons/Icons';
import { wipeAllData, fetchAllDataForBackup, restoreData } from '../services/apiService';
import { clearTransactionData } from '../services/storageService';

interface SettingsFormProps {
  settings: AppSettings;
  onSave: (settings: Partial<AppSettings>) => Promise<void>;
}

const fileToDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

const SettingsForm: React.FC<SettingsFormProps> = ({ settings, onSave }) => {
  const { t } = useI18n();
  const { addToast } = useToast();

  // General form state
  const [showTotalMilk, setShowTotalMilk] = useState(settings.showTotalMilkOnDashboard);
  const [allowFileUploads, setAllowFileUploads] = useState(settings.allowFileUploads);
  const [autoDownloadImages, setAutoDownloadImages] = useState(settings.autoDownloadImages);
  const [appName, setAppName] = useState(settings.appName);

  // Credit Config State
  const [enableCreditCheck, setEnableCreditCheck] = useState(settings.enableCreditCheck);
  const [creditLookbackDays, setCreditLookbackDays] = useState(settings.creditLookbackDays);
  const [creditMilkPrice, setCreditMilkPrice] = useState(settings.creditMilkPrice);
  const [creditRatio, setCreditRatio] = useState(settings.creditRatio);

  // Logo-specific state
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(settings.appLogoUrl);

  // Control state
  const [isSaving, setIsSaving] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShowTotalMilk(settings.showTotalMilkOnDashboard);
    setAllowFileUploads(settings.allowFileUploads);
    setAutoDownloadImages(settings.autoDownloadImages);
    setAppName(settings.appName);
    setLogoPreview(settings.appLogoUrl);
    setEnableCreditCheck(settings.enableCreditCheck);
    setCreditLookbackDays(settings.creditLookbackDays);
    setCreditMilkPrice(settings.creditMilkPrice);
    setCreditRatio(settings.creditRatio);
    setLogoFile(null);
  }, [settings]);

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setError('Please upload a valid image file.');
        return;
      }
      setError('');
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);

    try {
        let finalLogoUrl = settings.appLogoUrl;

        if (logoFile) {
            finalLogoUrl = await fileToDataUrl(logoFile);
        } else if (!logoPreview) { // Logo was explicitly removed
            finalLogoUrl = null;
        }

        await onSave({
            showTotalMilkOnDashboard: showTotalMilk,
            allowFileUploads: allowFileUploads,
            autoDownloadImages: autoDownloadImages,
            appName: appName,
            appLogoUrl: finalLogoUrl,
            enableCreditCheck,
            creditLookbackDays,
            creditMilkPrice,
            creditRatio
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        throw err;
    } finally {
        setIsSaving(false);
    }
  };

  const handleBackup = async () => {
      setIsBackingUp(true);
      try {
          const backupData = await fetchAllDataForBackup();
          const jsonStr = JSON.stringify(backupData, null, 2);
          const blob = new Blob([jsonStr], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `shivansh_dairy_backup_${new Date().toISOString().split('T')[0]}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          addToast("Backup downloaded successfully.", 'success');
      } catch (err) {
          console.error(err);
          addToast("Failed to create backup. Ensure you are online.", 'error');
      } finally {
          setIsBackingUp(false);
      }
  };

  const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          if (window.confirm("⚠️ RESTORE WARNING: This will overwrite settings and add data from the backup. Are you sure?")) {
              setIsRestoring(true);
              const reader = new FileReader();
              reader.onload = async (event) => {
                  try {
                      const json = JSON.parse(event.target?.result as string);
                      await restoreData(json);
                      addToast("Data restored successfully!", 'success');
                      setTimeout(() => window.location.reload(), 1500);
                  } catch (err) {
                      console.error(err);
                      addToast("Restore failed. Invalid file or network error.", 'error');
                  } finally {
                      setIsRestoring(false);
                  }
              };
              reader.readAsText(file);
          }
      }
      e.target.value = ''; // Reset
  }

  const handleWipeData = async () => {
      if (window.confirm("⚠️ DANGER: This will DELETE ALL data from the SERVER database and this device.\n\nAre you sure?")) {
          setIsWiping(true);
          try {
              await wipeAllData();
              addToast("Server data wiped.", 'success');
              clearTransactionData();
              addToast("Local data cleared.", 'success');
              setTimeout(() => window.location.reload(), 1500);
          } catch (err) {
              console.error(err);
              const msg = err instanceof Error ? err.message : String(err);
              addToast("Server wipe failed: " + msg, 'error');
              if (window.confirm("Server wipe failed. Do you want to clear local data anyway?")) {
                  clearTransactionData();
                  window.location.reload();
              }
          } finally {
              setIsWiping(false);
          }
      }
  };

  const handleClearLocalCache = () => {
      if (window.confirm("This will clear the data stored ON THIS DEVICE only. Use this if you wiped the server manually and the app is out of sync.")) {
          setIsClearingCache(true);
          clearTransactionData();
          addToast("Local cache cleared. Reloading...", 'success');
          setTimeout(() => window.location.reload(), 1000);
      }
  }

  return (
    <div className="space-y-8">
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-sm space-y-6">
        <h3 className="text-lg font-medium leading-6 text-gray-900">{t('adminPanel.settings.title')}</h3>

        {/* Branding Section */}
        <div className="space-y-4 border-b border-gray-200 pb-6">
            <div>
                <label htmlFor="appName" className="block text-sm font-medium text-gray-900">
                {t('adminPanel.settings.appName')}
                </label>
                <input
                type="text"
                id="appName"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"
                />
                <p className="mt-1 text-xs text-gray-500">{t('adminPanel.settings.appNameDesc')}</p>
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-900">
                {t('adminPanel.settings.appLogo')}
                </label>
                <div className="mt-2 flex items-center space-x-4">
                {logoPreview ? (
                    <img src={logoPreview} alt="App Logo Preview" className="h-16 w-16 rounded-md object-contain bg-gray-100 p-1 border" />
                ) : (
                    <div className="h-16 w-16 rounded-md bg-gray-100 flex items-center justify-center text-gray-400 border">
                    <CameraIcon className="h-8 w-8" />
                    </div>
                )}
                <div className="flex flex-col space-y-2">
                    <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-sm bg-white border border-gray-300 text-gray-800 rounded-md hover:bg-gray-100"
                    >
                    {t('adminPanel.buttons.upload')}
                    </button>
                    {logoPreview && (
                    <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="px-3 py-1.5 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 rounded-md"
                    >
                        {t('adminPanel.buttons.delete')}
                    </button>
                    )}
                </div>
                </div>
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleLogoChange}
                    accept="image/png, image/jpeg, image/svg+xml, image/webp"
                    className="sr-only"
                />
                <p className="mt-2 text-xs text-gray-500">{t('adminPanel.settings.appLogoUrlDesc')}</p>
            </div>
        </div>

        {/* Credit Control Section */}
        <div className="space-y-4 border-b border-gray-200 pb-6">
            <h4 className="text-md font-medium text-gray-800 flex items-center">
                <CurrencyRupeeIcon className="h-5 w-5 mr-2 text-gray-500" />
                Smart Credit Control
            </h4>

            <div className="relative flex items-start">
                <div className="flex h-6 items-center">
                <input
                    id="enableCreditCheck"
                    name="enableCreditCheck"
                    type="checkbox"
                    checked={enableCreditCheck}
                    onChange={(e) => setEnableCreditCheck(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-600"
                />
                </div>
                <div className="ml-3 text-sm leading-6">
                <label htmlFor="enableCreditCheck" className="font-medium text-gray-900">Enable Credit Limits</label>
                <p className="text-gray-500">Prevent feed sales if farmer exceeds their credit limit.</p>
                </div>
            </div>

            {enableCreditCheck && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-md border border-gray-200">
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Lookback Period (Days)</label>
                        <input
                            type="number"
                            value={creditLookbackDays}
                            onChange={e => setCreditLookbackDays(Number(e.target.value))}
                            className="block w-full p-2 border border-gray-300 rounded-md text-sm"
                        />
                        <p className="text-xs text-gray-500 mt-1">Calculate auto-limit based on milk from last {creditLookbackDays} days.</p>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Fallback Price (₹/L)</label>
                        <input
                            type="number"
                            value={creditMilkPrice}
                            onChange={e => setCreditMilkPrice(Number(e.target.value))}
                            className="block w-full p-2 border border-gray-300 rounded-md text-sm"
                        />
                        <p className="text-xs text-gray-500 mt-1">Used if no Quality Check data exists for a specific day.</p>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Credit Ratio (%)</label>
                        <input
                            type="number"
                            value={creditRatio}
                            onChange={e => setCreditRatio(Number(e.target.value))}
                            className="block w-full p-2 border border-gray-300 rounded-md text-sm"
                        />
                        <p className="text-xs text-gray-500 mt-1">Percent of total milk value allowed as credit.</p>
                    </div>
                </div>
            )}
        </div>

        {/* Toggle Switches */}
        <div className="space-y-3">
            <div className="relative flex items-start">
                <div className="flex h-6 items-center">
                <input
                    id="showTotalMilk"
                    name="showTotalMilk"
                    type="checkbox"
                    checked={showTotalMilk}
                    onChange={(e) => setShowTotalMilk(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-600"
                />
                </div>
                <div className="ml-3 text-sm leading-6">
                <label htmlFor="showTotalMilk" className="font-medium text-gray-900">{t('adminPanel.settings.showTotalMilk')}</label>
                <p className="text-gray-500">{t('adminPanel.settings.showTotalMilkDesc')}</p>
                </div>
            </div>

            <div className="relative flex items-start">
                <div className="flex h-6 items-center">
                <input
                    id="allowFileUploads"
                    name="allowFileUploads"
                    type="checkbox"
                    checked={allowFileUploads}
                    onChange={(e) => setAllowFileUploads(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-600"
                />
                </div>
                <div className="ml-3 text-sm leading-6">
                <label htmlFor="allowFileUploads" className="font-medium text-gray-900">{t('adminPanel.settings.allowFileUploads')}</label>
                <p className="text-gray-500">{t('adminPanel.settings.allowFileUploadsDesc')}</p>
                </div>
            </div>

            <div className="relative flex items-start">
                <div className="flex h-6 items-center">
                <input
                    id="autoDownloadImages"
                    name="autoDownloadImages"
                    type="checkbox"
                    checked={autoDownloadImages}
                    onChange={(e) => setAutoDownloadImages(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-600"
                />
                </div>
                <div className="ml-3 text-sm leading-6">
                <label htmlFor="autoDownloadImages" className="font-medium text-gray-900">{t('adminPanel.settings.autoDownloadImages')}</label>
                <p className="text-gray-500">{t('adminPanel.settings.autoDownloadImagesDesc')}</p>
                </div>
            </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end pt-4">
            <button type="submit" disabled={isSaving} className="px-6 py-2 bg-blue-600 text-white rounded-md shadow-sm hover:bg-blue-700 disabled:bg-blue-300 flex items-center">
            {isSaving && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin"/>}
            {t('adminPanel.buttons.save')}
            </button>
        </div>
        </form>

        {/* Data Management Zone */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-medium leading-6 text-gray-900 mb-4">Data Management</h3>

            {/* Backup & Restore Section */}
            <div className="mb-6 p-4 bg-green-50 rounded-lg border border-green-200 flex flex-col gap-4">
                <div className="flex justify-between items-center">
                    <div>
                        <p className="text-sm font-bold text-green-800">System Backup</p>
                        <p className="text-xs text-green-600">Download all data as JSON.</p>
                    </div>
                    <button
                        type="button"
                        onClick={handleBackup}
                        disabled={isBackingUp}
                        className="px-4 py-2 bg-white text-green-700 border border-green-300 rounded-md hover:bg-green-100 flex items-center shadow-sm text-sm font-medium"
                    >
                        {isBackingUp ? <SpinnerIcon className="h-4 w-4 mr-2 animate-spin" /> : <ArrowDownTrayIcon className="h-4 w-4 mr-2" />}
                        Backup
                    </button>
                </div>

                <div className="border-t border-green-200 pt-4 flex justify-between items-center">
                    <div>
                        <p className="text-sm font-bold text-green-800">Restore Data</p>
                        <p className="text-xs text-green-600">Upload a JSON backup to restore.</p>
                    </div>
                    <div className="relative">
                        <input
                            type="file"
                            accept=".json"
                            onChange={handleRestoreFileChange}
                            ref={restoreInputRef}
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={() => restoreInputRef.current?.click()}
                            disabled={isRestoring}
                            className="px-4 py-2 bg-white text-green-700 border border-green-300 rounded-md hover:bg-green-100 flex items-center shadow-sm text-sm font-medium"
                        >
                            {isRestoring ? <SpinnerIcon className="h-4 w-4 mr-2 animate-spin" /> : <ArrowUpTrayIcon className="h-4 w-4 mr-2" />}
                            Restore
                        </button>
                    </div>
                </div>
            </div>

            {/* Danger Zone */}
            <div className="flex items-center space-x-2 mb-4">
                <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
                <span className="text-sm font-bold text-red-700 uppercase">Danger Zone</span>
            </div>

            <div className="flex flex-col space-y-4 sm:flex-row sm:space-y-0 sm:space-x-4">
                <button
                    type="button"
                    onClick={handleWipeData}
                    disabled={isWiping || isClearingCache}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 flex items-center justify-center disabled:opacity-50 shadow-sm text-sm font-medium"
                >
                    {isWiping ? <SpinnerIcon className="h-4 w-4 mr-2 animate-spin" /> : <TrashIcon className="h-4 w-4 mr-2" />}
                    Wipe Server & App Data
                </button>

                <button
                    type="button"
                    onClick={handleClearLocalCache}
                    disabled={isWiping || isClearingCache}
                    className="flex-1 px-4 py-2 bg-white border border-red-300 text-red-700 rounded-md hover:bg-red-50 flex items-center justify-center disabled:opacity-50 shadow-sm text-sm font-medium"
                >
                    {isClearingCache ? <SpinnerIcon className="h-4 w-4 mr-2 animate-spin" /> : <SyncIcon className="h-4 w-4 mr-2" />}
                    Clear Local Cache Only
                </button>
            </div>
        </div>
    </div>
  );
};

export default SettingsForm;