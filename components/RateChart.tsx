
import React from 'react';
import type { MilkRates } from '../types';
import { XCircleIcon } from './icons/Icons';
import { calculateMilkPrice } from '../utils/rateUtils';

interface RateChartProps {
    rates: MilkRates;
    cattleType: 'Cow' | 'Buffalo';
    onClose: () => void;
}

const RateChart: React.FC<RateChartProps> = ({ rates, cattleType, onClose }) => {

    // --- Configuration for Ranges ---
    const startFat = cattleType === 'Cow' ? 3.0 : 5.0;
    const endFat = cattleType === 'Cow' ? 5.0 : 8.0;
    const startSnf = 8.0;
    const endSnf = 9.5;

    const fatStep = 0.1;
    const snfStep = 0.1;

    // Helper to round to 1 decimal
    const round1 = (num: number) => Math.round(num * 10) / 10;

    // Generate Headers
    const snfHeaders: number[] = [];
    for (let s = startSnf; s <= endSnf + 0.01; s += snfStep) {
        snfHeaders.push(round1(s));
    }

    const fatRows: number[] = [];
    for (let f = startFat; f <= endFat + 0.01; f += fatStep) {
        fatRows.push(round1(f));
    }

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white w-full max-w-5xl max-h-[90vh] rounded-lg shadow-xl flex flex-col">
                <div className="flex justify-between items-center p-4 border-b">
                    <div>
                        <h2 className="text-lg font-bold text-gray-800">Rate Chart ({cattleType})</h2>
                        <p className="text-xs text-gray-500">
                            Fat: {startFat}-{endFat} | SNF: {startSnf}-{endSnf}
                            {rates.calculationMethod === 'ClrOnly' && " (Derived CLR from SNF)"}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100">
                        <XCircleIcon className="h-6 w-6 text-gray-500" />
                    </button>
                </div>

                <div className="overflow-auto p-4 flex-1">
                    <table className="min-w-full text-xs text-center border-collapse border border-gray-300">
                        <thead>
                            <tr>
                                <th className="border border-gray-300 bg-gray-100 p-2 font-bold sticky top-0 left-0 z-20">FAT \ SNF</th>
                                {snfHeaders.map(s => (
                                    <th key={s} className="border border-gray-300 bg-blue-50 p-2 font-bold min-w-[50px] sticky top-0 z-10">
                                        {s.toFixed(1)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {fatRows.map(f => (
                                <tr key={f}>
                                    <td className="border border-gray-300 bg-orange-50 p-2 font-bold sticky left-0 z-10">{f.toFixed(1)}</td>
                                    {snfHeaders.map(s => {
                                        // Derive estimated CLR if needed for chart
                                        // SNF = CLR/4 + 0.2*F + 0.36
                                        // CLR = 4 * (SNF - 0.2*F - 0.36)
                                        const derivedClr = Math.max(0, 4 * (s - 0.2 * f - 0.36));

                                        const price = calculateMilkPrice(f, s, rates, cattleType, derivedClr);
                                        return (
                                            <td key={s} className="border border-gray-300 p-2 text-gray-700 hover:bg-blue-100 cursor-default">
                                                {price.toFixed(2)}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default RateChart;
