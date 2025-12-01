
import React, { useState } from 'react';
import type { MilkSubmission, FeedSubmission, QualitySubmission } from '../types';
import { SpinnerIcon, XCircleIcon } from './icons/Icons';

interface EditTransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    transaction: MilkSubmission | FeedSubmission | QualitySubmission | null;
    type: 'milk' | 'feed' | 'quality';
    onSave: (id: string, updates: any) => Promise<void>;
}

const EditTransactionModal: React.FC<EditTransactionModalProps> = ({ isOpen, onClose, transaction, type, onSave }) => {
    const [isLoading, setIsLoading] = useState(false);

    // Milk State
    const [weight, setWeight] = useState(transaction && 'weight' in transaction ? transaction.weight : '');
    const [shift, setShift] = useState(transaction && 'shift' in transaction ? transaction.shift : 'Morning');

    // Quality State
    const [fat, setFat] = useState(transaction && 'fat' in transaction ? transaction.fat : '');
    const [snf, setSnf] = useState(transaction && 'snf' in transaction ? transaction.snf : '');
    const [density, setDensity] = useState(transaction && 'density' in transaction ? transaction.density : '');
    const [water, setWater] = useState(transaction && 'water' in transaction ? transaction.water : '');

    // Feed State
    const [quantity, setQuantity] = useState(transaction && 'quantity' in transaction ? transaction.quantity : 1);

    React.useEffect(() => {
        if (transaction) {
            if (type === 'milk' && 'weight' in transaction) {
                setWeight(transaction.weight);
                setShift(transaction.shift);
            }
            if (type === 'quality' && 'fat' in transaction) {
                setFat(transaction.fat);
                setSnf(transaction.snf);
                setDensity(transaction.density);
                setWater(transaction.water);
            }
            if (type === 'feed' && 'quantity' in transaction) {
                setQuantity(transaction.quantity);
            }
        }
    }, [transaction, type]);

    if (!isOpen || !transaction) return null;

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            let updates: any = {};
            if (type === 'milk') {
                updates = { weight, shift };
            } else if (type === 'quality') {
                updates = { fat, snf, density, water };
            } else if (type === 'feed') {
                // Recalculate total cost
                const feedTrans = transaction as FeedSubmission;
                const unitPrice = feedTrans.pricePerUnit || 0;
                updates = {
                    quantity,
                    totalCost: quantity * unitPrice
                };
            }
            await onSave(transaction.id, updates);
            onClose();
        } catch (error) {
            console.error(error);
            alert("Failed to update");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-sm p-6 relative">
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
                    <XCircleIcon className="h-6 w-6" />
                </button>

                <h2 className="text-lg font-bold mb-4">Edit Transaction</h2>

                <form onSubmit={handleSave} className="space-y-4">
                    {type === 'milk' && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Weight (L)</label>
                                <input
                                    type="number" step="0.01"
                                    value={weight} onChange={e => setWeight(e.target.value)}
                                    className="w-full p-2 border rounded mt-1"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Shift</label>
                                <select
                                    value={shift} onChange={e => setShift(e.target.value as 'Morning'|'Evening')}
                                    className="w-full p-2 border rounded mt-1"
                                >
                                    <option value="Morning">Morning</option>
                                    <option value="Evening">Evening</option>
                                </select>
                            </div>
                        </>
                    )}

                    {type === 'quality' && (
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500">FAT</label>
                                <input type="number" step="0.1" value={fat} onChange={e => setFat(e.target.value)} className="w-full p-2 border rounded mt-1" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500">SNF</label>
                                <input type="number" step="0.1" value={snf} onChange={e => setSnf(e.target.value)} className="w-full p-2 border rounded mt-1" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500">CLR</label>
                                <input type="number" step="0.1" value={density} onChange={e => setDensity(e.target.value)} className="w-full p-2 border rounded mt-1" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500">Water</label>
                                <input type="number" step="0.1" value={water} onChange={e => setWater(e.target.value)} className="w-full p-2 border rounded mt-1" />
                            </div>
                        </div>
                    )}

                    {type === 'feed' && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Quantity</label>
                            <input
                                type="number" min="1"
                                value={quantity} onChange={e => setQuantity(parseInt(e.target.value))}
                                className="w-full p-2 border rounded mt-1"
                            />
                            <p className="text-xs text-gray-500 mt-1">Cost will auto-update.</p>
                        </div>
                    )}

                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="bg-blue-600 text-white px-4 py-2 rounded shadow hover:bg-blue-700 disabled:bg-blue-300 flex items-center"
                        >
                            {isLoading && <SpinnerIcon className="h-4 w-4 mr-2 animate-spin" />}
                            Save Changes
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default EditTransactionModal;
