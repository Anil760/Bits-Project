
import React, { useState } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import type { Farmer } from '../types';
import { bulkUpdateFarmers } from '../services/apiService';
import { SpinnerIcon, ArrowDownTrayIcon, ArrowUpTrayIcon } from './icons/Icons';

// Declare XLSX from global scope
declare const XLSX: any;

interface BulkUpdateFormProps {
  onSuccess: () => void;
  onCancel: () => void;
}

const BulkUpdateForm: React.FC<BulkUpdateFormProps> = ({ onSuccess, onCancel }) => {
  const { t } = useI18n();
  const { addToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const handleDownloadTemplate = () => {
    const csvContent = "data:text/csv;charset=utf-8,"
        + "code,name,mobile_number,address,shifts\n"
        + "S001,Amit Kumar,1234567890,Sample Address,\"Morning;Evening\"\n";
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "farmer_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const processData = (jsonData: any[]): Partial<Farmer>[] => {
    const updates: Partial<Farmer>[] = [];

    const normalizeRow = (row: any) => {
        const newRow: any = {};
        Object.keys(row).forEach(key => {
            newRow[key.toLowerCase().trim()] = row[key];
        });
        return newRow;
    };

    for (let i = 0; i < jsonData.length; i++) {
        const row = normalizeRow(jsonData[i]);

        const code = row.code;
        const name = row.name;
        const mobile_number = row.mobile_number || row.mobile;
        const address = row.address;
        const shiftsStr = row.shifts || row.shift;

        if (!code || !name) {
            // Skip invalid rows
            continue;
        }

        const shifts = (String(shiftsStr) || "")
            .split(/;|\||,/) // Allow ; or | or , as shift separators in Excel
            .map(s => s.trim())
            .filter(s => {
                const lower = s.toLowerCase();
                return lower.includes('morn') || lower.includes('even');
            })
            .map(s => s.toLowerCase().includes('morn') ? 'Morning' : 'Evening') as ('Morning' | 'Evening')[];

        // Dedupe shifts
        const uniqueShifts = [...new Set(shifts)];

        updates.push({
            code: String(code),
            name: String(name),
            mobile_number: mobile_number ? String(mobile_number) : undefined,
            address: address ? String(address) : undefined,
            shifts: uniqueShifts.length > 0 ? uniqueShifts : ['Morning']
        });
    }
    return updates;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
        setFile(selectedFile);
        setError('');
    }
  };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        const droppedFile = e.dataTransfer.files?.[0];
        if (droppedFile) {
            setFile(droppedFile);
            setError('');
        }
    };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
        setError("Please select a file to upload.");
        return;
    }
    setError('');
    setIsSaving(true);

    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const data = event.target?.result;
            if (!data) throw new Error("File is empty.");

            // Read workbook using SheetJS
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];

            // Convert to JSON
            const jsonData = XLSX.utils.sheet_to_json(worksheet);

            if (jsonData.length === 0) {
                throw new Error('No valid data found in file.');
            }

            const updates = processData(jsonData);
            if (updates.length === 0) {
                setError('No valid farmer records found in file.');
                setIsSaving(false);
                return;
            }

            await bulkUpdateFarmers(updates);
            addToast(t('toasts.bulkUpdateSuccess', { count: updates.length.toString() }), 'success');
            onSuccess();
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            setError(message);
            addToast(t('toasts.bulkUpdateError'), 'error');
        } finally {
            setIsSaving(false);
        }
    };
    reader.onerror = () => {
        setError("Failed to read the file.");
        setIsSaving(false);
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
        <div>
            <p className="text-sm text-gray-600 mb-2" dangerouslySetInnerHTML={{ __html: t('adminPanel.bulkUpdate.instructions') }}/>
            <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center space-x-2 text-sm text-blue-600 hover:underline mb-3"
            >
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span>{t('adminPanel.bulkUpdate.downloadTemplate')}</span>
            </button>

            <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`mt-1 flex justify-center px-6 pt-5 pb-6 border-2 ${isDragging ? 'border-indigo-500' : 'border-gray-300'} border-dashed rounded-md transition-colors`}
            >
                <div className="space-y-1 text-center">
                    <ArrowUpTrayIcon className="mx-auto h-12 w-12 text-gray-400" />
                    <div className="flex text-sm text-gray-600 justify-center">
                        <label htmlFor="file-upload" className="relative cursor-pointer bg-white rounded-md font-medium text-indigo-600 hover:text-indigo-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-indigo-500">
                            <span>{t('common.uploadFile')}</span>
                            <input
                                id="file-upload"
                                name="file-upload"
                                type="file"
                                className="sr-only"
                                onChange={handleFileChange}
                                accept=".xlsx, .xls, .csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                            />
                        </label>
                    </div>
                    {file ? (
                        <p className="text-sm text-green-600 pt-2">Selected: {file.name}</p>
                    ) : (
                        <p className="text-xs text-gray-500">Excel (.xlsx, .xls) or CSV</p>
                    )}
                </div>
            </div>
        </div>

      {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded border border-red-200">{error}</p>}

      <div className="flex justify-end space-x-3 pt-4">
        <button type="button" onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">
          {t('adminPanel.buttons.cancel')}
        </button>
        <button type="submit" disabled={isSaving || !file} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-blue-300 flex items-center">
          {isSaving && <SpinnerIcon className="h-4 w-4 mr-2 animate-spin"/>}
          {t('adminPanel.buttons.save')}
        </button>
      </div>
    </form>
  );
};

export default BulkUpdateForm;
