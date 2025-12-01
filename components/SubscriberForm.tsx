
import React, { useState, useEffect } from 'react';
import type { Farmer } from '../types';
import { useI18n } from '../hooks/useI18n';
import { SpinnerIcon, CameraIcon, XCircleIcon } from './icons/Icons';
import { processImage } from '../utils/imageUtils';

interface FarmerFormProps {
  farmer?: Farmer | null;
  onSave: (farmer: Omit<Farmer, 'id' | 'created_at' | 'status' | 'last_submission_date'> | Partial<Farmer>) => Promise<void>;
  onCancel: () => void;
}

const FarmerForm: React.FC<FarmerFormProps> = ({ farmer, onSave, onCancel }) => {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    mobile_number: '',
    address: '',
    village: '',
    shifts: ['Morning'] as ('Morning' | 'Evening')[],
    lat: '',
    lng: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    credit_limit: '',
    credit_mode: 'Manual' as 'Manual' | 'Auto',
    cattle_type: 'Cow' as 'Cow' | 'Buffalo'
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (farmer) {
      setFormData({
        name: farmer.name || '',
        code: farmer.code || '',
        mobile_number: farmer.mobile_number || '',
        address: farmer.address || '',
        village: farmer.village || '',
        shifts: farmer.shifts || ['Morning'],
        lat: farmer.lat?.toString() || '',
        lng: farmer.lng?.toString() || '',
        bank_name: farmer.bank_name || '',
        account_number: farmer.account_number || '',
        ifsc_code: farmer.ifsc_code || '',
        credit_limit: farmer.credit_limit?.toString() || '',
        credit_mode: farmer.credit_mode || 'Manual',
        cattle_type: farmer.cattle_type || 'Cow'
      });
      setImagePreview(farmer.image_url || null);
      setImageFile(null);
    }
  }, [farmer]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleShiftChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, checked } = e.target;
    const shiftValue = value as 'Morning' | 'Evening';
    setFormData(prev => {
        const currentShifts = prev.shifts;
        let newShifts: ('Morning' | 'Evening')[];
        if (checked) {
            newShifts = [...new Set([...currentShifts, shiftValue])];
        } else {
            newShifts = currentShifts.filter(s => s !== shiftValue);
        }
        // Ensure at least one shift is selected
        if (newShifts.length === 0) {
            return prev;
        }
        return { ...prev, shifts: newShifts };
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.code || formData.shifts.length === 0) {
        setError(t('adminPanel.error.requiredFields'));
        return;
    }
    setError('');
    setIsSaving(true);

    let finalImageUrl = farmer?.image_url || '';
    if (imageFile) {
        const base64 = await processImage(imageFile, { maxWidth: 400, quality: 0.8 });
        finalImageUrl = `data:image/jpeg;base64,${base64}`;
    } else if (!imagePreview) {
        finalImageUrl = '';
    }

    const payload = {
        ...formData,
        lat: formData.lat ? parseFloat(formData.lat) : undefined,
        lng: formData.lng ? parseFloat(formData.lng) : undefined,
        credit_limit: formData.credit_limit ? parseFloat(formData.credit_limit) : null,
        image_url: finalImageUrl
    }

    try {
        await onSave(payload);
    } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
    } finally {
        setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {farmer && (
        <div>
            <label className="block text-sm font-medium text-gray-700">{t('adminPanel.form.status')}</label>
            <div className={`mt-1 text-sm font-semibold p-2 rounded-md ${farmer.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                {t(`common.status.${farmer.status.toLowerCase() as 'active' | 'inactive'}`)}
            </div>
        </div>
      )}

      {/* Profile Image Upload */}
      <div className="flex justify-center mb-6">
        <div className="relative group">
          <div className={`w-28 h-28 rounded-full border-4 border-white shadow-lg overflow-hidden bg-gray-100 flex items-center justify-center ${!imagePreview ? 'border-dashed border-gray-300' : ''}`}>
             {imagePreview ? (
                <img src={imagePreview} alt="Profile" className="w-full h-full object-cover" />
             ) : (
                <CameraIcon className="h-10 w-10 text-gray-300" />
             )}
          </div>
          <label htmlFor="farmer-image-upload" className="absolute bottom-0 right-0 bg-blue-600 text-white p-2 rounded-full shadow-md cursor-pointer hover:bg-blue-700 transition-colors">
             <CameraIcon className="h-4 w-4" />
             <input id="farmer-image-upload" type="file" accept="image/*" className="sr-only" onChange={handleImageChange} />
          </label>
          {imagePreview && (
             <button type="button" onClick={handleRemoveImage} className="absolute top-0 right-0 bg-red-500 text-white p-1.5 rounded-full shadow-md hover:bg-red-600 transition-colors transform -translate-y-1 translate-x-1">
                <XCircleIcon className="h-4 w-4" />
             </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 sm:col-span-1">
            <label htmlFor="name" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.name')}</label>
            <input type="text" name="name" id="name" value={formData.name} onChange={handleChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
        </div>
        <div className="col-span-2 sm:col-span-1">
            <label htmlFor="code" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.code')}</label>
            <input type="text" name="code" id="code" value={formData.code} onChange={handleChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
        </div>
      </div>

       <div>
        <label htmlFor="mobile_number" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.mobileNumber')}</label>
        <input type="tel" name="mobile_number" id="mobile_number" value={formData.mobile_number} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
      </div>

      <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="village" className="block text-sm font-medium text-gray-700">Village</label>
            <input type="text" name="village" id="village" value={formData.village} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
          </div>
          <div>
            <label htmlFor="address" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.address')}</label>
            <input type="text" name="address" id="address" value={formData.address} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
          </div>
      </div>

      <div>
          <label htmlFor="cattle_type" className="block text-sm font-medium text-gray-700">Cattle Type</label>
          <select
            name="cattle_type"
            id="cattle_type"
            value={formData.cattle_type}
            onChange={handleChange}
            className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"
          >
              <option value="Cow">Cow</option>
              <option value="Buffalo">Buffalo</option>
          </select>
      </div>

      {/* Credit Control Fields */}
      <div className="bg-gray-50 p-4 rounded-md border border-gray-200">
          <label className="block text-sm font-bold text-gray-800 mb-2">Credit Settings</label>
          <div className="grid grid-cols-2 gap-4">
              <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Mode</label>
                  <select
                    name="credit_mode"
                    value={formData.credit_mode}
                    onChange={handleChange}
                    className="block w-full p-2 border border-gray-300 rounded-md text-sm"
                  >
                      <option value="Manual">Manual Limit</option>
                      <option value="Auto">Auto (Milk Based)</option>
                  </select>
              </div>
              {formData.credit_mode === 'Manual' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Limit (₹)</label>
                    <input
                        type="number"
                        name="credit_limit"
                        value={formData.credit_limit}
                        onChange={handleChange}
                        placeholder="No Limit"
                        className="block w-full p-2 border border-gray-300 rounded-md text-sm"
                    />
                  </div>
              )}
              {formData.credit_mode === 'Auto' && (
                  <div className="flex items-end pb-2">
                      <span className="text-xs text-blue-600 font-medium">Limit calculates automatically based on recent milk supply.</span>
                  </div>
              )}
          </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">{t('adminPanel.form.shift')}</label>
        <div className="mt-2 space-x-6 flex">
            <label className="inline-flex items-center">
                <input
                    type="checkbox"
                    value="Morning"
                    checked={formData.shifts.includes('Morning')}
                    onChange={handleShiftChange}
                    className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="ml-2 text-gray-700">{t('common.shift.morning')}</span>
            </label>
            <label className="inline-flex items-center">
                <input
                    type="checkbox"
                    value="Evening"
                    checked={formData.shifts.includes('Evening')}
                    onChange={handleShiftChange}
                    className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="ml-2 text-gray-700">{t('common.shift.evening')}</span>
            </label>
        </div>
      </div>

      <div className="border-t border-gray-200 pt-4 mt-2">
          <h4 className="text-sm font-bold text-gray-800 mb-3">Bank Details</h4>
          <div className="space-y-3">
              <div>
                <label htmlFor="bank_name" className="block text-xs font-medium text-gray-500">Bank Name</label>
                <input type="text" name="bank_name" id="bank_name" value={formData.bank_name} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm text-sm"/>
              </div>
              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="account_number" className="block text-xs font-medium text-gray-500">Account Number</label>
                    <input type="text" name="account_number" id="account_number" value={formData.account_number} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm text-sm"/>
                  </div>
                  <div>
                    <label htmlFor="ifsc_code" className="block text-xs font-medium text-gray-500">IFSC Code</label>
                    <input type="text" name="ifsc_code" id="ifsc_code" value={formData.ifsc_code} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm text-sm"/>
                  </div>
              </div>
          </div>
      </div>

      <div className="grid grid-cols-2 gap-4 border-t border-gray-200 pt-4">
        <div>
          <label htmlFor="lat" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.latitude')}</label>
          <input type="number" step="any" name="lat" id="lat" value={formData.lat} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
        </div>
        <div>
          <label htmlFor="lng" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.longitude')}</label>
          <input type="number" step="any" name="lng" id="lng" value={formData.lng} onChange={handleChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
        </div>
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

export default FarmerForm;
