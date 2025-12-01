
import React, { useState, useRef } from 'react';
import { MicrophoneIcon, StopIcon, TrashIcon } from './icons/Icons';
import { useI18n } from '../hooks/useI18n';

interface AudioRecorderProps {
  onRecordingComplete: (audioBase64: string | null) => void;
}

type RecordingStatus = 'idle' | 'recording' | 'recorded' | 'error';

const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(blob);
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = (error) => reject(error);
  });
};

const AudioRecorder: React.FC<AudioRecorderProps> = ({ onRecordingComplete }) => {
  const { t } = useI18n();
  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [audioURL, setAudioURL] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const handleStartRecording = async () => {
    setStatus('recording');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(audioBlob);
        setAudioURL(audioUrl);
        setStatus('recorded');

        const base64 = await blobToBase64(audioBlob);
        onRecordingComplete(base64);

        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
    } catch (err) {
      console.error('Error accessing microphone:', err);
      setStatus('error');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleDeleteRecording = () => {
    setAudioURL(null);
    setStatus('idle');
    onRecordingComplete(null);
    audioChunksRef.current = [];
  };

  return (
    <div className="border-t pt-4">
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {t('audioRecorder.addAudioNote')} <span className="text-gray-500 font-normal">{t('common.optional')}</span>
      </label>
      {status === 'idle' && (
        <button
          type="button"
          onClick={handleStartRecording}
          className="w-full flex items-center justify-center space-x-2 px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <MicrophoneIcon className="h-5 w-5 text-gray-500" />
          <span>{t('audioRecorder.startRecording')}</span>
        </button>
      )}
      {status === 'recording' && (
        <button
          type="button"
          onClick={handleStopRecording}
          className="w-full flex items-center justify-center space-x-2 px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700"
        >
          <StopIcon className="h-5 w-5" />
          <span>{t('audioRecorder.stopRecording')}</span>
        </button>
      )}
      {status === 'recorded' && audioURL && (
        <div className="flex items-center space-x-2">
          <audio src={audioURL} controls className="w-full h-10" />
          <button
            type="button"
            onClick={handleDeleteRecording}
            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-100 rounded-full"
            title={t('audioRecorder.deleteRecording')}
          >
            <TrashIcon className="h-6 w-6" />
          </button>
        </div>
      )}
      {status === 'error' && (
        <p className="text-sm text-red-600">{t('common.error.microphoneAccess')}</p>
      )}
    </div>
  );
};

export default AudioRecorder;
