
import React, { useState, useEffect } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import type { Farmer, Driver } from '../types';
import { bulkImportMilkSubmissions, fetchDrivers } from '../services/apiService';
import { SpinnerIcon, ArrowDownTrayIcon, ArrowUpTrayIcon } from './icons/Icons';
import Modal from './Modal';

// Declare XLSX from global scope (loaded via CDN in index.html)
declare const XLSX: any;

interface MilkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  farmers: Farmer[];
  currentDriver: Driver | null;
}

const MilkImportModal: React.FC<MilkImportModalProps> = ({ isOpen, onClose, farmers, currentDriver }) => {
  const { t } = useI18n();
  const { addToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [driverId, setDriverId] = useState<number | null>(currentDriver?.id || null);

  useEffect(() => {
      if (isOpen && !driverId) {
          fetchDrivers().then(drivers => {
              if(drivers.length > 0) setDriverId(drivers[0].id);
          });
      }
  }, [isOpen, driverId]);

  const handleDownloadTemplate = () => {
    // Create a simple Excel-compatible HTML table or CSV for the template
    const csvContent = "data:text/csv;charset=utf-8,"
        + "farmer_code,date,shift,weight,fat,snf,density,water\n"
        + "S001,2023-10-25,Morning,15.5,4.5,8.5,1.028,0\n"
        + "S002,2023-10-25,Evening,12.0,4.2,8.3,,\n";
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "milk_import_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const processData = (jsonData: any[]) => {
    const parsedData = [];

    // Normalize keys to lowercase to handle 'Weight', 'weight', 'WEIGHT'
    const normalizeRow = (row: any) => {
        const newRow: any = {};
        Object.keys(row).forEach(key => {
            newRow[key.toLowerCase().trim()] = row[key];
        });
        return newRow;
    };

    for (let i = 0; i < jsonData.length; i++) {
        const row = normalizeRow(jsonData[i]);

        // Basic validation
        const code = row.farmer_code || row.code;
        const dateStr = row.date;
        const weight = row.weight;

        if (!code || !weight) {
            // Skip empty rows
            continue;
        }

        const farmer = farmers.find(f => f.code.toLowerCase() === String(code).toLowerCase().trim());
        if (!farmer) {
             throw new Error(`Row ${i+2}: Farmer with code '${code}' not found.`);
        }

        // Parse Date
        let timestamp: number;
        if (typeof dateStr === 'number') {
            // Excel serial date
            // (Serial - 25569) * 86400 * 1000
            // However, XLSX.read with cellDates: true handles this usually, but safe fallback:
            const dateObj = new Date(Math.round((dateStr - 25569)*86400*1000));
            timestamp = dateObj.getTime();
        } else if (dateStr instanceof Date) {
            timestamp = dateStr.getTime();
        } else {
            timestamp = new Date(dateStr).getTime();
        }

        if (isNaN(timestamp)) {
             throw new Error(`Row ${i+2}: Invalid date format '${dateStr}'. Use YYYY-MM-DD.`);
        }

        const shift = row.shift?.toLowerCase().includes('even') ? 'Evening' : 'Morning';

        parsedData.push({
            farmer_id: farmer.id,
            driver_id: driverId,
            timestamp: new Date(timestamp).toISOString(),
            shift: shift,
            weight: String(weight),
            fat: row.fat ? String(row.fat) : null,
            snf: row.snf ? String(row.snf) : null,
            // Support 'density', 'clr', 'acid' (legacy)
            density: row.density ? String(row.density) : (row.clr ? String(row.clr) : null),
            water: row.water ? String(row.water) : null
        });
    }
    return parsedData;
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
            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];

            // Convert to JSON
            const jsonData = XLSX.utils.sheet_to_json(worksheet);

            if (jsonData.length === 0) {
                throw new Error('No valid data found in file.');
            }

            const submissions = processData(jsonData);

            if (submissions.length === 0) {
                throw new Error('No valid records to import.');
            }

            await bulkImportMilkSubmissions(submissions);
            addToast(t('adminPanel.importMilk.success', { count: submissions.length.toString() }), 'success');
            onClose();
            setFile(null);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            setError(message);
            addToast(t('adminPanel.importMilk.error'), 'error');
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
    <Modal isOpen={isOpen} onClose={onClose} title={t('adminPanel.importMilk.title')}>
        <form onSubmit={handleSubmit} className="space-y-4">
            <div>
                <p className="text-sm text-gray-600 mb-2" dangerouslySetInnerHTML={{ __html: t('adminPanel.importMilk.instructions') }}/>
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
                            <label htmlFor="milk-file-upload" className="relative cursor-pointer bg-white rounded-md font-medium text-indigo-600 hover:text-indigo-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-indigo-500">
                                <span>{t('common.uploadFile')}</span>
                                <input
                                    id="milk-file-upload"
                                    name="milk-file-upload"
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
            <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">
            {t('adminPanel.buttons.cancel')}
            </button>
            <button type="submit" disabled={isSaving || !file} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-blue-300 flex items-center">
            {isSaving && <SpinnerIcon className="h-4 w-4 mr-2 animate-spin"/>}
            {t('adminPanel.buttons.upload')}
            </button>
        </div>
        </form>
    </Modal>
  );
};

export default MilkImportModal;
