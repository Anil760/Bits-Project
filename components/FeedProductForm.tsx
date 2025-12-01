
import React, { useState, useEffect } from 'react';
import type { FeedProduct } from '../types';
import { useI18n } from '../hooks/useI18n';
import { SpinnerIcon, CameraIcon, XCircleIcon } from './icons/Icons';

interface FeedProductFormProps {
  product?: FeedProduct | null;
  onSave: (product: Omit<FeedProduct, 'id' | 'created_at'> | Partial<FeedProduct>) => Promise<void>;
  onCancel: () => void;
}

const fileToDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};


const FeedProductForm: React.FC<FeedProductFormProps> = ({ product, onSave, onCancel }) => {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    name: '',
    price: ''
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (product) {
      setFormData({
        name: product.name || '',
        price: product.price?.toString() || ''
      });
      setImagePreview(product.image_url || null);
      setImageFile(null); // Clear any previously selected file
    } else {
      // Reset form for a new product
      setFormData({ name: '', price: '' });
      setImagePreview(null);
      setImageFile(null);
    }
  }, [product]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      // Create a temporary URL for immediate preview
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.price) {
        setError(t('adminPanel.error.requiredFields'));
        return;
    }
    setError('');
    setIsSaving(true);

    let finalImageUrl = product?.image_url || '';
    if (imageFile) {
        finalImageUrl = await fileToDataUrl(imageFile);
    } else if (!imagePreview) { // Case where user removed the image
        finalImageUrl = '';
    }

    const payload = {
        name: formData.name,
        image_url: finalImageUrl,
        price: parseFloat(formData.price) || 0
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
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.productName')}</label>
        <input type="text" name="name" id="name" value={formData.name} onChange={handleChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"/>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">{t('adminPanel.form.imageUrl')}</label>
        <div className="mt-1">
          {imagePreview ? (
            <div className="relative group w-32">
              <img src={imagePreview} alt="Product preview" className="w-32 h-32 object-cover rounded-md" />
              <button type="button" onClick={handleRemoveImage} className="absolute -top-2 -right-2 bg-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <XCircleIcon className="h-6 w-6 text-red-500" />
              </button>
            </div>
          ) : (
            <label htmlFor="image-upload" className="flex flex-col items-center justify-center w-32 h-32 border-2 border-dashed border-gray-300 rounded-md cursor-pointer hover:bg-gray-50">
              <CameraIcon className="h-8 w-8 text-gray-400" />
              <span className="text-xs text-gray-500 mt-1">{t('common.addPhoto')}</span>
              <input id="image-upload" type="file" accept="image/*" className="sr-only" onChange={handleImageChange} />
            </label>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="price" className="block text-sm font-medium text-gray-700">{t('adminPanel.form.price')}</label>
        <input type="number" step="0.01" name="price" id="price" value={formData.price} onChange={handleChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" placeholder="e.g., 50.25"/>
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

export default FeedProductForm;