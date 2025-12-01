
import { SUPABASE_ANON_KEY, SUPABASE_EDGE_FUNCTION_URL } from '../supabaseConfig';

// Backend Edge Function Call (Secure Mode)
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
            throw new Error(errorData.error || 'Backend function unavailable');
        }
        return response.json();
    } catch (error: any) {
        console.error("AI Service Error:", error);
        return null;
    }
};

export async function readWeightFromImage(base64Image: string, prompt: string): Promise<number | null> {
  try {
    // Call the secure backend
    const result = await callEdgeFunction({
        action: 'analyzeImage',
        type: 'weight',
        image: base64Image,
        prompt: prompt
    });

    if (result && typeof result.weight === 'number') {
        return result.weight;
    }
    return null;

  } catch (error) {
    console.error("AI Service Error (Weight):", error);
    return null;
  }
}

export async function readQualityCheckFromImage(base64Image: string, prompt: string): Promise<{ fat: string; snf: string; density: string; water: string; }> {
  try {
    const result = await callEdgeFunction({
        action: 'analyzeImage',
        type: 'quality',
        image: base64Image,
        prompt: prompt
    });

    if (!result) return { fat: '', snf: '', density: '', water: '' };

    return {
        fat: result.fat ? String(result.fat) : '',
        snf: result.snf ? String(result.snf) : '',
        density: result.density ? String(result.density) : '',
        water: result.water ? String(result.water) : '',
    };
  } catch (error) {
    console.error("AI Service Error (Quality):", error);
    return { fat: '', snf: '', density: '', water: '' };
  }
}
