
import React, { useState, useEffect } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import { fetchPendingAssignments, verifyFeedDelivery } from '../services/apiService';
import type { FeedAssignment } from '../types';
import { SpinnerIcon, FeedIcon, CheckCircleIcon, LockClosedIcon } from './icons/Icons';
import Modal from './Modal';

const FeedDeliveryList: React.FC = () => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const { driver } = useAuth();

    const [assignments, setAssignments] = useState<FeedAssignment[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isVerifying, setIsVerifying] = useState(false);

    // Modal State
    const [selectedAssignment, setSelectedAssignment] = useState<FeedAssignment | null>(null);
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');

    const loadAssignments = async () => {
        setIsLoading(true);
        try {
            const data = await fetchPendingAssignments();
            setAssignments(data);
        } catch (error) {
            console.error("Failed to load assignments", error);
            addToast(t('feedSaleForm.loadingProductsError'), 'error'); // Reuse similar error
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadAssignments();
    }, []);

    const handleDeliverClick = (assignment: FeedAssignment) => {
        setSelectedAssignment(assignment);
        setOtp('');
        setError('');
    };

    const handleVerify = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!otp || otp.length !== 4) {
            setError('Please enter a valid 4-digit OTP.');
            return;
        }
        if (!selectedAssignment || !driver) return;

        setIsVerifying(true);
        setError('');

        try {
            await verifyFeedDelivery(selectedAssignment.id, driver.id, otp);
            addToast(t('toasts.deliveryVerified'), 'success');
            setSelectedAssignment(null);
            loadAssignments(); // Refresh list
        } catch (err) {
            const msg = err instanceof Error ? err.message : t('toasts.invalidOtp');
            setError(msg);
        } finally {
            setIsVerifying(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-48">
                <SpinnerIcon className="h-8 w-8 animate-spin text-teal-600" />
            </div>
        );
    }

    return (
        <>
            <div className="space-y-3 pb-20">
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider px-1">{t('feedSaleForm.pendingDeliveries')}</h3>

                {assignments.length === 0 ? (
                    <div className="bg-white p-8 rounded-xl text-center shadow-sm">
                        <p className="text-gray-500">{t('feedAssignment.noAssignments')}</p>
                    </div>
                ) : (
                    assignments.map(assign => (
                        <div key={assign.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex justify-between items-center">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center space-x-2">
                                    <h4 className="font-bold text-gray-800 truncate">{assign.farmer?.name}</h4>
                                    <span className="text-xs bg-gray-100 text-gray-600 px-1.5 rounded">{assign.farmer?.code}</span>
                                </div>
                                <div className="flex items-center space-x-2 mt-1">
                                    <div className="bg-amber-100 p-1 rounded-full">
                                        <FeedIcon className="h-4 w-4 text-amber-600" />
                                    </div>
                                    <div className="text-sm text-gray-700">
                                        {assign.product?.name} <span className="font-semibold">x{assign.quantity}</span>
                                    </div>
                                </div>
                                <p className="text-xs text-gray-400 mt-1 pl-8">{new Date(assign.created_at).toLocaleDateString()}</p>
                            </div>

                            <button
                                onClick={() => handleDeliverClick(assign)}
                                className="ml-4 px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-bold shadow-sm active:bg-teal-700 whitespace-nowrap"
                            >
                                {t('feedAssignment.deliver')}
                            </button>
                        </div>
                    ))
                )}
            </div>

            {/* OTP Verification Modal */}
            <Modal
                isOpen={!!selectedAssignment}
                onClose={() => setSelectedAssignment(null)}
                title={t('feedAssignment.verified')} // "Delivery Verification"
            >
                <div className="text-center space-y-4">
                    <div className="mx-auto w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center">
                        <LockClosedIcon className="h-6 w-6 text-teal-600" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">
                            {selectedAssignment?.farmer?.name}
                        </h3>
                        <p className="text-sm text-gray-500">{t('feedAssignment.otpPrompt')}</p>
                    </div>

                    <form onSubmit={handleVerify} className="space-y-4">
                        <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={otp}
                            onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                            className="block w-32 mx-auto text-center text-2xl tracking-widest p-2 border-b-2 border-gray-300 focus:border-teal-500 focus:outline-none font-mono bg-gray-50 rounded-t"
                            placeholder="____"
                            autoFocus
                        />

                        {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

                        <button
                            type="submit"
                            disabled={isVerifying || otp.length !== 4}
                            className="w-full py-3 bg-teal-600 text-white rounded-lg font-bold shadow-md hover:bg-teal-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex justify-center items-center"
                        >
                            {isVerifying ? <SpinnerIcon className="h-5 w-5 animate-spin" /> : t('common.submitted')}
                        </button>
                    </form>
                </div>
            </Modal>
        </>
    );
};

export default FeedDeliveryList;
