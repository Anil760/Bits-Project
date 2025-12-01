
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { fetchFeedProducts, postFeedSubmission } from '../services/apiService';
import { processImage, triggerDownload } from '../utils/imageUtils';
import { getCurrentLocation } from '../services/locationService';
import type { FeedProduct, Farmer, AppSettings } from '../types';
import { CameraIcon, XCircleIcon, CheckCircleIcon, SpinnerIcon, ArrowUpTrayIcon, ExclamationTriangleIcon } from './icons/Icons';
import AudioRecorder from './AudioRecorder';
import Camera from './Camera';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';

interface FeedSaleFormProps {
    farmer: Farmer;
    shift: 'Morning' | 'Evening';
    onSubmissionSuccess: () => void;
    appSettings: AppSettings;
    currentFeedDebt?: number;
    effectiveCreditLimit?: number; // New prop
}

const FeedSaleForm: React.FC<FeedSaleFormProps> = ({ farmer, shift, onSubmissionSuccess, appSettings, currentFeedDebt = 0, effectiveCreditLimit = 0 }) => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const { driver } = useAuth();
    const [feedProducts, setFeedProducts] = useState<FeedProduct[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedProduct, setSelectedProduct] = useState<FeedProduct | null>(null);
    const [quantity, setQuantity] = useState<number>(1);
    const [image, setImage] = useState<{ file: File, url: string, base64: string | null } | null>(null);
    const [audioNote, setAudioNote] = useState<string | null>(null);
    const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'submitting' | 'success'>('idle');
    const [location, setLocation] = useState<{lat: number, lng: number} | null>(null);
    const [isProcessingImage, setIsProcessingImage] = useState(false);
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        getCurrentLocation()
            .then(setLocation)
            .catch(err => {
                console.warn("Could not get location:", err);
                addToast(t('toasts.locationError'), 'error');
            });

        const loadProducts = async () => {
            try {
                const products = await fetchFeedProducts();
                setFeedProducts(products);
            } catch (err) {
                console.error("Failed to fetch feed products", err);
                addToast(t('feedSaleForm.loadingProductsError'), 'error');
            } finally {
                setIsLoading(false);
            }
        };
        loadProducts();
    }, [addToast, t]);

    const handleFile = async (file: File) => {
        setIsProcessingImage(true);
        setImage({ file, url: URL.createObjectURL(file), base64: null });

        try {
            const now = new Date();
            const watermarkLines = [
                `Code: ${farmer.code} | ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`,
                `Loc: ${location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : 'N/A'}`,
            ];

            const base64 = await processImage(file, { maxWidth: 800, quality: 0.8, watermarkLines });
            const watermarkedUrl = `data:image/jpeg;base64,${base64}`;

            if (appSettings.autoDownloadImages) {
                const dateStr = now.toISOString().split('T')[0];
                const filename = `ShivanshDairy_Feed_${dateStr}_${shift}_${farmer.code}_${now.getTime()}.jpg`;
                triggerDownload(watermarkedUrl, filename);
            }

            setImage({ file, url: watermarkedUrl, base64 });
        } catch (error) {
            console.error("Failed to process image", error);
            addToast(t('toasts.imageProcessError'), 'error');
            setImage(null);
        } finally {
            setIsProcessingImage(false);
        }
    };

    const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files && event.target.files[0]) {
            await handleFile(event.target.files[0]);
        }
        event.target.value = '';
    };

    const handleCapture = async (file: File) => {
        await handleFile(file);
    };

    const handleRemoveImage = () => {
        setImage(null);
    };

    const handleSubmit = async () => {
        if (!selectedProduct || !driver) {
            addToast('Product or Driver missing.', 'error');
            return;
        }
        setSubmissionStatus('submitting');

        try {
            await postFeedSubmission({
                farmerId: farmer.id,
                driverId: driver.id,
                product: selectedProduct,
                quantity,
                image: image?.base64 || null,
                audioNote,
                pricePerUnit: selectedProduct.price,
                totalCost: selectedProduct.price * quantity,
                createdAt: Date.now(),
            });

            addToast(t('feedSaleForm.successMessage'), 'success');
            setSubmissionStatus('success');

            setTimeout(() => {
                onSubmissionSuccess();
            }, 1500);

        } catch (err) {
            addToast(t('common.error.submissionFailed'), 'error');
            setSubmissionStatus('idle');
            console.error(err);
        }
    };

    const totalCost = selectedProduct ? (selectedProduct.price * quantity) : 0;

    // Use passed effective limit (calculated by parent)
    // If effectiveCreditLimit is 0, it implies NO limit or feature disabled (handled by parent logic)
    const hasLimit = effectiveCreditLimit > 0;
    const projectedDebt = currentFeedDebt + totalCost;
    const isOverLimit = hasLimit && projectedDebt > effectiveCreditLimit;
    const percentUsed = hasLimit ? Math.min(100, (projectedDebt / effectiveCreditLimit) * 100) : 0;

    const getBarColor = () => {
        if (isOverLimit) return 'bg-red-600';
        if (percentUsed > 80) return 'bg-amber-500';
        return 'bg-green-500';
    };

    return (
        <div className="bg-white p-6 rounded-lg shadow-md space-y-4">
             {isCameraOpen && <Camera onCapture={handleCapture} onClose={() => setIsCameraOpen(false)} />}
            <h2 className="text-xl font-semibold text-gray-800">{t('feedSaleForm.title')}</h2>

            {/* Credit Limit Status */}
            {hasLimit && (
                <div className="bg-gray-50 p-3 rounded-md border border-gray-200 space-y-2">
                    <div className="flex justify-between items-end">
                        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                            Credit Status ({farmer.credit_mode || 'Manual'})
                        </span>
                        <span className={`text-xs font-bold ${isOverLimit ? 'text-red-600' : 'text-gray-700'}`}>
                            {isOverLimit ? 'Limit Exceeded' : `₹${(effectiveCreditLimit - projectedDebt).toFixed(0)} Available`}
                        </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                        <div
                            className={`h-2.5 rounded-full transition-all duration-500 ${getBarColor()}`}
                            style={{ width: `${percentUsed}%` }}
                        ></div>
                    </div>
                    {isOverLimit && (
                        <div className="flex items-start gap-2 text-xs text-red-600 bg-red-50 p-2 rounded border border-red-100">
                            <ExclamationTriangleIcon className="h-4 w-4 flex-shrink-0" />
                            <span>
                                Order total (₹{totalCost.toFixed(0)}) exceeds remaining credit limit.
                            </span>
                        </div>
                    )}
                </div>
            )}

            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('feedSaleForm.selectProduct')}
                </label>
                {isLoading ? (
                    <div className="flex justify-center items-center h-24">
                        <SpinnerIcon className="h-8 w-8 text-gray-500 animate-spin" />
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {feedProducts.map(product => (
                            <button
                                key={product.id}
                                onClick={() => setSelectedProduct(product)}
                                disabled={isOverLimit && false} // Optional: Strictly block selection
                                className={`p-2 border rounded-lg text-center transition-all ${selectedProduct?.id === product.id ? 'border-teal-500 ring-2 ring-teal-200' : 'border-gray-300 hover:border-gray-400'}`}
                            >
                                <img src={product.image_url} alt={product.name} className="w-16 h-16 mx-auto rounded-md object-cover" />
                                <p className="text-xs mt-2 font-medium text-gray-700">{product.name}</p>
                                <p className="text-xs text-teal-600 font-bold">₹{product.price.toFixed(2)}</p>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {selectedProduct && (
              <>
                <div className="grid grid-cols-2 gap-4 items-end">
                    <div>
                        <label htmlFor="quantity" className="block text-sm font-medium text-gray-700">
                            {t('feedSaleForm.quantityLabel')}
                        </label>
                        <input
                            type="number"
                            id="quantity"
                            value={quantity}
                            onChange={e => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                            className="mt-1 block w-full p-3 border-gray-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500"
                            min="1"
                        />
                    </div>
                    <div className="bg-gray-100 p-3 rounded-md text-center">
                        <p className="text-sm font-medium text-gray-600">{t('feedSaleForm.totalCost')}</p>
                        <p className="text-xl font-bold text-gray-800">₹{totalCost.toFixed(2)}</p>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('feedSaleForm.confirmationPhoto')} <span className="text-gray-500 font-normal">{t('common.optional')}</span>
                    </label>
                    {image ? (
                        <div className="relative group w-32">
                            <img src={image.url} alt="sale confirmation" className="w-full h-32 object-cover rounded-md" />
                            <div className="absolute top-1 right-1">
                                <button onClick={handleRemoveImage} className="bg-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <XCircleIcon className="h-6 w-6 text-red-500" />
                                </button>
                            </div>
                            {isProcessingImage && (
                                <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center rounded-md">
                                    <SpinnerIcon className="h-6 w-6 text-white animate-spin" />
                                </div>
                            )}
                        </div>
                    ) : (
                         <>
                            <div className={`grid gap-4 ${appSettings.allowFileUploads ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                                <button
                                    type="button"
                                    onClick={() => setIsCameraOpen(true)}
                                    className="flex items-center justify-center w-full px-4 py-3 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                                >
                                    <CameraIcon className="h-5 w-5 mr-2 text-gray-600" />
                                    {t('common.useCamera')}
                                </button>
                                {appSettings.allowFileUploads && (
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="flex items-center justify-center w-full px-4 py-3 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                                    >
                                        <ArrowUpTrayIcon className="h-5 w-5 mr-2 text-gray-600" />
                                        {t('common.uploadFile')}
                                    </button>
                                )}
                            </div>
                            {appSettings.allowFileUploads && (
                                <input
                                    ref={fileInputRef}
                                    id="feed-photo-upload"
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={handleImageChange}
                                />
                            )}
                        </>
                    )}
                </div>

                <AudioRecorder onRecordingComplete={setAudioNote} />

                <button
                    onClick={handleSubmit}
                    disabled={submissionStatus !== 'idle' || isProcessingImage || isOverLimit}
                    className="w-full flex justify-center items-center bg-teal-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-teal-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                    {submissionStatus === 'submitting' && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin" />}
                     {submissionStatus === 'success' ? (
                        <>
                            <CheckCircleIcon className="h-5 w-5 mr-2" />
                            {t('common.submitted')}
                        </>
                    ) : isOverLimit ? "Credit Limit Exceeded" : t('feedSaleForm.submitButton')}
                </button>
              </>
            )}
        </div>
    );
};

export default FeedSaleForm;