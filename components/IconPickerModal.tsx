import React from 'react';
import Modal from './Modal';
import { useI18n } from '../hooks/useI18n';
import { ICON_MAP, AVAILABLE_ICONS } from './icons/Icons';

interface IconPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectIcon: (iconName: string) => void;
}

const IconPickerModal: React.FC<IconPickerModalProps> = ({ isOpen, onClose, onSelectIcon }) => {
  const { t } = useI18n();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('adminPanel.modal.selectIconTitle')}
    >
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-4">
        {AVAILABLE_ICONS.map(iconKey => {
          const Icon = ICON_MAP[iconKey];
          if (!Icon) return null;

          return (
            <button
              key={iconKey}
              onClick={() => onSelectIcon(iconKey)}
              className="flex items-center justify-center p-4 border rounded-lg hover:bg-gray-100 hover:border-blue-500 transition-all aspect-square"
              title={iconKey.replace('Icon', '')}
            >
              <Icon className="h-8 w-8 text-gray-700" />
            </button>
          );
        })}
      </div>
    </Modal>
  );
};

export default IconPickerModal;
