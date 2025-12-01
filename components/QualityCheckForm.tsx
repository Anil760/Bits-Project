
import React, { useState, useEffect, useRef } from 'react';
import { postQualitySubmission, fetchTelegramSettings } from '../services/apiService';
import { sendTelegramPhoto, sendTelegramMessage, sendTelegramAudio } from '../services/telegramService';
import { processImage, triggerDownload } from '../utils/imageUtils';
import { getCurrentLocation } from '../services/locationService';
import { readQualityCheckFromImage } from '../services/geminiService';
import type { Farmer, AppSettings, QualityProcessingPayload } from '../types';
import { CameraIcon, XCircleIcon, SpinnerIcon, CheckCircleIcon, ArrowUpTrayIcon, SparklesIcon, WrenchScrewdriverIcon, BluetoothIcon } from './icons/Icons';
import AudioRecorder from './AudioRecorder';
import Camera from './Camera';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import { useSerialScale } from '../hooks/useSerialScale';
import { useBluetoothScale } from '../hooks/useBluetoothScale';
import { generateUUID } from '../services/storageService';

interface ImageState {
    id: string;
    file: File;
    url: string;
    base64: string;
}

interface QualityCheckFormProps {
    farmer: Farmer;
    shift: 'Morning' | 'Evening';
    initialDate: string; // Global date
    onSubmissionSuccess: () => void;
    appSettings: AppSettings;
}

const QualityCheckForm: React.FC<QualityCheckFormProps> = ({ farmer, shift, initialDate, onSubmissionSuccess, appSettings }) => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const { driver } = useAuth();

    // Manual Entry State
    const [collectionDate, setCollectionDate] = useState(initialDate);
    const [collectionShift, setCollectionShift] = useState<'Morning' | 'Evening'>(shift);

    const [images, setImages] = useState<ImageState[]>([]);
    const [audioNote, setAudioNote] = useState<string | null>(null);
    const [fat, setFat] = useState('');
    const [snf, setSnf] = useState('');
    const [density, setDensity] = useState(''); // Changed from acidity
    const [water, setWater] = useState('');
    const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
    const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'submitting' | 'success'>('idle');
    const [location, setLocation] = useState<{lat: number, lng: number} | null>(null);
    const [isLocationLoading, setIsLocationLoading] = useState(true);
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // --- Serial/Bluetooth Analyzer Integration ---
    const handleExternalData = (data: string) => {
        const lower = data.toLowerCase();

        // Regex to find key-value pairs (Supports decimal and integers)
        const fatMatch = lower.match(/(?:f|fat)[:=\s]+(\d+(\.\d+)?)/);
        const snfMatch = lower.match(/(?:s|snf)[:=\s]+(\d+(\.\d+)?)/);
        const waterMatch = lower.match(/(?:w|wat)[:=\s]+(\d+(\.\d+)?)/);
        // Look for Density, Den, CLR, or D
        const densityMatch = lower.match(/(?:d|den|clr)[:=\s]+(\d+(\.\d+)?)/);

        if (fatMatch) setFat(fatMatch[1]);
        if (snfMatch) setSnf(snfMatch[1]);
        if (waterMatch) setWater(waterMatch[1]);
        if (densityMatch) setDensity(densityMatch[1]);

        // Fallback: Comma separated values
        if (!fatMatch && !snfMatch && data.includes(',')) {
            const parts = data.split(',').map(s => s.trim());
            if (parts.length >= 2) {
                const f = parseFloat(parts[0]);
                const s = parseFloat(parts[1]);
                if (!isNaN(f) && f > 0 && f < 20) setFat(parts[0]);
                if (!isNaN(s) && s > 0 && s < 20) setSnf(parts[1]);
            }
        }
    };

    const { isSupported: isSerialSupported, isConnected: isSerialConnected, connect: connectSerial, disconnect: disconnectSerial } = useSerialScale(handleExternalData);
    const { isSupported: isBleSupported, isConnected: isBleConnected, connect: connectBle, disconnect: disconnectBle } = useBluetoothScale(handleExternalData);


    useEffect(() => {
        getCurrentLocation()
            .then(setLocation)
            .catch(err => {
                console.warn("Could not get location:", err);
            })
            .finally(() => setIsLocationLoading(false));
    }, []);

    // Helper to validate values are within reasonable bounds
    const validateRange = (val: string, min: number, max: number) => {
        const num = parseFloat(val);
        if (isNaN(num)) return '';
        if (num < min || num > max) return '';
        return val;
    }

    const analyzeImageForQuality = async (base64: string) => {
        setIsAnalyzing(true);
        try {
            const results = await readQualityCheckFromImage(base64, t('gemini.readQualityPrompt'));

            // Validate Ranges to avoid hallucinations
            const validFat = validateRange(results.fat, 2.0, 15.0);
            const validSnf = validateRange(results.snf, 5.0, 13.0);
            const validDensity = validateRange(results.density, 15, 40); // e.g. 28, 30
            const validDensityFull = validateRange(results.density, 1.015, 1.040); // e.g. 1.028

            // Only auto-fill empty fields with valid data
            if (validFat && !fat) setFat(validFat);
            if (validSnf && !snf) setSnf(validSnf);

            // Handle density formats (CLR vs Specific Gravity)
            if (!density) {
                if (validDensity) setDensity(validDensity);
                else if (validDensityFull) setDensity(validDensityFull);
            }

            if (results.water && !water) setWater(results.water); // Water is usually 0-100

            if (validFat || validSnf) {
                 addToast("Quality metrics detected from image!", 'success');
            } else if (results.fat || results.snf) {
                 // AI found something, but it was out of range
                 console.warn("AI found values but they were out of expected range:", results);
                 addToast("Values detected but out of valid range. Please verify.", 'info');
            }

        } catch (error) {
             console.error("AI Analysis failed:", error);
        } finally {
            setIsAnalyzing(false);
        }
    };

    const handleFile = async (file: File) => {
        try {
            const now = new Date();
            const watermarkLines = [
                `Code: ${farmer.code} | ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`,
                `Loc: ${location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : 'N/A'}`,
            ];

            // Process image immediately
            // We let the utility decide optimization for 50KB limit
            const base64 = await processImage(file, { quality: 0.8, watermarkLines });
            const url = `data:image/jpeg;base64,${base64}`;
            const id = generateUUID();

             // Auto-download if enabled
             if (appSettings.autoDownloadImages) {
                const dateStr = now.toISOString().split('T')[0];
                const filename = `ShivanshDairy_Quality_${dateStr}_${collectionShift}_${farmer.code}_${now.getTime()}.jpg`;
                triggerDownload(url, filename);
            }

            setImages(prev => [...prev, { id, file, url, base64 }]);

            // Trigger AI analysis with processed image
            analyzeImageForQuality(base64);

        } catch (error) {
             console.error("Error processing image:", error);
             addToast(t('toasts.imageProcessError'), 'error');
        }
    };

    const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!event.target.files) return;
        const files = event.target.files;
        for (let i = 0; i < files.length; i++) {
            const file = files.item(i);
            if (file) handleFile(file);
        }
        event.target.value = '';
    };

    const handleCapture = (file: File) => {
        handleFile(file);
    };

    const handleRemoveImage = (idToRemove: string) => {
        const imageToRemove = images.find(img => img.id === idToRemove);
        if (imageToRemove) {
            URL.revokeObjectURL(imageToRemove.url);
        }
        setImages(prev => prev.filter(image => image.id !== idToRemove));
    };

    const handleSubmit = async (e?: React.FormEvent) => {
      if (e) e.preventDefault();

      if (!driver) {
        addToast('Driver not logged in.', 'error');
        return;
      }
      setSubmissionStatus('submitting');
      try {
        // Construct Timestamp from Date + Current Time
        const dateParts = collectionDate.split('-');
        const now = new Date();
        const timestampDate = new Date(
            parseInt(dateParts[0]),
            parseInt(dateParts[1]) - 1,
            parseInt(dateParts[2]),
            now.getHours(),
            now.getMinutes(),
            now.getSeconds()
        );
        const timestamp = timestampDate.getTime();

        // Aggregate processed images
        const rawImages = images.map(img => ({
            id: img.id,
            base64: img.base64,
        }));

        const payload: Omit<QualityProcessingPayload, 'jobId'> = {
            farmer,
            driverId: driver.id,
            shift: collectionShift, // Use selected shift
            rawImages,
            audioNote,
            manualValues: { fat, snf, density, water },
            location,
            timestamp: timestamp,
            prompt: t('gemini.readQualityPrompt'),
            appSettings,
        };

        await postQualitySubmission(payload);

        // --- Send Telegram Notification Immediately ---
        try {
            const settings = await fetchTelegramSettings();
            if (settings?.botToken && settings.chatId) {
              const displayFat = fat || 'Processing...';
              const displaySnf = snf || 'Processing...';
              const caption = `New Quality Check\nFarmer: ${farmer.name} (${farmer.code})\nFAT: ${displayFat}\nSNF: ${displaySnf}\nDensity: ${density}\nWater: ${water}\nDate: ${collectionDate}`;

              if (rawImages.length > 0) {
                 try {
                    await sendTelegramPhoto(settings, caption, rawImages[0].base64);
                 } catch (photoError) {
                     console.warn("Failed to send Telegram photo for quality check, falling back to text.", photoError);
                     await sendTelegramMessage(settings, caption);
                 }
              } else {
                await sendTelegramMessage(settings, caption);
              }

              if (audioNote) {
                 try {
                    const audioCaption = `Audio note for quality check by ${farmer.name}`;
                    await sendTelegramAudio(settings, audioCaption, audioNote);
                 } catch (audioError) {
                    console.warn("Failed to send Telegram audio for quality check.", audioError);
                 }
              }
            }
        } catch (telegramError) {
            console.warn("Telegram notification failed:", telegramError);
        }
        // ----------------------------------------------

        addToast(t('qualityCheckForm.successMessage'), 'success');
        setSubmissionStatus('success');

        setTimeout(() => {
            onSubmissionSuccess();
        }, 1500);

      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        addToast(`${t('common.error.submissionFailed')}: ${errorMessage}`, 'error');
        setSubmissionStatus('idle');
        console.error(err);
      }
    };

    const hasManualData = fat.trim() !== '' || snf.trim() !== '' || density.trim() !== '' || water.trim() !== '';
    const isFormValid = images.length > 0 || hasManualData;

    return (
        <div className="bg-white p-6 rounded-lg shadow-md space-y-4">
            {isCameraOpen && <Camera onCapture={handleCapture} onClose={() => setIsCameraOpen(false)} />}
            <div className="flex justify-between items-center">
                <h2 className="text-xl font-semibold text-gray-800">{t('qualityCheckForm.title')}</h2>
                <div className="flex items-center gap-2">
                    {/* Bluetooth Button */}
                    {isBleSupported && (
                        <button
                            type="button"
                            onClick={isBleConnected ? disconnectBle : connectBle}
                            className={`p-2 rounded-full transition-colors ${isBleConnected ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-blue-600'}`}
                            title={isBleConnected ? "Bluetooth Connected" : "Connect via Bluetooth"}
                        >
                            <BluetoothIcon className="h-5 w-5" />
                        </button>
                    )}

                    {/* Serial Button */}
                    {isSerialSupported && (
                        <button
                            type="button"
                            onClick={isSerialConnected ? disconnectSerial : connectSerial}
                            className={`p-2 rounded-full transition-colors ${isSerialConnected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-blue-600'}`}
                            title={isSerialConnected ? "Analyzer Connected" : "Connect Analyzer via USB"}
                        >
                            <WrenchScrewdriverIcon className="h-5 w-5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Collection Details Selector */}
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 grid grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-medium text-blue-800 mb-1">Date</label>
                    <input
                        type="date"
                        value={collectionDate}
                        onChange={(e) => setCollectionDate(e.target.value)}
                        className="block w-full p-2 text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                </div>
                <div>
                    <label className="block text-xs font-medium text-blue-800 mb-1">Shift</label>
                    <div className="flex rounded-md shadow-sm" role="group">
                        <button
                            type="button"
                            onClick={() => setCollectionShift('Morning')}
                            className={`flex-1 px-2 py-2 text-xs font-medium border rounded-l-md ${collectionShift === 'Morning' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                        >
                            Morning
                        </button>
                        <button
                            type="button"
                            onClick={() => setCollectionShift('Evening')}
                            className={`flex-1 px-2 py-2 text-xs font-medium border -ml-px rounded-r-md ${collectionShift === 'Evening' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                        >
                            Evening
                        </button>
                    </div>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('qualityCheckForm.capturePhotos')}
                        {isLocationLoading && <span className="text-sm text-gray-500 ml-2">({t('common.gettingLocation')})</span>}
                    </label>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-4">
                        {images.map((image) => (
                            <div key={image.id} className="relative group">
                                <img
                                    src={image.url}
                                    alt={`quality-check-${image.id}`}
                                    className="w-full h-24 object-cover rounded-md cursor-pointer"
                                    onClick={() => setPreviewImageUrl(image.url)}
                                />
                                <div className="absolute top-1 right-1">
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveImage(image.id)}
                                        className="bg-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <XCircleIcon className="h-6 w-6 text-red-500" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className={`mt-4 grid gap-4 ${appSettings.allowFileUploads ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                        <button
                            type="button"
                            onClick={() => setIsCameraOpen(true)}
                            disabled={isLocationLoading}
                            className="flex items-center justify-center w-full px-4 py-3 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:bg-gray-200 disabled:cursor-not-allowed"
                        >
                            <CameraIcon className="h-5 w-5 mr-2 text-gray-600" />
                            {t('common.useCamera')}
                        </button>
                        {appSettings.allowFileUploads && (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isLocationLoading}
                                className="flex items-center justify-center w-full px-4 py-3 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:bg-gray-200 disabled:cursor-not-allowed"
                            >
                                <ArrowUpTrayIcon className="h-5 w-5 mr-2 text-gray-600" />
                                {t('common.uploadFile')}
                            </button>
                        )}
                    </div>

                    {appSettings.allowFileUploads && (
                        <input
                            ref={fileInputRef}
                            id="quality-photo-upload"
                            type="file"
                            multiple
                            accept="image/*"
                            className="sr-only"
                            onChange={handleImageChange}
                            disabled={isLocationLoading}
                        />
                    )}
                </div>

                {isAnalyzing && (
                     <div className="flex items-center justify-center text-blue-600 text-sm font-bold animate-pulse py-2">
                        <SparklesIcon className="h-5 w-5 mr-2" />
                        AI is reading values from the photo...
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                     <div>
                        <label htmlFor="fat" className="block text-sm font-medium text-gray-700">{t('qualityCheckForm.fatLabel')}</label>
                        <input type="text" inputMode="decimal" id="fat" value={fat} onChange={(e) => setFat(e.target.value)} className="mt-1 block w-full p-3 border-gray-300 rounded-md shadow-sm" placeholder="0.0" />
                    </div>
                    <div>
                        <label htmlFor="snf" className="block text-sm font-medium text-gray-700">{t('qualityCheckForm.snfLabel')}</label>
                        <input type="text" inputMode="decimal" id="snf" value={snf} onChange={(e) => setSnf(e.target.value)} className="mt-1 block w-full p-3 border-gray-300 rounded-md shadow-sm" placeholder="0.0" />
                    </div>
                    <div>
                        <label htmlFor="density" className="block text-sm font-medium text-gray-700">{t('qualityCheckForm.densityLabel')}</label>
                        <input type="text" inputMode="decimal" id="density" value={density} onChange={(e) => setDensity(e.target.value)} className="mt-1 block w-full p-3 border-gray-300 rounded-md shadow-sm" />
                    </div>
                     <div>
                        <label htmlFor="water" className="block text-sm font-medium text-gray-700">{t('qualityCheckForm.waterLabel')}</label>
                        <input type="text" inputMode="decimal" id="water" value={water} onChange={(e) => setWater(e.target.value)} className="mt-1 block w-full p-3 border-gray-300 rounded-md shadow-sm" />
                    </div>
                </div>

                <AudioRecorder onRecordingComplete={setAudioNote} />

                <button
                    type="submit"
                    disabled={!isFormValid || submissionStatus !== 'idle'}
                    className="w-full flex justify-center items-center bg-teal-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-teal-700 transition-colors disabled:bg-teal-300 disabled:cursor-not-allowed"
                >
                    {submissionStatus === 'submitting' && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin" />}
                    {submissionStatus === 'success' ? (
                        <>
                            <CheckCircleIcon className="h-5 w-5 mr-2" />
                            {t('common.submitted')}
                        </>
                    ) : (
                        isFormValid && images.length === 0 ? "Submit Manual Entry" : t('qualityCheckForm.submitButton')
                    )}
                </button>
            </form>

            {previewImageUrl && (
                <div
                    className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50"
                    onClick={() => setPreviewImageUrl(null)}
                >
                    <div className="relative max-w-4xl max-h-screen p-4">
                         <img src={previewImageUrl} alt="Preview" className="max-w-full max-h-[90vh] object-contain rounded-lg" />
                         <button
                             type="button"
                             onClick={() => setPreviewImageUrl(null)}
                             className="absolute top-4 right-4 text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75 transition-opacity"
                             aria-label={t('milkCollectionForm.closePreview')}
                         >
                             <XCircleIcon className="h-8 w-8" />
                         </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default QualityCheckForm;
