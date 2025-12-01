import React, { useState, useEffect } from 'react';
import type { Driver } from '../types';
import { useI18n } from '../hooks/useI18n';
import { SpinnerIcon } from './icons/Icons';

interface DriverFormProps {
  driver?: Driver | null;
  onSave: (driver: Omit<Driver, 'id' | 'created_at'> | Partial<Driver>) => Promise<void>;
  onCancel: () => void;
}

const DriverForm: React.FC<DriverFormProps> = ({ driver, onSave, onCancel }) => {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    name: '',
    mobile_number: ''
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (driver) {
      setFormData({
        name: driver.name || '',
        mobile_number: driver.mobile_number || ''
      });
    }
  }, [driver]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.mobile_number) {
        setError(t('adminPanel.error.requiredFields'));
        return;
    }
    setError('');
    setIsSaving(true);

    try {
        await onSave(formData);
    } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
    } finally {
        setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.name')}</label>
        <input type="text" name="name" id="name" value={formData.name} onChange={handleChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
      </div>
      <div>
        <label htmlFor="mobile_number" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.mobileNumber')}</label>
        <input type="tel" name="mobile_number" id="mobile_number" value={formData.mobile_number} onChange={handleChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end space-x-3 pt-4">
        <button type="button" onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">
          {t('adminPanel.buttons.cancel')}
        </button>
        <button type="submit" disabled={isSaving} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-blue-300 flex items-center">
          {isSaving && <SpinnerIcon className="h-4 w-4 mr-2 animate-spin"/>}
          {t('adminPanel.buttons.save')}
        </button>
      </div>
    </form>
  );
};

export default DriverForm;