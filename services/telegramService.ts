
import type { TelegramSettings } from '../types';
import { SUPABASE_ANON_KEY, SUPABASE_EDGE_FUNCTION_URL } from '../supabaseConfig';

const callEdgeFunction = async (body: object) => {
    try {
        const response = await fetch(SUPABASE_EDGE_FUNCTION_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: response.statusText }));
            throw new Error(errorData.error || 'Telegram function call failed');
        }
        return response.json();
    } catch (error: any) {
        console.error(`Failed to call Edge Function at ${SUPABASE_EDGE_FUNCTION_URL}`, error);
        // Enhance error message for common fetch failures
        if (error.message === 'Failed to fetch') {
             throw new Error('Network error: Could not connect to Supabase Edge Function. Please check your internet connection or CORS configuration, or ensure the function is deployed.');
        }
        throw error;
    }
};


export const sendTelegramPhoto = async (settings: TelegramSettings, caption: string, photoBase64: string): Promise<void> => {
  if (!settings || !settings.botToken || !settings.chatId) {
    console.warn('Telegram settings are not configured.');
    return;
  }
  await callEdgeFunction({
      action: 'sendPhoto',
      botToken: settings.botToken,
      chatId: settings.chatId,
      caption: caption,
      photoBase64: photoBase64,
  });
};

export const sendTelegramAudio = async (settings: TelegramSettings, caption: string, audioBase64: string): Promise<void> => {
  if (!settings || !settings.botToken || !settings.chatId) {
    console.warn('Telegram settings are not configured.');
    return;
  }
   await callEdgeFunction({
      action: 'sendAudio',
      botToken: settings.botToken,
      chatId: settings.chatId,
      caption: caption,
      audioBase64: audioBase64,
  });
};

export const sendTelegramMessage = async (settings: TelegramSettings, text: string): Promise<void> => {
    if (!settings || !settings.botToken || !settings.chatId) {
        throw new Error('Telegram settings are not configured.');
    }
    await callEdgeFunction({
        action: 'sendMessage',
        botToken: settings.botToken,
        chatId: settings.chatId,
        text: text,
    });
};

/**
 * Fetches the latest updates for a given bot to find a chat ID.
 */
export const getUpdates = async (botToken: string): Promise<any[]> => {
    // Adding a timeout to clear old updates that might have been processed.
    const data = await callEdgeFunction({
        action: 'getUpdates',
        botToken: botToken,
    });
    return data.result || [];
};
