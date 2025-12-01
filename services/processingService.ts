
import type { MilkProcessingPayload, QualityProcessingPayload, NewMilkSubmission, NewQualitySubmission } from '../types';
import { peekFirstJobFromQueue, removeFirstJobFromQueue, updateFirstJobInQueue, addMilkCollection, addQualityCheck, addSubmissionToOutbox, addLocationCandidate, clearLocationCandidates, generateUUID } from './storageService';
import { readWeightFromImage, readQualityCheckFromImage } from './geminiService';
import { updateFarmer, attemptAutoSync } from './apiService';

let isProcessing = false;

/**
 * Kicks off the queue processing. Debounced to prevent rapid firing.
 */
export function startProcessing() {
  // Ensure we don't crash if called before environment is fully ready
  setTimeout(() => {
    try {
        processQueue();
    } catch (e) {
        console.warn("Queue processing startup error (safe to ignore):", e);
    }
  }, 100);
}

/**
 * Processes one job from the queue at a time using a safe Peek -> Process -> Remove pattern.
 */
async function processQueue() {
  if (isProcessing) return;

  const job = peekFirstJobFromQueue();
  if (!job) {
    // Queue is empty. Reschedule check in 2 seconds to keep the loop alive.
    setTimeout(processQueue, 2000);
    return;
  }

  isProcessing = true;

  try {
    let success = false;
    switch (job.type) {
      case 'milk':
        success = await handleMilkJob(job.payload);
        break;
      case 'quality':
        success = await handleQualityJob(job.payload);
        break;
    }

    if (success) {
        removeFirstJobFromQueue();
    } else {
        // Retry Logic
        const retryCount = (job.retryCount || 0) + 1;
        if (retryCount > 3) {
            console.error(`Job ${job.payload.jobId} failed 3 times. Removing to unblock queue.`);
            removeFirstJobFromQueue(); // Give up after 3 tries
        } else {
            console.warn(`Job ${job.payload.jobId} failed. Retrying (${retryCount}/3)...`);
            updateFirstJobInQueue({ ...job, retryCount });
            // Add a small delay before next attempt to let transient errors settle
            await new Promise(r => setTimeout(r, 2000));
        }
    }

  } catch (error) {
    console.error(`Processing job ${job.payload.jobId} failed fatally:`, error);
    const retryCount = (job.retryCount || 0) + 1;
    if (retryCount > 3) {
        removeFirstJobFromQueue();
    } else {
        updateFirstJobInQueue({ ...job, retryCount });
    }
  } finally {
    isProcessing = false;
    startProcessing(); // Schedule next check immediately
  }
}

/**
 * Handles the logic for a single milk submission job.
 * Returns true if submission was saved (even if some steps like AI failed).
 */
async function handleMilkJob(payload: MilkProcessingPayload): Promise<boolean> {
  const { farmer, driverId, shift, rawImages, audioNote, manualWeight, prompt, timestamp } = payload;

  // 1. Auto-Geotagging (Best Effort)
  try {
      if (payload.location && (!payload.farmer.lat || !payload.farmer.lng)) {
          const candidates = addLocationCandidate(payload.farmer.id, payload.location);
          if (candidates.length >= 10) {
              const last10 = candidates.slice(-10);
              const avgLat = last10.reduce((sum, p) => sum + p.lat, 0) / 10;
              const avgLng = last10.reduce((sum, p) => sum + p.lng, 0) / 10;
              const THRESHOLD = 0.0005;
              const isConsistent = last10.every(p => Math.abs(p.lat - avgLat) < THRESHOLD && Math.abs(p.lng - avgLng) < THRESHOLD);

              if (isConsistent) {
                  await updateFarmer(payload.farmer.id, { lat: avgLat, lng: avgLng });
                  clearLocationCandidates(payload.farmer.id);
              }
          }
      }
  } catch (e) {
      console.warn("Auto-geotagging failed (non-fatal):", e);
  }

  // 2. AI Weight Extraction (Best Effort)
  let finalWeight = manualWeight;

  // Only run AI if:
  // a) We don't have a manual weight (or it's '0')
  // b) We actually have images (images might be dropped if storage was full)
  const hasImages = rawImages && rawImages.length > 0;

  if ((!finalWeight || finalWeight === '0') && hasImages) {
      const processedImages: string[] = rawImages.map(img => img.base64);
      const imageWeights: number[] = [];

      for (const base64 of processedImages) {
         try {
            const weight1 = await readWeightFromImage(base64, prompt);
            if (weight1 !== null && weight1 > 0) {
                imageWeights.push(weight1);
            }
         } catch (e) {
             console.error("AI Fallback failed for image (non-fatal):", e);
         }
      }

      if (imageWeights.length > 0) {
        finalWeight = imageWeights.reduce((a, b) => a + b, 0).toFixed(2);
      }
  }

  // 3. Save Submission (Critical Step)
  try {
      const submissionId = payload.uid || generateUUID();

      const submission: NewMilkSubmission = {
        uid: submissionId,
        farmerId: farmer.id,
        driverId,
        shift,
        weight: finalWeight || '0',
        images: hasImages ? rawImages.map(img => img.base64) : [],
        audioNote,
        createdAt: timestamp,
      };

      // UPDATE Local Storage with AI-detected weight
      addMilkCollection(submission);

      // Add to Outbox for Sync
      addSubmissionToOutbox({ type: 'milk', payload: submission });

      // Attempt Sync (Non-blocking)
      attemptAutoSync();

      return true; // Success
  } catch (e) {
      console.error("Failed to save milk submission to storage:", e);
      return false;
  }
}

/**
 * Handles the logic for a single quality check job.
 * Returns true if submission was saved.
 */
async function handleQualityJob(payload: QualityProcessingPayload): Promise<boolean> {
    const { farmer, driverId, shift, rawImages, audioNote, manualValues, prompt, timestamp } = payload;

    const hasImages = rawImages && rawImages.length > 0;
    const processedImages: string[] = hasImages ? rawImages.map(img => img.base64) : [];

    // 1. AI Extraction (Best Effort)
    const hasAllValues = manualValues.fat && manualValues.snf && manualValues.density && manualValues.water;
    const aiResults: { fat: string; snf: string; density: string; water: string; }[] = [];

    if (!hasAllValues && hasImages) {
        for (const base64 of processedImages) {
            try {
                const result = await readQualityCheckFromImage(base64, prompt);
                if (result) {
                    aiResults.push(result);
                }
            } catch (e) {
                 console.error("AI Fallback failed for quality (non-fatal):", e);
            }
        }
    }

    const aggregatedAiResult = { fat: '', snf: '', density: '', water: '' };
    for (const result of aiResults) {
        if (!aggregatedAiResult.fat && result.fat) aggregatedAiResult.fat = result.fat;
        if (!aggregatedAiResult.snf && result.snf) aggregatedAiResult.snf = result.snf;
        if (!aggregatedAiResult.density && result.density) aggregatedAiResult.density = result.density;
        if (!aggregatedAiResult.water && result.water) aggregatedAiResult.water = result.water;
    }

    const finalValues = {
        fat: manualValues.fat || aggregatedAiResult.fat,
        snf: manualValues.snf || aggregatedAiResult.snf,
        density: manualValues.density || aggregatedAiResult.density, // Changed from acidity
        water: manualValues.water || aggregatedAiResult.water,
    };

    // 2. Save Submission (Critical Step)
    try {
        const submissionId = payload.uid || generateUUID();

        const submission: NewQualitySubmission = {
            uid: submissionId,
            farmerId: farmer.id,
            driverId,
            ...finalValues,
            images: processedImages,
            audioNote,
            createdAt: timestamp,
        };

        // UPDATE Local Storage
        addQualityCheck(submission);

        // Add to Outbox
        addSubmissionToOutbox({ type: 'quality', payload: submission });

        // Attempt Sync
        attemptAutoSync();

        return true;
    } catch (e) {
        console.error("Failed to save quality submission to storage:", e);
        return false;
    }
}
