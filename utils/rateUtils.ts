
import type { MilkRates, RateSlab } from '../types';

/**
 * Helper to perform safe floating point math for currency.
 * Rounds to 2 decimal places properly.
 */
const preciseRound = (num: number): number => {
    return Math.round((num + Number.EPSILON) * 100) / 100;
};

/**
 * Calculates the price per liter of milk using various methods including Progressive Slab Logic.
 * Uses integer math internally where possible to ensure precision.
 */
export const calculateMilkPrice = (
    fatInput: number,
    snfInput: number,
    rates: MilkRates,
    cattleType: 'Cow' | 'Buffalo',
    clrInput: number = 0 // Optional CLR input for CLR-based calculation
): number => {

    // --- Method 6: Liter Only (Fixed price per volume) ---
    if (rates.calculationMethod === 'LiterOnly') {
        return preciseRound(rates.literOnlyRate);
    }

    // --- Method 5: CLR Only (Density based) ---
    if (rates.calculationMethod === 'ClrOnly') {
        return preciseRound(clrInput * rates.clrOnlyRate);
    }

    // --- Method 2: FAT Only ---
    if (rates.calculationMethod === 'FatOnly') {
        return preciseRound(fatInput * rates.fatOnlyRate);
    }

    // --- Method 3: Fixed FAT + SNF ---
    if (rates.calculationMethod === 'FixedFatSnf') {
        const val = rates.fixedBasePrice + (fatInput * rates.fixedFatRate) + (snfInput * rates.fixedSnfRate);
        return preciseRound(val);
    }

    // --- Method 4: Total Solids ---
    if (rates.calculationMethod === 'TotalSolids') {
        return preciseRound((fatInput + snfInput) * rates.tsRate);
    }

    // --- Method 1: Standard Slab (Progressive/Tiered) - DEFAULT ---

    // 1. Get Standards
    const stdPrice = cattleType === 'Cow' ? rates.cowPrice : rates.buffaloPrice;
    const stdFat = cattleType === 'Cow' ? rates.cowFatStd : rates.buffaloFatStd;
    const stdSnf = cattleType === 'Cow' ? rates.cowSnfStd : rates.buffaloSnfStd;

    // 2. Cap Inputs
    const snf = Math.min(snfInput, rates.snfMaxCap);
    const fat = fatInput;

    // Helper: Calculate Adjustment for a metric (Fat or SNF)
    const calculateAdjustment = (actual: number, standard: number, posSlabs: RateSlab[], negSlabs: RateSlab[]): number => {
        const diff = actual - standard;
        // Floating point epsilon check for "near zero"
        if (Math.abs(diff) < 0.001) return 0;

        let totalAdj = 0;

        if (diff > 0) {
            // --- INCREMENT (Bonus) ---
            const sortedSlabs = [...posSlabs].sort((a, b) => a.cutoff - b.cutoff);

            let currentLevel = standard;
            let remaining = diff;

            for (const slab of sortedSlabs) {
                if (remaining <= 0.001) break;

                // Slab range is (currentLevel -> slab.cutoff)
                const rangeSize = slab.cutoff - currentLevel;

                if (rangeSize <= 0) continue;

                const step = Math.min(remaining, rangeSize);

                // Calculate points: 1 point = 0.1 unit
                // Using precise multiplication to avoid 0.300000004 issues
                const points = Math.round(step * 10);
                totalAdj += points * slab.rate;

                remaining -= step;
                currentLevel = slab.cutoff;
            }

            // Overflow handling
            if (remaining > 0.001 && sortedSlabs.length > 0) {
                const lastRate = sortedSlabs[sortedSlabs.length - 1].rate;
                const points = Math.round(remaining * 10);
                totalAdj += points * lastRate;
            }

        } else {
            // --- DECREMENT (Deduction) ---
            const sortedSlabs = [...negSlabs].sort((a, b) => b.cutoff - a.cutoff);

            let currentLevel = standard;
            let remainingDrop = Math.abs(diff);

            for (const slab of sortedSlabs) {
                if (remainingDrop <= 0.001) break;

                const rangeSize = currentLevel - slab.cutoff;

                if (rangeSize <= 0) continue;

                const step = Math.min(remainingDrop, rangeSize);

                const points = Math.round(step * 10);
                totalAdj -= points * slab.rate; // Subtract!

                remainingDrop -= step;
                currentLevel = slab.cutoff;
            }

            if (remainingDrop > 0.001 && sortedSlabs.length > 0) {
                const lastRate = sortedSlabs[sortedSlabs.length - 1].rate;
                const points = Math.round(remainingDrop * 10);
                totalAdj -= points * lastRate;
            }
        }

        return totalAdj;
    };

    const fatAdj = calculateAdjustment(fat, stdFat, rates.fatSlabsPositive, rates.fatSlabsNegative);
    const snfAdj = calculateAdjustment(snf, stdSnf, rates.snfSlabsPositive, rates.snfSlabsNegative);

    const finalPrice = stdPrice + fatAdj + snfAdj;
    return Math.max(0, preciseRound(finalPrice));
};
