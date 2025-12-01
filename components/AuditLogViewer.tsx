
import React, { useState, useEffect } from 'react';
import { useI18n } from '../hooks/useI18n';
import { fetchAuditLogs } from '../services/apiService';
import type { AuditLogEntry } from '../types';
import { SpinnerIcon, TrashIcon, PencilIcon, PlusIcon, InformationCircleIcon, XCircleIcon } from './icons/Icons';
import Modal from './Modal';

const AuditLogViewer: React.FC = () => {
    const { t } = useI18n();
    const [logs, setLogs] = useState<AuditLogEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

    const loadLogs = async () => {
        setIsLoading(true);
        try {
            const data = await fetchAuditLogs(100, 0); // Limit 100 for now
            setLogs(data);
        } catch (error) {
            console.error("Failed to load audit logs", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadLogs();
    }, []);

    const getActionBadge = (action: string) => {
        const base = "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border";
        switch (action) {
            case 'INSERT': return `${base} bg-green-50 text-green-700 border-green-200`;
            case 'UPDATE': return `${base} bg-blue-50 text-blue-700 border-blue-200`;
            case 'DELETE': return `${base} bg-red-50 text-red-700 border-red-200`;
            case 'SOFT_DELETE': return `${base} bg-red-50 text-red-700 border-red-200`; // Treat soft delete visually as delete
            default: return `${base} bg-gray-50 text-gray-700 border-gray-200`;
        }
    };

    const formatData = (data: any) => {
        return (
            <pre className="text-xs bg-gray-50 p-2 rounded border border-gray-200 overflow-x-auto whitespace-pre-wrap font-mono max-h-96">
                {JSON.stringify(data, null, 2)}
            </pre>
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900">System Audit Logs</h3>
                <button
                    onClick={loadLogs}
                    className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1"
                >
                    <SpinnerIcon className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            </div>

            {isLoading ? (
                <div className="flex justify-center p-8">
                    <SpinnerIcon className="h-8 w-8 text-gray-400 animate-spin" />
                </div>
            ) : logs.length === 0 ? (
                <div className="text-center p-8 bg-gray-50 rounded-lg border border-gray-100 text-gray-500">
                    No audit logs found.
                </div>
            ) : (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Time</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Table</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Record ID</th>
                                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Details</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {logs.map((log) => (
                                    <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                                            {new Date(log.timestamp).toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className={getActionBadge(log.action)}>{log.action}</span>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-gray-900">
                                            {log.table_name}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500 font-mono">
                                            {log.record_id.slice(0, 8)}...
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-right">
                                            <button
                                                onClick={() => setSelectedLog(log)}
                                                className="text-blue-600 hover:text-blue-900 p-1 rounded-full hover:bg-blue-50"
                                            >
                                                <InformationCircleIcon className="h-5 w-5" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <Modal
                isOpen={!!selectedLog}
                onClose={() => setSelectedLog(null)}
                title="Audit Log Details"
            >
                {selectedLog && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <p className="text-gray-500 text-xs uppercase">Action</p>
                                <p className="font-bold">{selectedLog.action}</p>
                            </div>
                            <div>
                                <p className="text-gray-500 text-xs uppercase">Table</p>
                                <p className="font-mono">{selectedLog.table_name}</p>
                            </div>
                            <div>
                                <p className="text-gray-500 text-xs uppercase">Record ID</p>
                                <p className="font-mono text-xs">{selectedLog.record_id}</p>
                            </div>
                            <div>
                                <p className="text-gray-500 text-xs uppercase">Time</p>
                                <p>{new Date(selectedLog.timestamp).toLocaleString()}</p>
                            </div>
                        </div>

                        <div>
                            <p className="text-gray-500 text-xs uppercase mb-1">
                                {selectedLog.action === 'INSERT' ? 'New Data' : 'Previous Data (Before Change)'}
                            </p>
                            {formatData(selectedLog.changed_data)}
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default AuditLogViewer;
