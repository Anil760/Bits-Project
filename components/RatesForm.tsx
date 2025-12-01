
import React, { useState, useEffect } from 'react';
import type { MilkRates, RateSlab, RateCalculationMethod } from '../types';
import { useI18n } from '../hooks/useI18n';
import { SpinnerIcon, BeakerIcon, ListIcon, PlusIcon, TrashIcon } from './icons/Icons';
import RateChart from './RateChart';
import { calculateMilkPrice } from '../utils/rateUtils';

interface RatesFormProps {
  rates: MilkRates;
  onSave: (rates: MilkRates) => Promise<void>;
}

const SlabEditor: React.FC<{
    title: string;
    slabs: RateSlab[];
    onChange: (slabs: RateSlab[]) => void;
    baseStandard: number;
    mode: 'pos' | 'neg';
}> = ({ title, slabs, onChange, baseStandard, mode }) => {

    // Sort slabs for display
    const sortedSlabs = [...slabs].sort((a, b) => mode === 'pos' ? a.cutoff - b.cutoff : b.cutoff - a.cutoff);

    const addSlab = () => {
        // Suggest a next logical step
        let nextCutoff = 0;
        if (sortedSlabs.length > 0) {
            const last = sortedSlabs[sortedSlabs.length - 1].cutoff;
            nextCutoff = mode === 'pos' ? (last + 1.0) : (last - 1.0);
        } else {
            nextCutoff = mode === 'pos' ? (baseStandard + 0.5) : (baseStandard - 0.5);
        }
        // Keep it positive
        nextCutoff = Math.max(0, parseFloat(nextCutoff.toFixed(1)));

        onChange([...slabs, { cutoff: nextCutoff, rate: 0.0 }]);
    };

    const removeSlab = (index: number) => {
        const newSlabs = [...sortedSlabs];
        newSlabs.splice(index, 1);
        onChange(newSlabs);
    };

    const updateSlab = (index: number, field: keyof RateSlab, value: string) => {
        const newSlabs = [...sortedSlabs];
        const val = parseFloat(value);
        newSlabs[index] = { ...newSlabs[index], [field]: isNaN(val) ? 0 : val };
        onChange(newSlabs);
    };

    return (
        <div className="bg-white border border-gray-200 rounded-lg p-3">
            <div className="flex justify-between items-center mb-2">
                <h5 className={`text-xs font-bold uppercase ${mode === 'pos' ? 'text-green-700' : 'text-red-700'}`}>{title}</h5>
                <button type="button" onClick={addSlab} className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-2 py-1 rounded flex items-center">
                    <PlusIcon className="h-3 w-3 mr-1" /> Add Step
                </button>
            </div>
            {sortedSlabs.length === 0 ? (
                <p className="text-xs text-gray-400 italic">No specific steps defined.</p>
            ) : (
                <div className="space-y-2">
                    {sortedSlabs.map((slab, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-sm">
                            <span className="text-gray-500 text-xs w-8">{mode === 'pos' ? 'Up to' : 'Down to'}</span>
                            <input
                                type="number"
                                step="0.1"
                                value={slab.cutoff}
                                onChange={(e) => updateSlab(idx, 'cutoff', e.target.value)}
                                className="w-16 p-1 border rounded text-center font-mono"
                            />
                            <span className="text-gray-400">| Rate:</span>
                            <input
                                type="number"
                                step="0.01"
                                value={slab.rate}
                                onChange={(e) => updateSlab(idx, 'rate', e.target.value)}
                                className="w-16 p-1 border rounded text-center font-mono"
                            />
                            <button type="button" onClick={() => removeSlab(idx)} className="text-red-400 hover:text-red-600">
                                <TrashIcon className="h-4 w-4" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const RatesForm: React.FC<RatesFormProps> = ({ rates, onSave }) => {
  const { t } = useI18n();

  // Method State
  const [method, setMethod] = useState<RateCalculationMethod>('StandardSlab');

  // Standard Rates (Slab)
  const [cowPrice, setCowPrice] = useState('');
  const [cowFatStd, setCowFatStd] = useState('3.5');
  const [cowSnfStd, setCowSnfStd] = useState('8.5');
  const [buffaloPrice, setBuffaloPrice] = useState('');
  const [buffaloFatStd, setBuffaloFatStd] = useState('6.0');
  const [buffaloSnfStd, setBuffaloSnfStd] = useState('8.5');

  // Slabs
  const [fatSlabsPos, setFatSlabsPos] = useState<RateSlab[]>([]);
  const [fatSlabsNeg, setFatSlabsNeg] = useState<RateSlab[]>([]);
  const [snfSlabsPos, setSnfSlabsPos] = useState<RateSlab[]>([]);
  const [snfSlabsNeg, setSnfSlabsNeg] = useState<RateSlab[]>([]);
  const [snfMaxCap, setSnfMaxCap] = useState('99.9');

  // New Methods State
  const [fatOnlyRate, setFatOnlyRate] = useState('');

  const [fixedBasePrice, setFixedBasePrice] = useState('');
  const [fixedFatRate, setFixedFatRate] = useState('');
  const [fixedSnfRate, setFixedSnfRate] = useState('');

  const [tsRate, setTsRate] = useState('');
  const [clrOnlyRate, setClrOnlyRate] = useState('');
  const [literOnlyRate, setLiterOnlyRate] = useState('');

  // Calculator State
  const [testType, setTestType] = useState<'Cow' | 'Buffalo'>('Cow');
  const [testFat, setTestFat] = useState('');
  const [testSnf, setTestSnf] = useState('');
  const [testClr, setTestClr] = useState(''); // Added for CLR testing
  const [testResult, setTestResult] = useState<number | null>(null);

  // Chart State
  const [showChart, setShowChart] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
      setMethod(rates.calculationMethod || 'StandardSlab');

      setCowPrice(rates.cowPrice?.toString() || '');
      setCowFatStd(rates.cowFatStd?.toString() || '3.5');
      setCowSnfStd(rates.cowSnfStd?.toString() || '8.5');

      setBuffaloPrice(rates.buffaloPrice?.toString() || '');
      setBuffaloFatStd(rates.buffaloFatStd?.toString() || '6.0');
      setBuffaloSnfStd(rates.buffaloSnfStd?.toString() || '8.5');

      setFatSlabsPos(rates.fatSlabsPositive || []);
      setFatSlabsNeg(rates.fatSlabsNegative || []);
      setSnfSlabsPos(rates.snfSlabsPositive || []);
      setSnfSlabsNeg(rates.snfSlabsNegative || []);

      setSnfMaxCap(rates.snfMaxCap?.toString() || '99.9');

      // New inputs
      setFatOnlyRate(rates.fatOnlyRate?.toString() || '');
      setFixedBasePrice(rates.fixedBasePrice?.toString() || '');
      setFixedFatRate(rates.fixedFatRate?.toString() || '');
      setFixedSnfRate(rates.fixedSnfRate?.toString() || '');
      setTsRate(rates.tsRate?.toString() || '');
      setClrOnlyRate(rates.clrOnlyRate?.toString() || '');
      setLiterOnlyRate(rates.literOnlyRate?.toString() || '');

  }, [rates]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);

    const payload: MilkRates = {
        calculationMethod: method,

        cowPrice: parseFloat(cowPrice) || 0,
        cowFatStd: parseFloat(cowFatStd) || 3.5,
        cowSnfStd: parseFloat(cowSnfStd) || 8.5,
        buffaloPrice: parseFloat(buffaloPrice) || 0,
        buffaloFatStd: parseFloat(buffaloFatStd) || 6.0,
        buffaloSnfStd: parseFloat(buffaloSnfStd) || 8.5,

        fatSlabsPositive: fatSlabsPos,
        fatSlabsNegative: fatSlabsNeg,
        snfSlabsPositive: snfSlabsPos,
        snfSlabsNegative: snfSlabsNeg,
        snfMaxCap: parseFloat(snfMaxCap) || 99.9,

        fatOnlyRate: parseFloat(fatOnlyRate) || 0,
        fixedBasePrice: parseFloat(fixedBasePrice) || 0,
        fixedFatRate: parseFloat(fixedFatRate) || 0,
        fixedSnfRate: parseFloat(fixedSnfRate) || 0,
        tsRate: parseFloat(tsRate) || 0,
        clrOnlyRate: parseFloat(clrOnlyRate) || 0,
        literOnlyRate: parseFloat(literOnlyRate) || 0,
    }

    try {
        await onSave(payload);
    } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
    } finally {
        setIsSaving(false);
    }
  };

  const runTestCalc = () => {
      const f = parseFloat(testFat);
      const s = parseFloat(testSnf);
      const c = parseFloat(testClr);

      // Basic validation based on method
      if (method !== 'LiterOnly' && method !== 'ClrOnly' && (isNaN(f) || isNaN(s))) {
          setTestResult(null);
          return;
      }
      if (method === 'ClrOnly' && isNaN(c)) {
          setTestResult(null);
          return;
      }

      // Build temp rate object from current state
      const tempRates: MilkRates = {
        calculationMethod: method,

        cowPrice: parseFloat(cowPrice) || 0,
        cowFatStd: parseFloat(cowFatStd) || 3.5,
        cowSnfStd: parseFloat(cowSnfStd) || 8.5,
        buffaloPrice: parseFloat(buffaloPrice) || 0,
        buffaloFatStd: parseFloat(buffaloFatStd) || 6.0,
        buffaloSnfStd: parseFloat(buffaloSnfStd) || 8.5,

        fatSlabsPositive: fatSlabsPos,
        fatSlabsNegative: fatSlabsNeg,
        snfSlabsPositive: snfSlabsPos,
        snfSlabsNegative: snfSlabsNeg,
        snfMaxCap: parseFloat(snfMaxCap) || 99.9,

        fatOnlyRate: parseFloat(fatOnlyRate) || 0,
        fixedBasePrice: parseFloat(fixedBasePrice) || 0,
        fixedFatRate: parseFloat(fixedFatRate) || 0,
        fixedSnfRate: parseFloat(fixedSnfRate) || 0,
        tsRate: parseFloat(tsRate) || 0,
        clrOnlyRate: parseFloat(clrOnlyRate) || 0,
        literOnlyRate: parseFloat(literOnlyRate) || 0,
      };

      const price = calculateMilkPrice(f, s, tempRates, testType, c);
      setTestResult(price);
  };

  return (
    <div className="space-y-6 pb-20">
        <form onSubmit={handleSubmit} className="bg-white p-4 sm:p-6 rounded-lg shadow-sm space-y-6">
           <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
               <div>
                   <h3 className="text-lg font-medium leading-6 text-gray-900">Rate Configuration</h3>
                   <p className="text-sm text-gray-500">Configure how milk price is calculated.</p>
               </div>
               {method !== 'LiterOnly' && (
                   <button
                        type="button"
                        onClick={() => setShowChart(true)}
                        className="w-full sm:w-auto flex items-center justify-center space-x-2 text-blue-600 hover:bg-blue-50 px-3 py-2 rounded-md text-sm font-medium border border-blue-200"
                   >
                       <ListIcon className="h-5 w-5" />
                       <span>View Rate Chart</span>
                   </button>
               )}
           </div>

           {/* Method Selector */}
           <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
               <label className="block text-sm font-bold text-blue-900 mb-2">Calculation Method</label>
               <select
                   value={method}
                   onChange={(e) => setMethod(e.target.value as RateCalculationMethod)}
                   className="block w-full p-2 border border-blue-300 rounded-md text-sm bg-white"
               >
                   <option value="StandardSlab">Standard Slab (Progressive/Tiered)</option>
                   <option value="FatOnly">FAT Only (Rate per Unit)</option>
                   <option value="FixedFatSnf">FAT + SNF + Base (Fixed Rates)</option>
                   <option value="TotalSolids">Total Solids (FAT + SNF)</option>
                   <option value="ClrOnly">CLR Only (Density Based)</option>
                   <option value="LiterOnly">Liter Only (Fixed Price)</option>
               </select>
               <p className="text-xs text-blue-600 mt-2">
                   {method === 'StandardSlab' && "Calculates based on Cow/Buffalo standard rates with progressive increment/deduction slabs."}
                   {method === 'FatOnly' && "Simple formula: Price = FAT% × Rate per Unit."}
                   {method === 'FixedFatSnf' && "Linear formula: Price = Base + (FAT × Rate) + (SNF × Rate)."}
                   {method === 'TotalSolids' && "Formula: Price = (FAT + SNF) × TS Rate."}
                   {method === 'ClrOnly' && "Formula: Price = CLR Reading × Rate per Unit."}
                   {method === 'LiterOnly' && "Fixed flat rate per liter, ignoring quality."}
               </p>
           </div>

           {/* CONDITIONAL RENDERING BASED ON METHOD */}

           {method === 'FatOnly' && (
               <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                   <h4 className="font-bold text-gray-800 mb-2">FAT Rate Configuration</h4>
                   <div>
                       <label className="block text-xs font-bold text-gray-500 uppercase">Rate per 1 FAT Unit (₹)</label>
                       <input
                           type="number" step="0.01"
                           value={fatOnlyRate}
                           onChange={e => setFatOnlyRate(e.target.value)}
                           className="mt-1 w-full p-2 border rounded-md text-lg font-mono"
                           placeholder="7.50"
                       />
                   </div>
               </div>
           )}

           {method === 'ClrOnly' && (
               <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                   <h4 className="font-bold text-gray-800 mb-2">CLR Rate Configuration</h4>
                   <div>
                       <label className="block text-xs font-bold text-gray-500 uppercase">Rate per 1 CLR Unit (₹)</label>
                       <input
                           type="number" step="0.01"
                           value={clrOnlyRate}
                           onChange={e => setClrOnlyRate(e.target.value)}
                           className="mt-1 w-full p-2 border rounded-md text-lg font-mono"
                           placeholder="1.20"
                       />
                       <p className="text-xs text-gray-500 mt-1">e.g. If CLR is 28 and Rate is 1.2, Price = 33.6</p>
                   </div>
               </div>
           )}

           {method === 'LiterOnly' && (
               <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                   <h4 className="font-bold text-gray-800 mb-2">Fixed Price Configuration</h4>
                   <div>
                       <label className="block text-xs font-bold text-gray-500 uppercase">Price per Liter (₹)</label>
                       <input
                           type="number" step="0.01"
                           value={literOnlyRate}
                           onChange={e => setLiterOnlyRate(e.target.value)}
                           className="mt-1 w-full p-2 border rounded-md text-lg font-mono"
                           placeholder="40.00"
                       />
                   </div>
               </div>
           )}

           {method === 'FixedFatSnf' && (
               <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-4">
                   <h4 className="font-bold text-gray-800">Fixed Rate Configuration</h4>
                   <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                       <div>
                           <label className="block text-xs font-bold text-gray-500 uppercase">Base Price (₹)</label>
                           <input type="number" step="0.01" value={fixedBasePrice} onChange={e => setFixedBasePrice(e.target.value)} className="mt-1 w-full p-2 border rounded-md" placeholder="0.00" />
                       </div>
                       <div>
                           <label className="block text-xs font-bold text-gray-500 uppercase">Rate per FAT</label>
                           <input type="number" step="0.01" value={fixedFatRate} onChange={e => setFixedFatRate(e.target.value)} className="mt-1 w-full p-2 border rounded-md" placeholder="8.00" />
                       </div>
                       <div>
                           <label className="block text-xs font-bold text-gray-500 uppercase">Rate per SNF</label>
                           <input type="number" step="0.01" value={fixedSnfRate} onChange={e => setFixedSnfRate(e.target.value)} className="mt-1 w-full p-2 border rounded-md" placeholder="5.00" />
                       </div>
                   </div>
               </div>
           )}

           {method === 'TotalSolids' && (
               <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                   <h4 className="font-bold text-gray-800 mb-2">Total Solids Configuration</h4>
                   <div>
                       <label className="block text-xs font-bold text-gray-500 uppercase">Rate per TS Unit (₹)</label>
                       <input
                           type="number" step="0.01"
                           value={tsRate}
                           onChange={e => setTsRate(e.target.value)}
                           className="mt-1 w-full p-2 border rounded-md text-lg font-mono"
                           placeholder="4.50"
                       />
                   </div>
               </div>
           )}

           {method === 'StandardSlab' && (
               <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {/* Cow Section */}
                    <div className="bg-orange-50 p-3 sm:p-4 rounded-lg border border-orange-100 space-y-3">
                        <h4 className="font-bold text-orange-800">Cow Standard</h4>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">Price (₹)</label>
                                <input type="number" step="0.01" value={cowPrice} onChange={e => setCowPrice(e.target.value)} className="mt-1 w-full p-2 border rounded-md text-sm" placeholder="35.00" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">Std Fat</label>
                                <input type="number" step="0.1" value={cowFatStd} onChange={e => setCowFatStd(e.target.value)} className="mt-1 w-full p-2 border rounded-md text-sm" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">Std SNF</label>
                                <input type="number" step="0.1" value={cowSnfStd} onChange={e => setCowSnfStd(e.target.value)} className="mt-1 w-full p-2 border rounded-md text-sm" />
                            </div>
                        </div>
                    </div>

                    {/* Buffalo Section */}
                    <div className="bg-blue-50 p-3 sm:p-4 rounded-lg border border-blue-100 space-y-3">
                        <h4 className="font-bold text-blue-800">Buffalo Standard</h4>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">Price (₹)</label>
                                <input type="number" step="0.01" value={buffaloPrice} onChange={e => setBuffaloPrice(e.target.value)} className="mt-1 w-full p-2 border rounded-md text-sm" placeholder="50.00" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">Std Fat</label>
                                <input type="number" step="0.1" value={buffaloFatStd} onChange={e => setBuffaloFatStd(e.target.value)} className="mt-1 w-full p-2 border rounded-md text-sm" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">Std SNF</label>
                                <input type="number" step="0.1" value={buffaloSnfStd} onChange={e => setBuffaloSnfStd(e.target.value)} className="mt-1 w-full p-2 border rounded-md text-sm" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Variation Rates - Slab Editors */}
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <h4 className="font-bold text-gray-800 mb-4">Slab Configuration (0.1 Unit Step)</h4>

                    {/* Mobile: Stacked, Desktop: 2-Col Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* FAT Column */}
                        <div className="space-y-4">
                            <h5 className="text-xs font-bold text-gray-500 uppercase border-b pb-1">FAT Adjustment</h5>

                            <SlabEditor
                                title="Increments (Above Std)"
                                slabs={fatSlabsPos}
                                onChange={setFatSlabsPos}
                                baseStandard={3.5} // Just a visual hint default
                                mode="pos"
                            />
                            <SlabEditor
                                title="Deductions (Below Std)"
                                slabs={fatSlabsNeg}
                                onChange={setFatSlabsNeg}
                                baseStandard={3.5}
                                mode="neg"
                            />
                        </div>

                        {/* SNF Column */}
                        <div className="space-y-4">
                            <h5 className="text-xs font-bold text-gray-500 uppercase border-b pb-1">SNF Adjustment</h5>

                            <SlabEditor
                                title="Increments (Above Std)"
                                slabs={snfSlabsPos}
                                onChange={setSnfSlabsPos}
                                baseStandard={8.5}
                                mode="pos"
                            />
                            <SlabEditor
                                title="Deductions (Below Std)"
                                slabs={snfSlabsNeg}
                                onChange={setSnfSlabsNeg}
                                baseStandard={8.5}
                                mode="neg"
                            />

                            <div className="mt-2 bg-white p-3 border rounded-lg">
                                <label className="block text-[10px] text-gray-600 font-bold mb-1">SNF Max Cap</label>
                                <input type="number" step="0.1" value={snfMaxCap} onChange={e => setSnfMaxCap(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md text-sm font-mono" placeholder="8.7" />
                                <p className="text-[10px] text-gray-400 mt-0.5">Rates won't increase for SNF above this.</p>
                            </div>
                        </div>
                    </div>
                </div>
               </>
           )}

          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}

          <div className="flex justify-end pt-4">
            <button type="submit" disabled={isSaving} className="w-full sm:w-auto px-6 py-3 bg-blue-600 text-white rounded-md shadow-sm hover:bg-blue-700 disabled:bg-blue-300 flex justify-center items-center font-semibold">
              {isSaving && <SpinnerIcon className="h-5 w-5 mr-2 animate-spin"/>}
              {t('adminPanel.buttons.save')}
            </button>
          </div>
        </form>

        {/* Test Calculator */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mt-6">
            <div className="flex items-center gap-2 mb-4">
                <div className="bg-green-100 p-2 rounded-full text-green-600">
                    <BeakerIcon className="h-5 w-5" />
                </div>
                <h3 className="text-md font-bold text-green-900">Test Calculator ({method})</h3>
            </div>

            <div className="grid grid-cols-2 gap-4 items-end">
                {/* Cattle Type */}
                <div className="col-span-1">
                    <label className="block text-xs font-bold text-gray-500 mb-1">Cattle</label>
                    <select
                        value={testType}
                        onChange={e => setTestType(e.target.value as 'Cow'|'Buffalo')}
                        className="block w-full p-2 border border-gray-300 rounded-md text-sm h-10"
                    >
                        <option value="Cow">Cow</option>
                        <option value="Buffalo">Buffalo</option>
                    </select>
                </div>

                {/* Calculate Button (Top Right on Mobile) */}
                <div className="col-span-1">
                     <button
                        type="button"
                        onClick={runTestCalc}
                        className="w-full bg-green-600 text-white px-4 py-2 rounded-md text-sm font-bold hover:bg-green-700 shadow-sm h-10"
                    >
                        Calculate
                    </button>
                </div>

                {/* FAT Input */}
                <div className="col-span-1">
                    <label className="block text-xs font-bold text-gray-500 mb-1">FAT</label>
                    <input
                        type="number"
                        value={testFat}
                        onChange={e => setTestFat(e.target.value)}
                        className="block w-full p-2 border border-gray-300 rounded-md text-sm h-10 font-mono"
                        placeholder="4.0"
                        disabled={method === 'LiterOnly' || method === 'ClrOnly'}
                    />
                </div>

                {/* SNF Input */}
                <div className="col-span-1">
                    <label className="block text-xs font-bold text-gray-500 mb-1">SNF</label>
                    <input
                        type="number"
                        value={testSnf}
                        onChange={e => setTestSnf(e.target.value)}
                        className="block w-full p-2 border border-gray-300 rounded-md text-sm h-10 font-mono"
                        placeholder="8.5"
                        disabled={method === 'LiterOnly' || method === 'ClrOnly'}
                    />
                </div>

                {/* CLR Input */}
                <div className="col-span-1">
                    <label className="block text-xs font-bold text-gray-500 mb-1">CLR</label>
                    <input
                        type="number"
                        value={testClr}
                        onChange={e => setTestClr(e.target.value)}
                        className="block w-full p-2 border border-gray-300 rounded-md text-sm h-10 font-mono"
                        placeholder="28"
                        disabled={method !== 'ClrOnly'}
                    />
                </div>
            </div>

            {testResult !== null && (
                <div className="mt-4 p-4 bg-green-50 rounded border border-green-200 w-full text-center">
                    <p className="text-xs text-green-800 mb-1 font-bold uppercase tracking-wider">Calculated Rate</p>
                    <span className="text-3xl font-extrabold text-green-900">₹{testResult.toFixed(2)} <span className="text-sm font-medium text-green-700">/ L</span></span>
                </div>
            )}
        </div>

        {/* Render Chart Modal */}
        {showChart && (
            <RateChart
                rates={{
                    calculationMethod: method,
                    cowPrice: parseFloat(cowPrice) || 0,
                    cowFatStd: parseFloat(cowFatStd) || 3.5,
                    cowSnfStd: parseFloat(cowSnfStd) || 8.5,
                    buffaloPrice: parseFloat(buffaloPrice) || 0,
                    buffaloFatStd: parseFloat(buffaloFatStd) || 6.0,
                    buffaloSnfStd: parseFloat(buffaloSnfStd) || 8.5,
                    fatSlabsPositive: fatSlabsPos,
                    fatSlabsNegative: fatSlabsNeg,
                    snfSlabsPositive: snfSlabsPos,
                    snfSlabsNegative: snfSlabsNeg,
                    snfMaxCap: parseFloat(snfMaxCap) || 99.9,
                    fatOnlyRate: parseFloat(fatOnlyRate) || 0,
                    fixedBasePrice: parseFloat(fixedBasePrice) || 0,
                    fixedFatRate: parseFloat(fixedFatRate) || 0,
                    fixedSnfRate: parseFloat(fixedSnfRate) || 0,
                    tsRate: parseFloat(tsRate) || 0,
                    clrOnlyRate: parseFloat(clrOnlyRate) || 0,
                    literOnlyRate: parseFloat(literOnlyRate) || 0,
                }}
                cattleType={testType}
                onClose={() => setShowChart(false)}
            />
        )}
    </div>
  );
};

export default RatesForm;
