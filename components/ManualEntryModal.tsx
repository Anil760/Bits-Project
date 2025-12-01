
import React, { useState } from 'react';
import Modal from './Modal';
import { useI18n } from '../hooks/useI18n';
import { SpinnerIcon, MagnifyingGlassIcon } from './icons/Icons';

interface ManualEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFind: (code: string) => void;
  isLoading: boolean;
  error: string | null;
}

const ManualEntryModal: React.FC<ManualEntryModalProps> = ({ isOpen, onClose, onFind, isLoading, error }) => {
  const { t } = useI18n();
  const [code, setCode] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim() && !isLoading) {
      onFind(code.trim());
    }
  };

  const handleClose = () => {
    setCode('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t('manualEntry.title')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-gray-600">{t('manualEntry.prompt')}</p>
        <div>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full p-3 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-lg"
            placeholder={t('manualEntry.placeholder')}
            autoFocus
          />
        </div>
        {error && <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm border border-red-100">{error}</div>}
        <button
          type="submit"
          disabled={isLoading || !code.trim()}
          className="w-full bg-blue-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-blue-700 disabled:bg-blue-300 disabled:cursor-not-allowed flex items-center justify-center transition-colors shadow-sm active:scale-[0.98]"
        >
          {isLoading ? (
            <>
              <SpinnerIcon className="h-5 w-5 mr-2 animate-spin" />
              {t('manualEntry.finding')}
            </>
          ) : (
            <>
                <MagnifyingGlassIcon className="h-5 w-5 mr-2" />
                {t('manualEntry.button')}
            </>
          )}
        </button>
      </form>
    </Modal>
  );
};

export default ManualEntryModal;
