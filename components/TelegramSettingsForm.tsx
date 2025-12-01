import React, { useState, useEffect, useRef } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { fetchTelegramSettings, updateTelegramSettings } from '../services/apiService';
import { sendTelegramMessage, getUpdates } from '../services/telegramService';
import { InformationCircleIcon, SpinnerIcon } from './icons/Icons';

const TelegramSettingsForm: React.FC = () => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const [botToken, setBotToken] = useState('');
    const [chatId, setChatId] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isTesting, setIsTesting] = useState(false);
    const [isFinding, setIsFinding] = useState(false);
    const isMounted = useRef(true);

    useEffect(() => {
        return () => { isMounted.current = false; };
    }, []);

    useEffect(() => {
        const loadSettings = async () => {
            const settings = await fetchTelegramSettings();
            if (isMounted.current && settings) {
                setBotToken(settings.botToken || '');
                setChatId(settings.chatId || '');
            }
        };
        loadSettings();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateTelegramSettings({ botToken, chatId });
            addToast(t('toasts.telegramSettingsSaved'), 'success');
        } catch (error) {
            addToast('Failed to save settings.', 'error');
        } finally {
            if (isMounted.current) setIsSaving(false);
        }
    };

    const handleFindChatId = async () => {
        if (!botToken) {
            addToast(t('toasts.telegramEnterTokenFirst'), 'error');
            return;
        }
        setIsFinding(true);
        addToast(t('toasts.telegramFindingChatId'), 'info', 20000); // Show for 20 seconds

        let lastUpdateId = 0;
        try {
            // This initial call "clears the queue" by getting the ID of the last message sent.
            const initialUpdates = await getUpdates(botToken);
            if (initialUpdates.length > 0) {
                lastUpdateId = initialUpdates[0].update_id;
            }
        } catch (e) {
            console.warn("Initial getUpdates call failed (clearing queue):", e);
            const message = e instanceof Error ? e.message : String(e);
            // Abort if we have a critical network error immediately to avoid polling errors
            if (message.includes('Network error') || message.includes('Supabase Edge Function')) {
                if (isMounted.current) setIsFinding(false);
                addToast(`${t('toasts.telegramChatIdError')}: ${message}`, 'error');
                return;
            }
        }

        const pollDuration = 20000; // 20 seconds
        const pollInterval = 2000;  // every 2 seconds
        const startTime = Date.now();

        const pollForUpdate = async () => {
            if (!isMounted.current) return;

            if (Date.now() - startTime > pollDuration) {
                addToast(t('toasts.telegramChatIdNotFound'), 'error');
                setIsFinding(false);
                return;
            }

            try {
                const updates = await getUpdates(botToken);
                const latestUpdate = updates[0];

                if (latestUpdate && latestUpdate.update_id > lastUpdateId) {
                    let foundChatId = null;
                    if (latestUpdate.message?.chat?.id) {
                        foundChatId = latestUpdate.message.chat.id;
                    } else if (latestUpdate.channel_post?.chat?.id) {
                        foundChatId = latestUpdate.channel_post.chat.id;
                    }

                    if (foundChatId) {
                        setChatId(String(foundChatId));
                        addToast(t('toasts.telegramChatIdFound'), 'success');
                        setIsFinding(false);
                        return; // Stop polling
                    }
                }

                // Schedule next poll if still finding and component is mounted
                if (isMounted.current) {
                     setTimeout(pollForUpdate, pollInterval);
                }

            } catch (e) {
                console.error("Polling for Telegram updates failed:", e);
                if (isMounted.current) setIsFinding(false); // Stop polling on error
                const errorMessage = e instanceof Error ? e.message : 'Unknown error';
                addToast(`${t('toasts.telegramChatIdError')}: ${errorMessage}`, 'error');
            }
        };

        // Start the first poll
        setTimeout(pollForUpdate, pollInterval);
    };


    const handleTest = async () => {
        setIsTesting(true);
        try {
            // Save settings first to ensure we test the latest input
            await updateTelegramSettings({ botToken, chatId });
            const settingsToTest = { botToken, chatId };
            await sendTelegramMessage(settingsToTest, `✅ Shivansh Dairy App: Telegram connection test successful!\nTimestamp: ${new Date().toLocaleString()}`);
            addToast(t('toasts.telegramTestSuccess'), 'success');
        } catch (e) {
            console.error("Telegram test failed:", e);
            const errorMessage = e instanceof Error ? e.message : 'Unknown error';
            addToast(`${t('toasts.telegramTestError')} (${errorMessage})`, 'error');
        } finally {
            if (isMounted.current) setIsTesting(false);
        }
    };

    const isBusy = isSaving || isTesting || isFinding;

    return (
        <div className="space-y-6 bg-white p-6 rounded-lg shadow-sm">
            <div>
                <h3 className="text-lg font-medium leading-6 text-gray-900">{t('telegramSettings.title')}</h3>
                <p className="mt-1 text-sm text-gray-500">{t('telegramSettings.description')}</p>
            </div>

            <div className="space-y-4">
                <div>
                    <label htmlFor="botToken" className="block text-sm font-medium text-gray-700">{t('telegramSettings.botTokenLabel')}</label>
                    <input
                        type="text"
                        id="botToken"
                        value={botToken}
                        onChange={(e) => setBotToken(e.target.value)}
                        className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm"
                        placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                    />
                </div>
                <div>
                    <label htmlFor="chatId" className="block text-sm font-medium text-gray-700">{t('telegramSettings.chatIdLabel')}</label>
                    <div className="mt-1 flex rounded-md shadow-sm">
                        <input
                            type="text"
                            id="chatId"
                            value={chatId}
                            onChange={(e) => setChatId(e.target.value)}
                            className="block w-full flex-1 rounded-none rounded-l-md border-gray-300 p-2 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                            placeholder="-1001234567890"
                        />
                        <button
                            type="button"
                            onClick={handleFindChatId}
                            disabled={!botToken || isBusy}
                            className="relative -ml-px inline-flex items-center space-x-2 rounded-r-md border border-gray-300 bg-gray-50 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-gray-200 disabled:cursor-not-allowed"
                        >
                           {isFinding ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : null}
                           <span>{t('adminPanel.buttons.findId')}</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
                <div className="flex">
                    <div className="flex-shrink-0">
                        <InformationCircleIcon className="h-5 w-5 text-blue-400" aria-hidden="true" />
                    </div>
                    <div className="ml-3">
                        <h3 className="text-sm font-medium text-blue-800">{t('telegramSettings.instructionsTitle')}</h3>
                        <div className="mt-2 text-sm text-blue-700">
                            <ul className="list-decimal space-y-1 pl-5">
                                <li dangerouslySetInnerHTML={{ __html: t('telegramSettings.instructionsStep1') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('telegramSettings.instructionsStep2') }}></li>
                                <li>{t('telegramSettings.instructionsStep3')}</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex justify-end items-center pt-2 space-x-3">
                <button
                    onClick={handleTest}
                    disabled={isBusy || !botToken || !chatId}
                    className="px-4 py-2 bg-gray-600 text-white rounded-md shadow-sm hover:bg-gray-700 disabled:bg-gray-400 flex items-center"
                >
                    {isTesting && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin" />}
                    {t('adminPanel.buttons.testConnection')}
                </button>
                <button
                    onClick={handleSave}
                    disabled={isBusy || !botToken || !chatId}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md shadow-sm hover:bg-blue-700 disabled:bg-blue-300 flex items-center"
                >
                    {isSaving && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin" />}
                    {t('adminPanel.buttons.save')}
                </button>
            </div>
        </div>
    );
};

export default TelegramSettingsForm;