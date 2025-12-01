
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

declare const Deno: any;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { action, ...payload } = await req.json();

    // Route based on action to avoid "Bot Token required" errors for AI calls
    if (action === 'analyzeImage') {
        return await handleAnalyzeImage(payload);
    } else if (['sendMessage', 'sendPhoto', 'sendAudio', 'getUpdates'].includes(action)) {
        return await handleTelegram(action, payload);
    } else {
        throw new Error(`Unknown action: ${action}`);
    }

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }
});

/**
 * GEMINI VISION HANDLER
 * Uses Google's Gemini 2.5 Flash model for fast, cost-effective image analysis.
 */
async function handleAnalyzeImage({ image, prompt, type }) {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set in Edge Function secrets.');

  // Gemini 2.5 Flash is the current standard for high-speed, low-cost vision
  const model = 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const requestBody = {
    contents: [{
      parts: [
        { text: prompt },
        {
          inline_data: {
            mime_type: 'image/jpeg',
            data: image // Expecting base64 string
          }
        }
      ]
    }],
    generationConfig: {
      // Force JSON response for easier parsing
      response_mime_type: "application/json",
      temperature: 0.4
    }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API Error: ${errorText}`);
  }

  const data = await response.json();
  const textResult = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!textResult) {
    throw new Error('Gemini returned no text. Image may be unclear.');
  }

  // Parse JSON result safely
  let jsonResult;
  try {
      jsonResult = JSON.parse(textResult);
  } catch (e) {
      // Fallback cleanup if model adds markdown blocks despite response_mime_type
      const clean = textResult.replace(/```json/g, '').replace(/```/g, '').trim();
      jsonResult = JSON.parse(clean);
  }

  return new Response(JSON.stringify(jsonResult), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

/**
 * TELEGRAM BOT HANDLER
 */
async function handleTelegram(action, payload) {
    const { botToken, chatId, text, caption, photoBase64, audioBase64 } = payload;
    const TELEGRAM_API = `https://api.telegram.org/bot${botToken}`;

    if (!botToken) throw new Error("Bot Token is required for Telegram actions.");

    let url = '';
    let body: any = { chat_id: chatId };

    if (action === 'sendMessage') {
        url = `${TELEGRAM_API}/sendMessage`;
        body.text = text;
        body.parse_mode = 'HTML';
    } else if (action === 'sendPhoto') {
        url = `${TELEGRAM_API}/sendPhoto`;
        const blob = base64ToBlob(photoBase64, 'image/jpeg');
        const formData = new FormData();
        formData.append('chat_id', chatId);
        formData.append('caption', caption || '');
        formData.append('photo', blob, 'photo.jpg');

        const res = await fetch(url, { method: 'POST', body: formData });
        const data = await res.json();
        return new Response(JSON.stringify(data), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    } else if (action === 'sendAudio') {
        url = `${TELEGRAM_API}/sendVoice`;
        const blob = base64ToBlob(audioBase64, 'audio/webm');
        const formData = new FormData();
        formData.append('chat_id', chatId);
        formData.append('caption', caption || '');
        formData.append('voice', blob, 'note.webm');

        const res = await fetch(url, { method: 'POST', body: formData });
        const data = await res.json();
        return new Response(JSON.stringify(data), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    } else if (action === 'getUpdates') {
        url = `${TELEGRAM_API}/getUpdates`;
        const res = await fetch(url);
        const data = await res.json();
        return new Response(JSON.stringify(data), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });

    const data = await response.json();
    return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
}

function base64ToBlob(base64, mime) {
  const byteCharacters = atob(base64);
  const byteArrays = [];
  for (let offset = 0; offset < byteCharacters.length; offset += 512) {
    const slice = byteCharacters.slice(offset, offset + 512);
    const byteNumbers = new Array(slice.length);
    for (let i = 0; i < slice.length; i++) {
      byteNumbers[i] = slice.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    byteArrays.push(byteArray);
  }
  return new Blob(byteArrays, { type: mime });
}
