
import React, { useState, useEffect, useMemo } from 'react';
import { useI18n } from '../hooks/useI18n';
import { fetchFarmers, fetchAdminReport } from '../services/apiService';
import type { Farmer, AdminReportRow } from '../types';
import { SpinnerIcon, ArrowDownTrayIcon, MilkIcon, FeedIcon } from './icons/Icons';

const Reports: React.FC = () => {
    const { t } = useI18n();

    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(1); // Default to 1st of current month
        // Format as YYYY-MM-DD for input type="date"
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    });
    const [endDate, setEndDate] = useState(() => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    });

    const [farmers, setFarmers] = useState<Farmer[]>([]);
    const [selectedFarmerId, setSelectedFarmerId] = useState<string>('');

    const [reportData, setReportData] = useState<AdminReportRow[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [summary, setSummary] = useState({ totalMilk: 0, totalFeedCost: 0 });

    useEffect(() => {
        fetchFarmers(undefined, 'All').then(setFarmers);
    }, []);

    const generateReport = async () => {
        setIsLoading(true);
        try {
            const farmerId = selectedFarmerId ? parseInt(selectedFarmerId) : undefined;

            // Construct Full Day Timestamps in Local Timezone
            // start: 00:00:00 of selected start date
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);

            // end: 23:59:59 of selected end date
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);

            const data = await fetchAdminReport(start, end, farmerId);

            setReportData(data);

            // Calculate Summary
            let milk = 0;
            let feed = 0;
            data.forEach(row => {
                if (row.submission_type === 'Milk' && row.details.weight) {
                    const w = parseFloat(row.details.weight);
                    if (!isNaN(w)) milk += w;
                }
                if (row.submission_type === 'Feed' && row.details.total_cost) {
                    feed += row.details.total_cost;
                }
            });
            setSummary({ totalMilk: milk, totalFeedCost: feed });

        } catch (e) {
            console.error(e);
            alert("Failed to generate report");
        } finally {
            setIsLoading(false);
        }
    };

    // Merge rows for cleaner display
    // Groups Milk and Quality rows for the same farmer on the same day
    const unifiedRows = useMemo(() => {
        const grouped: Record<string, any> = {};
        const feedRows: any[] = [];

        reportData.forEach(row => {
            if (row.submission_type === 'Feed') {
                feedRows.push(row);
                return;
            }

            // Use FarmerID + Date as key
            const dateKey = new Date(row.timestamp).toLocaleDateString();
            const key = `${row.farmer_code}_${dateKey}`;

            if (!grouped[key]) {
                grouped[key] = {
                    timestamp: row.timestamp, // Use the first timestamp encountered
                    farmer_name: row.farmer_name,
                    farmer_code: row.farmer_code,
                    driver_name: row.driver_name,
                    milk: [],
                    quality: []
                };
            }

            if (row.submission_type === 'Milk') {
                grouped[key].milk.push({ ...row.details, timestamp: row.timestamp });
            } else if (row.submission_type === 'Quality') {
                grouped[key].quality.push({ ...row.details, timestamp: row.timestamp });
            }
        });

        // Flatten grouped items and append feed rows
        const combinedItems = Object.values(grouped).map(g => ({
            type: 'Combined',
            timestamp: g.timestamp,
            farmer_name: g.farmer_name,
            farmer_code: g.farmer_code,
            driver_name: g.driver_name,
            details: { milk: g.milk, quality: g.quality }
        }));

        const feedItems = feedRows.map(r => ({
            type: 'Feed',
            timestamp: r.timestamp,
            farmer_name: r.farmer_name,
            farmer_code: r.farmer_code,
            driver_name: r.driver_name,
            details: r.details
        }));

        return [...combinedItems, ...feedItems].sort((a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );

    }, [reportData]);


    const downloadCsv = () => {
        if (reportData.length === 0) return;

        const headers = ['Date', 'Time', 'Type', 'Farmer Name', 'Code', 'Driver', 'Details'];
        const rows = reportData.map(row => {
            const date = new Date(row.timestamp);
            const dateStr = date.toLocaleDateString();
            const timeStr = date.toLocaleTimeString();

            let detailsStr = '';
            if (row.submission_type === 'Milk') {
                detailsStr = `Shift: ${row.details?.shift || ''}, Volume: ${row.details?.weight || ''} L`;
            } else if (row.submission_type === 'Feed') {
                detailsStr = `Product: ${row.details?.product_name || ''}, Qty: ${row.details?.quantity || ''}, Cost: ${row.details?.total_cost || ''}`;
            } else if (row.submission_type === 'Quality') {
                detailsStr = `Fat: ${row.details?.fat || ''}, SNF: ${row.details?.snf || ''}, Density: ${row.details?.density || ''}, Water: ${row.details?.water || ''}`;
            }

            // Escape quotes for CSV format
            const safeDetails = `"${detailsStr.replace(/"/g, '""')}"`;

            return [dateStr, timeStr, row.submission_type, row.farmer_name, row.farmer_code, row.driver_name, safeDetails].join(',');
        });

        const csvContent = "data:text/csv;charset=utf-8," + headers.join(',') + "\n" + rows.join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `report_${startDate}_to_${endDate}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-6">
            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                <h3 className="text-sm font-bold text-gray-700 mb-3 uppercase tracking-wider">{t('adminPanel.reports.dateRange')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">{t('adminPanel.reports.startDate')}</label>
                        <input
                            type="date"
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">{t('adminPanel.reports.endDate')}</label>
                        <input
                            type="date"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">{t('adminPanel.reports.filterFarmer')}</label>
                        <select
                            value={selectedFarmerId}
                            onChange={e => setSelectedFarmerId(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-md text-sm"
                        >
                            <option value="">{t('adminPanel.reports.allFarmers')}</option>
                            {farmers.map(f => (
                                <option key={f.id} value={f.id}>{f.name} ({f.code})</option>
                            ))}
                        </select>
                    </div>
                    <button
                        onClick={generateReport}
                        disabled={isLoading}
                        className="bg-blue-600 text-white py-2 px-4 rounded-md font-medium text-sm hover:bg-blue-700 transition-colors flex justify-center items-center h-[38px]"
                    >
                        {isLoading ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : t('adminPanel.buttons.generateReport')}
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            {reportData.length > 0 && (
                <div className="grid grid-cols-2 gap-4">
                    <div className="bg-teal-50 p-4 rounded-lg border border-teal-100 flex items-center justify-between">
                        <div>
                            <p className="text-xs text-teal-600 font-bold uppercase">{t('adminPanel.reports.totalMilk')}</p>
                            <p className="text-2xl font-bold text-teal-900">{summary.totalMilk.toFixed(2)} <span className="text-sm font-normal">L</span></p>
                        </div>
                        <div className="bg-teal-100 p-2 rounded-full text-teal-600">
                            <MilkIcon className="h-6 w-6" />
                        </div>
                    </div>
                    <div className="bg-amber-50 p-4 rounded-lg border border-amber-100 flex items-center justify-between">
                        <div>
                            <p className="text-xs text-amber-600 font-bold uppercase">{t('adminPanel.reports.totalFeedSales')}</p>
                            <p className="text-2xl font-bold text-amber-900">₹{summary.totalFeedCost.toFixed(0)}</p>
                        </div>
                        <div className="bg-amber-100 p-2 rounded-full text-amber-600">
                            <FeedIcon className="h-6 w-6" />
                        </div>
                    </div>
                </div>
            )}

            {/* Data Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-4 border-b border-gray-200 flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">{t('adminPanel.reports.detailedLog')} <span className="text-xs font-normal text-gray-500 ml-2">({reportData.length} records)</span></h3>
                    {reportData.length > 0 && (
                        <button
                            onClick={downloadCsv}
                            className="text-sm text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 border border-blue-100"
                        >
                            <ArrowDownTrayIcon className="h-4 w-4" />
                            {t('adminPanel.buttons.downloadCsv')}
                        </button>
                    )}
                </div>

                <div className="overflow-x-auto">
                    {unifiedRows.length === 0 ? (
                        <div className="p-8 text-center text-gray-500 text-sm">
                            {t('adminPanel.reports.noData')}
                        </div>
                    ) : (
                        <table className="w-full text-sm text-left text-gray-600">
                            <thead className="bg-gray-50 text-xs uppercase text-gray-500 font-semibold">
                                <tr>
                                    <th className="px-4 py-3">Date</th>
                                    <th className="px-4 py-3">Type</th>
                                    <th className="px-4 py-3">Farmer</th>
                                    <th className="px-4 py-3">Details</th>
                                    <th className="px-4 py-3">Driver</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {unifiedRows.map((row, idx) => {
                                    let badgeColor = 'bg-gray-100 text-gray-800';
                                    if (row.type === 'Combined' || row.type === 'Milk') badgeColor = 'bg-blue-50 text-blue-800 border-blue-100';
                                    if (row.type === 'Feed') badgeColor = 'bg-amber-50 text-amber-800 border-amber-100';

                                    const date = new Date(row.timestamp);

                                    return (
                                        <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="font-medium text-gray-900">{date.toLocaleDateString()}</div>
                                                <div className="text-xs text-gray-400">{date.toLocaleTimeString()}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${badgeColor}`}>
                                                    {row.type === 'Combined' ? 'Milk & Quality' : row.type}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-gray-900">{row.farmer_name}</div>
                                                <div className="text-xs text-gray-500">{row.farmer_code}</div>
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                {row.type === 'Combined' && (
                                                    <div className="space-y-2">
                                                        {['Morning', 'Evening'].map(shift => {
                                                            const m = row.details.milk.find((x: any) => x.shift === shift);

                                                            // Pair with quality: simple shift match via hour logic if we can't pair precisely by ID
                                                            // Since we don't have timestamps for every quality detail easily here (unless passed),
                                                            // we will do a best effort render.
                                                            // UPDATED: passed timestamps in unifiedRows generation.
                                                            const q = row.details.quality.find((x: any) => {
                                                                const h = new Date(x.timestamp).getHours();
                                                                return shift === 'Morning' ? h < 14 : h >= 14;
                                                            });

                                                            if (!m && !q) return null;

                                                            return (
                                                                <div key={shift} className="flex items-center gap-2">
                                                                    <span className="font-bold text-gray-500 w-16">{shift}:</span>
                                                                    {m ? (
                                                                        <span className="font-bold text-gray-900">{m.weight} L</span>
                                                                    ) : <span className="text-gray-300">-</span>}

                                                                    {q ? (
                                                                        <span className="bg-gray-100 px-1.5 rounded border text-[10px] ml-2">
                                                                            F:{q.fat} S:{q.snf} D:{q.density}
                                                                        </span>
                                                                    ) : null}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                                {row.type === 'Feed' && (
                                                    <div>
                                                        <span className="font-semibold">{row.details?.product_name}</span>
                                                        <span className="text-gray-400 mx-1">|</span>
                                                        Qty: {row.details?.quantity}
                                                        <span className="text-gray-400 mx-1">|</span>
                                                        ₹{row.details?.total_cost}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-gray-500">
                                                {row.driver_name}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Reports;
