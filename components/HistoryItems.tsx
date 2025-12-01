
import React, { useState } from 'react';
import type { MilkSubmission, FeedSubmission, QualitySubmission } from '../types';
import { useI18n } from '../hooks/useI18n';
import { useIcons } from '../hooks/useIcons';
import { SpinnerIcon, PencilIcon, TrashIcon, MicrophoneIcon, StopIcon } from './icons/Icons';

const ProcessingIndicator: React.FC = () => (
    <div className="flex items-center space-x-2 text-gray-500">
        <SpinnerIcon className="h-4 w-4 animate-spin text-blue-600" />
        <span className="text-xs font-medium text-blue-600">Processing...</span>
    </div>
);

const EditedBadge: React.FC<{ timestamp: number, updatedAt?: number }> = ({ timestamp, updatedAt }) => {
    if (!updatedAt) return null;
    const diff = updatedAt - timestamp;
    if (diff > 60 * 1000) { // 1 minute tolerance
        return <span className="text-[10px] text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-100 font-medium ml-2">(Edited)</span>;
    }
    return null;
};

const AudioPlayer: React.FC<{ audioBase64: string | null }> = ({ audioBase64 }) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const audioRef = React.useRef<HTMLAudioElement | null>(null);

    if (!audioBase64) return null;

    const togglePlay = () => {
        if (!audioRef.current) {
            const audio = new Audio(`data:audio/webm;base64,${audioBase64}`);
            audio.onended = () => setIsPlaying(false);
            audioRef.current = audio;
        }

        if (isPlaying) {
            audioRef.current.pause();
            setIsPlaying(false);
        } else {
            audioRef.current.play();
            setIsPlaying(true);
        }
    };

    return (
        <button
            type="button"
            onClick={(e) => { e.stopPropagation(); togglePlay(); }}
            className={`flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-medium border transition-colors ${isPlaying ? 'bg-red-50 text-red-600 border-red-200' : 'bg-blue-50 text-blue-600 border-blue-200'}`}
        >
            {isPlaying ? <StopIcon className="h-3 w-3" /> : <MicrophoneIcon className="h-3 w-3" />}
            <span>{isPlaying ? 'Stop Note' : 'Play Note'}</span>
        </button>
    );
};

const HistoryItemWrapper: React.FC<{
    icon: React.FC<{className?:string}>;
    title: string;
    timestamp: number;
    updatedAt?: number;
    children: React.ReactNode;
    farmer?: {name: string, code: string};
    isProcessing?: boolean;
    onEdit?: () => void;
    onDelete?: () => void;
    audioNote?: string | null;
}> = ({ icon: Icon, title, timestamp, updatedAt, children, farmer, isProcessing, onEdit, onDelete, audioNote }) => (
  <div className="border-b last:border-0 pb-4 mb-4 relative group">
    <div className="flex items-center space-x-3 text-sm">
      <div className={`flex-shrink-0 p-2 rounded-full ${isProcessing ? 'bg-blue-50 animate-pulse' : 'bg-gray-100'}`}>
        <Icon className={`h-5 w-5 ${isProcessing ? 'text-blue-500' : 'text-gray-600'}`} />
      </div>
      <div className="flex-grow">
        <div className="flex items-center">
            <p className="font-semibold text-gray-800">{title}</p>
            <EditedBadge timestamp={timestamp} updatedAt={updatedAt} />
        </div>
        <p className="text-xs text-gray-500">{new Date(timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
      </div>
      {farmer && (
         <div className="text-right flex-shrink-0">
             <p className="font-semibold text-gray-800">{farmer.name}</p>
             <p className="text-xs text-gray-500">{farmer.code}</p>
         </div>
      )}
      {/* Edit Actions - Always Visible for easier mobile access */}
      {!isProcessing && (onEdit || onDelete) && (
          <div className="flex items-center gap-2">
              {onEdit && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onEdit(); }}
                    className="p-2 text-blue-600 bg-blue-50 rounded hover:bg-blue-100 active:scale-95 transition-all"
                    title="Edit Record"
                  >
                      <PencilIcon className="h-4 w-4" />
                  </button>
              )}
              {onDelete && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onDelete(); }}
                    className="p-2 text-red-600 bg-red-50 rounded hover:bg-red-100 active:scale-95 transition-all"
                    title="Delete Record"
                  >
                      <TrashIcon className="h-4 w-4" />
                  </button>
              )}
          </div>
      )}
    </div>
    <div className="pl-10 mt-2 text-sm space-y-1">
        {isProcessing ? <ProcessingIndicator /> : children}
        {audioNote && (
            <div className="pt-1">
                <AudioPlayer audioBase64={audioNote} />
            </div>
        )}
    </div>
  </div>
);

const DetailRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
    <div className="grid grid-cols-2">
        <span className="text-gray-500">{label}:</span>
        <span className="font-medium text-gray-800 text-right">{value}</span>
    </div>
);


export const MilkHistoryItem: React.FC<{ item: MilkSubmission, farmer?: {name: string, code: string}, isProcessing?: boolean, onEdit?: () => void, onDelete?: () => void, earnings?: number }> = ({ item, farmer, isProcessing, onEdit, onDelete, earnings }) => {
  const { t } = useI18n();
  const { getIcon } = useIcons();
  const MilkIcon = getIcon('milk');
  const processingState = isProcessing || item.isProcessing;

  return (
    <HistoryItemWrapper icon={MilkIcon} title={t('farmerDetails.historyItem.milkCollection')} timestamp={item.timestamp} updatedAt={item.updatedAt} farmer={farmer} isProcessing={processingState} onEdit={onEdit} onDelete={onDelete} audioNote={item.audioNote}>
      <DetailRow label={t('farmerDetails.historyItem.weight')} value={`${item.weight} ${t('common.kgUnit')}`} />
      <DetailRow label={t('adminPanel.form.shift')} value={t(`common.shift.${item.shift.toLowerCase() as 'morning' | 'evening'}`)} />
      {earnings !== undefined && earnings > 0 && (
          <DetailRow label="Earnings" value={<span className="text-green-600 font-bold">₹{earnings.toFixed(2)}</span>} />
      )}
    </HistoryItemWrapper>
  );
};

export const FeedHistoryItem: React.FC<{ item: FeedSubmission, farmer?: {name: string, code: string}, isProcessing?: boolean, onEdit?: () => void, onDelete?: () => void }> = ({ item, farmer, isProcessing, onEdit, onDelete }) => {
  const { t } = useI18n();
  const { getIcon } = useIcons();
  const FeedIcon = getIcon('feed');
  const processingState = isProcessing || item.isProcessing;

  return (
    <HistoryItemWrapper icon={FeedIcon} title={t('farmerDetails.historyItem.feedSale')} timestamp={item.timestamp} updatedAt={item.updatedAt} farmer={farmer} isProcessing={processingState} onEdit={onEdit} onDelete={onDelete} audioNote={item.audioNote}>
        <DetailRow label={item.product.name} value={`₹${(item.totalCost || 0).toFixed(2)}`} />
        <DetailRow label={t('farmerDetails.historyItem.quantity')} value={item.quantity} />
    </HistoryItemWrapper>
  );
};

export const QualityHistoryItem: React.FC<{ item: QualitySubmission, farmer?: {name: string, code: string}, isProcessing?: boolean, onEdit?: () => void, onDelete?: () => void }> = ({ item, farmer, isProcessing, onEdit, onDelete }) => {
  const { t } = useI18n();
  const { getIcon } = useIcons();
  const QualityIcon = getIcon('quality');
  const processingState = isProcessing || item.isProcessing;

  return (
    <HistoryItemWrapper icon={QualityIcon} title={t('farmerDetails.historyItem.qualityCheck')} timestamp={item.timestamp} updatedAt={item.updatedAt} farmer={farmer} isProcessing={processingState} onEdit={onEdit} onDelete={onDelete} audioNote={item.audioNote}>
        {item.fat && <DetailRow label={t('qualityCheckForm.fatLabel')} value={item.fat} />}
        {item.snf && <DetailRow label={t('qualityCheckForm.snfLabel')} value={item.snf} />}
        {item.density && <DetailRow label={t('qualityCheckForm.densityLabel')} value={item.density} />}
        {item.water && <DetailRow label={t('qualityCheckForm.waterLabel')} value={item.water} />}
        {!item.fat && !item.snf && !item.density && !item.water && (
            <p className="text-gray-500">{t('farmerDetails.historyItem.photoRecord')}</p>
        )}
    </HistoryItemWrapper>
  );
};
