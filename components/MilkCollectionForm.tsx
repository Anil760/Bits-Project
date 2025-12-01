
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { readWeightFromImage } from '../services/geminiService';
import { postMilkSubmission, fetchTelegramSettings } from '../services/apiService';
import { sendTelegramPhoto, sendTelegramMessage, sendTelegramAudio } from '../services/telegramService';
import { processImage, triggerDownload } from '../utils/imageUtils';
import { getCurrentLocation } from '../services/locationService';
import type { Farmer, AppSettings } from '../types';
import { CameraIcon, SparklesIcon, XCircleIcon, SpinnerIcon, CheckCircleIcon, ArrowUpTrayIcon, PlusIcon, TrashIcon, WrenchScrewdriverIcon, BluetoothIcon } from './icons/Icons';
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

interface CanEntry {
    id: string;
    weight: string;
    image: ImageState | null;
    isAnalyzing: boolean;
    isManuallyEdited: boolean;
}

interface MilkCollectionFormProps {
    farmer: Farmer;
    shift: 'Morning' | 'Evening';
    initialDate: string; // Global selected date
    onSubmissionSuccess: () => void;
    appSettings: AppSettings;
}

const MilkCollectionForm: React.FC<MilkCollectionFormProps> = ({ farmer, shift, initialDate, onSubmissionSuccess, appSettings }) => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const { driver } = useAuth();

    // Manual Entry State - Initialize with passed props
    const [collectionDate, setCollectionDate] = useState(initialDate);
    const [collectionShift, setCollectionShift] = useState<'Morning' | 'Evening'>(shift);

    // State for multiple cans
    const [cans, setCans] = useState<CanEntry[]>([
        { id: generateUUID(), weight: '', image: null, isAnalyzing: false, isManuallyEdited: false }
    ]);

    // Track the currently focused can for USB/BLE data
    const [activeCanId, setActiveCanId] = useState<string | null>(null);

    const [audioNote, setAudioNote] = useState<string | null>(null);
    const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'submitting' | 'success'>('idle');
    const [location, setLocation] = useState<{lat: number, lng: number} | null>(null);
    const [isLocationLoading, setIsLocationLoading] = useState(true);

    // Camera state now needs to know which can requested the camera
    const [activeCameraCanId, setActiveCameraCanId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    // We track which can triggered the file upload
    const activeFileUploadCanId = useRef<string | null>(null);

    const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

    // --- Serial/Bluetooth Data Handler ---
    const handleExternalData = (data: string) => {
        // Extract weight (allows integers or decimals e.g. 15 or 15.5)
        const match = data.match(/(\d+(\.\d+)?)/);

        if (match && match[0]) {
            const weight = match[0];

            // Update the target can (or the first/last edited can if none focused)
            const targetId = activeCanId || cans[cans.length - 1].id;

            setCans(prev => prev.map(can => {
                if (can.id === targetId) {
                    return { ...can, weight: weight, isManuallyEdited: true };
                }
                return can;
            }));
        }
    };

    // --- Hardware Hooks ---
    const { isSupported: isSerialSupported, isConnected: isSerialConnected, connect: connectSerial, disconnect: disconnectSerial } = useSerialScale(handleExternalData);
    const { isSupported: isBleSupported, isConnected: isBleConnected, connect: connectBle, disconnect: disconnectBle } = useBluetoothScale(handleExternalData);


    useEffect(() => {
        getCurrentLocation()
            .then(setLocation)
            .catch(err => {
                console.warn("Could not get location:", err);
                addToast(t('toasts.locationError'), 'error');
            })
            .finally(() => setIsLocationLoading(false));
    }, [addToast, t]);

    // --- Can Management ---

    const addCan = () => {
        const newId = generateUUID();
        setCans(prev => [
            ...prev,
            { id: newId, weight: '', image: null, isAnalyzing: false, isManuallyEdited: false }
        ]);
        // Automatically set focus tracking to new can
        setActiveCanId(newId);
    };

    const removeCan = (idToRemove: string) => {
        setCans(prev => {
            const canToRemove = prev.find(c => c.id === idToRemove);
            if (canToRemove && canToRemove.image) {
                 URL.revokeObjectURL(canToRemove.image.url);
            }
            return prev.filter(c => c.id !== idToRemove);
        });
        if (activeCanId === idToRemove) {
            setActiveCanId(null);
        }
    };

    const updateCanWeight = (id: string, newWeight: string) => {
        setCans(prev => prev.map(can => {
            if (can.id === id) {
                return { ...can, weight: newWeight, isManuallyEdited: true };
            }
            return can;
        }));
    };

    const totalWeight = useMemo(() => {
        return cans.reduce((sum, can) => {
            const w = parseFloat(can.weight);
            return sum + (isNaN(w) ? 0 : w);
        }, 0).toFixed(2);
    }, [cans]);

    // Estimate Price
    const approxValue = useMemo(() => {
        const weight = parseFloat(totalWeight);
        if (isNaN(weight) || weight <= 0) return 0;

        let estimatedPrice = appSettings.creditMilkPrice || 0;
        if (appSettings.milkRates.calculationMethod === 'LiterOnly') {
            estimatedPrice = appSettings.milkRates.literOnlyRate;
        }

        return Math.round(weight * estimatedPrice);
    }, [totalWeight, appSettings]);


    // --- Image & AI Handling ---

    const analyzeImageForCan = async (canId: string, base64Image: string) => {
        // Set analyzing state for this specific can
        setCans(prev => prev.map(c => c.id === canId ? { ...c, isAnalyzing: true } : c));

        try {
            // Use Gemini Serverless for high accuracy
            const extractedWeight = await readWeightFromImage(base64Image, t('gemini.readWeightPrompt'));

            if (extractedWeight !== null && extractedWeight > 0) {
                setCans(prev => prev.map(c => {
                    if (c.id === canId) {
                        // Only update if user hasn't manually typed something in the meantime,
                        // OR if the current field is empty.
                        if (!c.isManuallyEdited || c.weight === '') {
                             return { ...c, weight: extractedWeight.toString(), isAnalyzing: false };
                        }
                    }
                    return { ...c, isAnalyzing: false };
                }));
                addToast("Weight detected from image!", 'success');
            } else {
                setCans(prev => prev.map(c => c.id === canId ? { ...c, isAnalyzing: false } : c));
            }
        } catch (error) {
            console.error("Analysis failed:", error);
            setCans(prev => prev.map(c => c.id === canId ? { ...c, isAnalyzing: false } : c));
        }
    };

    const handleFileForCan = async (canId: string, file: File) => {
        try {
            const now = new Date();
            const watermarkLines = [
                `Code: ${farmer.code} | ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`,
                `Loc: ${location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : 'N/A'}`,
            ];

            // Process image immediately (resize + watermark)
            // We let the utility decide optimization for 50KB limit
            const base64 = await processImage(file, { quality: 0.8, watermarkLines });
            const url = `data:image/jpeg;base64,${base64}`;
            const imageId = generateUUID();

            // Auto-download if enabled
            if (appSettings.autoDownloadImages) {
                const dateStr = now.toISOString().split('T')[0];
                const filename = `ShivanshDairy_Milk_${dateStr}_${collectionShift}_${farmer.code}_${now.getTime()}.jpg`;
                triggerDownload(url, filename);
            }

            setCans(prev => prev.map(can => {
                if (can.id === canId) {
                    // Revoke old url if exists to prevent memory leaks
                    if (can.image) URL.revokeObjectURL(can.image.url);
                    return { ...can, image: { id: imageId, file, url, base64 } };
                }
                return can;
            }));

            // Trigger AI with processed image
            analyzeImageForCan(canId, base64);

        } catch (error) {
            console.error("Error processing image:", error);
            addToast(t('toasts.imageProcessError'), 'error');
        }
    };

    const handleCapture = (file: File) => {
        if (activeCameraCanId) {
            handleFileForCan(activeCameraCanId, file);
            setActiveCameraCanId(null);
        }
    };

    const handleFileUploadClick = (canId: string) => {
        activeFileUploadCanId.current = canId;
        fileInputRef.current?.click();
    };

    const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!event.target.files || !activeFileUploadCanId.current) return;
        const file = event.target.files[0];
        if (file) {
            handleFileForCan(activeFileUploadCanId.current, file);
        }
        event.target.value = '';
        activeFileUploadCanId.current = null;
    };

    const handleRemoveImageFromCan = (canId: string) => {
         setCans(prev => prev.map(can => {
            if (can.id === canId) {
                if (can.image) URL.revokeObjectURL(can.image.url);
                return { ...can, image: null, weight: '', isManuallyEdited: false };
            }
            return can;
        }));
    }


    // --- Submission ---

    const handleSubmit = async () => {
      if (!driver) {
        addToast('Driver not logged in.', 'error');
        return;
      }

      // Validate inputs
      const invalidCan = cans.find(c => !c.weight || parseFloat(c.weight) <= 0);
      if (invalidCan) {
          addToast(t('milkCollectionForm.readWeightError'), 'error');
          return;
      }

      setSubmissionStatus('submitting');
      try {
        // Construct Timestamp from Date + Current Time
        const dateParts = collectionDate.split('-');
        const now = new Date();
        // Create date object with selected year/month/day but CURRENT time
        const timestampDate = new Date(
            parseInt(dateParts[0]),
            parseInt(dateParts[1]) - 1,
            parseInt(dateParts[2]),
            now.getHours(),
            now.getMinutes(),
            now.getSeconds()
        );
        const timestamp = timestampDate.getTime();

        // Aggregate all processed images from all cans
        const rawImages = cans
            .map(c => c.image)
            .filter((img): img is ImageState => img !== null)
            .map(img => ({
                id: img.id,
                base64: img.base64, // Already watermarked base64
            }));

        // Send to backend queue
        await postMilkSubmission({
            farmer,
            driverId: driver.id,
            shift: collectionShift, // Use selected shift
            rawImages,
            audioNote,
            manualWeight: totalWeight,
            location,
            timestamp: timestamp,
            prompt: t('gemini.readWeightPrompt'),
            appSettings,
        });

        // --- Send Telegram Notification Immediately ---
        try {
            const settings = await fetchTelegramSettings();
            if (settings?.botToken && settings.chatId) {
                const caption = `New Milk Submission\nFarmer: ${farmer.name} (${farmer.code})\nShift: ${collectionShift}\nVolume: ${totalWeight} L\nDate: ${collectionDate}`;

                if (rawImages.length > 0) {
                     try {
                        await sendTelegramPhoto(settings, caption, rawImages[0].base64);
                     } catch (photoError) {
                         console.warn("Failed to send Telegram photo, falling back to text.", photoError);
                         await sendTelegramMessage(settings, caption);
                     }
                } else {
                    await sendTelegramMessage(settings, caption);
                }

                if (audioNote) {
                    try {
                        const audioCaption = `Audio note for submission by ${farmer.name}`;
                        await sendTelegramAudio(settings, audioCaption, audioNote);
                    } catch (audioError) {
                        console.warn("Failed to send Telegram audio.", audioError);
                    }
                }
            }
        } catch (telegramError) {
            console.warn("Telegram notification failed:", telegramError);
            // Don't block success flow if telegram fails
        }
        // ----------------------------------------------

        addToast(t('milkCollectionForm.successMessage'), 'success');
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

    return (
        <div className="bg-white p-6 rounded-lg shadow-md space-y-6">
            {activeCameraCanId && (
                <Camera
                    onCapture={handleCapture}
                    onClose={() => setActiveCameraCanId(null)}
                />
            )}

            <div className="flex justify-between items-center border-b pb-2">
                <h2 className="text-xl font-semibold text-gray-800">{t('milkCollectionForm.title')}</h2>
                <div className="flex items-center gap-2">
                    {isLocationLoading && <span className="text-xs text-gray-500 animate-pulse">{t('common.gettingLocation')}</span>}

                    {/* Bluetooth Connection Button */}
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

                    {/* Serial/USB Connection Button */}
                    {isSerialSupported && (
                        <button
                            type="button"
                            onClick={isSerialConnected ? disconnectSerial : connectSerial}
                            className={`p-2 rounded-full transition-colors ${isSerialConnected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-blue-600'}`}
                            title={isSerialConnected ? "USB Connected" : "Connect Scale via USB"}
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

            {/* Dynamic Can List */}
            <div className="space-y-4">
                {cans.map((can, index) => (
                    <div
                        key={can.id}
                        className={`bg-gray-50 p-4 rounded-lg border shadow-sm transition-all ${activeCanId === can.id ? 'border-blue-400 ring-1 ring-blue-200' : 'border-gray-200'}`}
                        onClick={() => setActiveCanId(can.id)}
                    >
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="font-bold text-gray-700 text-sm uppercase tracking-wider">Can #{index + 1}</h3>
                            {cans.length > 1 && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); removeCan(can.id); }}
                                    className="text-red-500 hover:text-red-700 p-1"
                                    title="Remove Can"
                                >
                                    <TrashIcon className="h-5 w-5" />
                                </button>
                            )}
                        </div>

                        <div className="flex flex-row gap-4 items-start">
                            {/* Left: Image Controls */}
                            <div className="flex-shrink-0 w-24 h-24 bg-white rounded-md border border-gray-300 flex items-center justify-center relative overflow-hidden group">
                                {can.image ? (
                                    <>
                                        <img
                                            src={can.image.url}
                                            alt="Can"
                                            className="w-full h-full object-cover cursor-pointer"
                                            onClick={() => setPreviewImageUrl(can.image!.url)}
                                        />
                                        <button
                                            onClick={() => handleRemoveImageFromCan(can.id)}
                                            className="absolute top-1 right-1 bg-white bg-opacity-80 rounded-full p-1 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                        >
                                            <XCircleIcon className="h-5 w-5" />
                                        </button>
                                    </>
                                ) : (
                                    <div className="flex flex-col space-y-2 w-full h-full p-1">
                                        <button
                                            type="button"
                                            onClick={() => setActiveCameraCanId(can.id)}
                                            className="flex-1 flex items-center justify-center bg-blue-50 hover:bg-blue-100 rounded text-blue-600 transition-colors"
                                            title={t('common.useCamera')}
                                        >
                                            <CameraIcon className="h-6 w-6" />
                                        </button>
                                        {appSettings.allowFileUploads && (
                                            <button
                                                type="button"
                                                onClick={() => handleFileUploadClick(can.id)}
                                                className="flex-1 flex items-center justify-center bg-gray-50 hover:bg-gray-100 rounded text-gray-600 transition-colors"
                                                title={t('common.uploadFile')}
                                            >
                                                <ArrowUpTrayIcon className="h-5 w-5" />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Right: Weight Input */}
                            <div className="flex-grow">
                                <label className="block text-xs font-medium text-gray-500 mb-1 flex justify-between">
                                    {t('milkCollectionForm.weightLabel')}
                                    {can.isAnalyzing && (
                                        <span className="text-blue-600 flex items-center animate-pulse">
                                            <SparklesIcon className="h-3 w-3 mr-1" /> Analyzing...
                                        </span>
                                    )}
                                </label>
                                <input
                                    type="number"
                                    value={can.weight}
                                    onChange={(e) => updateCanWeight(can.id, e.target.value)}
                                    onFocus={() => setActiveCanId(can.id)}
                                    className={`block w-full p-3 border border-gray-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500 text-lg font-semibold ${can.isAnalyzing ? 'bg-blue-50' : 'bg-white'}`}
                                    placeholder="0.0"
                                    step="0.01"
                                />
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Add Can Button */}
            <button
                type="button"
                onClick={addCan}
                className="w-full py-2 border-2 border-dashed border-gray-300 rounded-lg text-gray-500 hover:border-blue-500 hover:text-blue-600 transition-colors flex items-center justify-center font-medium"
            >
                <PlusIcon className="h-5 w-5 mr-2" />
                Add Another Can
            </button>

            {/* Hidden File Input for Uploads */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handleFileInputChange}
                disabled={isLocationLoading}
            />

            {/* Total & Submit */}
            <div className="border-t pt-4 space-y-4">
                <div className="flex justify-between items-center bg-teal-50 p-4 rounded-lg border border-teal-100">
                    <div>
                        <span className="text-teal-800 font-medium block">Total Volume</span>
                        {approxValue > 0 && (
                            <span className="text-xs text-teal-600 font-bold bg-white px-2 py-0.5 rounded-full border border-teal-200 mt-1 inline-block">
                                Approx: ₹{approxValue}
                            </span>
                        )}
                    </div>
                    <span className="text-2xl font-bold text-teal-900">{totalWeight} <span className="text-sm font-normal text-teal-700">L</span></span>
                </div>

                <AudioRecorder onRecordingComplete={setAudioNote} />

                <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={cans.some(c => !c.weight) || submissionStatus !== 'idle'}
                    className="w-full flex justify-center items-center bg-teal-600 text-white font-bold py-4 px-6 rounded-lg hover:bg-teal-700 transition-colors disabled:bg-teal-300 disabled:cursor-not-allowed shadow-lg"
                >
                    {submissionStatus === 'submitting' && <SpinnerIcon className="h-6 w-6 mr-2 animate-spin" />}
                    {submissionStatus === 'success' ? (
                        <>
                            <CheckCircleIcon className="h-6 w-6 mr-2" />
                            {t('common.submitted')}
                        </>
                    ) : (
                        `Submit Volume: ${totalWeight} L`
                    )}
                </button>
            </div>

            {previewImageUrl && (
                <div
                    className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-50 p-4"
                    onClick={() => setPreviewImageUrl(null)}
                >
                    <div className="relative max-w-3xl w-full">
                         <img src={previewImageUrl} alt="Preview" className="w-full h-auto max-h-[80vh] object-contain rounded-lg" />
                         <button
                             type="button"
                             onClick={() => setPreviewImageUrl(null)}
                             className="absolute -top-10 right-0 text-white hover:text-gray-300"
                         >
                             <XCircleIcon className="h-8 w-8" />
                         </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MilkCollectionForm;
