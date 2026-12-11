import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api, ScenarioResult } from '../api/client';
import { formatCurrency, formatCarbonPrice, formatNumber, getCurrencySymbol } from '../utils/currency';
import {
  Sliders,
  Play,
  BookmarkCheck,
  Sparkles,
  CheckCircle2,
  Leaf,
  Scale,
  PackageCheck,
} from 'lucide-react';

interface PresetCard {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  modeFrom: string;
  modeTo: string;
  shiftPct: number;
  consolidation: number;
  icon: React.FC<{ className?: string }>;
}

const QUICK_PRESETS: PresetCard[] = [
  {
    id: 'max_decarb',
    title: 'Max Decarbonization',
    subtitle: 'Air → Sea mode shift + 15% FCL load consolidation',
    badge: 'Air → Sea • 0.85',
    modeFrom: 'air',
    modeTo: 'sea',
    shiftPct: 100,
    consolidation: 0.85,
    icon: Leaf,
  },
  {
    id: 'balanced',
    title: 'Balanced Cost & Carbon',
    subtitle: 'Road → Rail freight shift + 10% load consolidation',
    badge: 'Road → Rail • 0.90',
    modeFrom: 'road',
    modeTo: 'rail',
    shiftPct: 100,
    consolidation: 0.90,
    icon: Scale,
  },
  {
    id: 'fcl_bundling',
    title: 'FCL Container Bundling',
    subtitle: '20% fewer trips via hub consolidation (no mode change)',
    badge: '0.80 Factor',
    modeFrom: 'air',
    modeTo: 'sea',
    shiftPct: 0,
    consolidation: 0.80,
    icon: PackageCheck,
  },
];

export const ScenariosPage: React.FC = () => {
  const {
    dataset,
    currency,
    carbonPrice: globalCarbonPrice,
    savedScenarioForReport,
    setSavedScenarioForReport,
    showToast,
  } = useApp();

  const [activePreset, setActivePreset] = useState<string>('max_decarb');
  const [modeFrom, setModeFrom] = useState<string>('air');
  const [modeTo, setModeTo] = useState<string>('sea');
  const [shiftPct, setShiftPct] = useState<number>(100);
  const [consolidation, setConsolidation] = useState<number>(0.85);
  const [carbonPrice, setCarbonPrice] = useState<number>(globalCarbonPrice || 50.0);

  const [result, setResult] = useState<ScenarioResult | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRunSimulation = async (params?: {
    name?: string;
    from?: string;
    to?: string;
    shift?: number;
    factor?: number;
    cPrice?: number;
  }) => {
    setLoading(true);
    const fMode = params?.from ?? modeFrom;
    const tMode = params?.to ?? modeTo;
    const sPct = params?.shift ?? shiftPct;
    const cFactor = params?.factor ?? consolidation;
    const price = params?.cPrice ?? carbonPrice;
    const label =
      params?.name ??
      (sPct > 0
        ? `Mode Shift (${fMode.toUpperCase()} → ${tMode.toUpperCase()} @ ${sPct}%) + Factor ${cFactor.toFixed(2)}`
        : `FCL Load Bundling (Factor ${cFactor.toFixed(2)})`);

    try {
      const res = await api.runScenario({
        name: label,
        mode_overrides: sPct > 0 ? { [fMode]: tMode } : {},
        shift_pct: sPct,
        consolidation_factor: cFactor,
        carbon_price: price,
        dataset,
      });
      setResult(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleRunSimulation();
  }, [dataset]);

  const applyPreset = (preset: PresetCard) => {
    setActivePreset(preset.id);
    setModeFrom(preset.modeFrom);
    setModeTo(preset.modeTo);
    setShiftPct(preset.shiftPct);
    setConsolidation(preset.consolidation);
    handleRunSimulation({
      name: preset.title,
      from: preset.modeFrom,
      to: preset.modeTo,
      shift: preset.shiftPct,
      factor: preset.consolidation,
      cPrice: carbonPrice,
    });
  };

  const handleSaveToReport = () => {
    if (!result) return;
    setSavedScenarioForReport(result);
    showToast(`Saved "${result.name}" to Audit Report!`);
  };

  const baseTrees = result ? Math.ceil(result.baseline.co2e_kg / 22) : 0;
  const scenTrees = result ? Math.ceil(result.scenario.co2e_kg / 22) : 0;
  const treesSaved = baseTrees - scenTrees;

  const isSaved =
    savedScenarioForReport &&
    result &&
    savedScenarioForReport.timestamp === result.timestamp;

  const consolidationHint =
    consolidation < 0.99
      ? `${Math.round((1 - consolidation) * 100)}% fewer trips (FCL bundling)`
      : consolidation > 1.01
        ? `+${Math.round((consolidation - 1) * 100)}% fragmented rush loads`
        : 'Baseline load factor (1.00)';

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="glass-panel p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center space-x-2">
            <Sliders className="w-5 h-5 text-brand-400" />
            <span>Unified What-If &amp; Trade-Off Simulator</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Simulate modal shifts, shift ratios, FCL load bundling, and carbon credit pricing in one place.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => handleRunSimulation()}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white font-semibold text-xs shadow-glow-emerald transition-all flex items-center space-x-2 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{loading ? 'Simulating...' : 'Recalculate'}</span>
          </button>

          {result && (
            <button
              onClick={handleSaveToReport}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-all flex items-center space-x-1.5 ${
                isSaved
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-dark-800 hover:bg-dark-700 text-cyan-400 border-cyan-500/30'
              }`}
            >
              {isSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <BookmarkCheck className="w-3.5 h-3.5" />}
              <span>{isSaved ? 'Saved to Audit Report' : 'Save Scenario to Audit Report'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick-Optimize Preset Cards (Top Row) */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center space-x-1.5">
          <Sparkles className="w-3.5 h-3.5 text-brand-400" />
          <span>Quick-Optimize Presets</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {QUICK_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const selected = activePreset === preset.id;
            return (
              <div
                key={preset.id}
                onClick={() => applyPreset(preset)}
                className={`glass-panel p-4 rounded-xl cursor-pointer transition-all border-l-4 ${
                  selected
                    ? 'border-l-brand-400 border-brand-500/50 bg-dark-850 shadow-glow-emerald'
                    : 'border-l-slate-600 glass-panel-hover'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center space-x-2">
                    <Icon className="w-4 h-4 text-brand-400" />
                    <span className="font-semibold text-xs text-white">{preset.title}</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-brand-500/15 text-brand-400 border border-brand-500/30">
                    {preset.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{preset.subtitle}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Custom Lever Controls + Live Side-by-Side Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Controls */}
        <div className="glass-panel p-5 rounded-xl space-y-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Custom Lever Controls</h3>

          {/* Modal Rerouting */}
          <div className="space-y-2">
            <label className="text-xs text-slate-300 font-medium">Modal Rerouting</label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[10px] text-slate-400">From Mode:</span>
                <select
                  value={modeFrom}
                  onChange={(e) => {
                    const newFrom = e.target.value;
                    setActivePreset('custom');
                    setModeFrom(newFrom);
                    handleRunSimulation({ from: newFrom, to: modeTo, shift: shiftPct, factor: consolidation, cPrice: carbonPrice });
                  }}
                  className="w-full mt-1 bg-dark-850 border border-slate-700 text-slate-200 text-xs rounded-lg p-2 focus:outline-none focus:border-brand-500 capitalize font-mono"
                >
                  <option value="air">Air Freight</option>
                  <option value="road">Road Trucking</option>
                  <option value="sea">Ocean Freight</option>
                  <option value="rail">Rail Freight</option>
                </select>
              </div>
              <div>
                <span className="text-[10px] text-slate-400">To Mode:</span>
                <select
                  value={modeTo}
                  onChange={(e) => {
                    const newTo = e.target.value;
                    setActivePreset('custom');
                    setModeTo(newTo);
                    handleRunSimulation({ from: modeFrom, to: newTo, shift: shiftPct, factor: consolidation, cPrice: carbonPrice });
                  }}
                  className="w-full mt-1 bg-dark-850 border border-slate-700 text-slate-200 text-xs rounded-lg p-2 focus:outline-none focus:border-brand-500 capitalize font-mono"
                >
                  <option value="sea">Ocean (Sea)</option>
                  <option value="rail">Rail Corridor</option>
                  <option value="road">Road Trucking</option>
                  <option value="air">Air Express</option>
                </select>
              </div>
            </div>
          </div>

          {/* Shift Percentage */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Modal Shift Percentage:</span>
              <span className="font-mono text-brand-400 font-bold">{shiftPct}% Shifted</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={shiftPct}
              onChange={(e) => {
                const val = Number(e.target.value);
                setActivePreset('custom');
                setShiftPct(val);
                handleRunSimulation({ from: modeFrom, to: modeTo, shift: val, factor: consolidation, cPrice: carbonPrice });
              }}
              className="w-full h-2 bg-dark-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          {/* Consolidation Factor */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Load Consolidation Factor:</span>
              <span className="font-mono text-cyan-400 font-bold">{consolidation.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="1.2"
              step="0.05"
              value={consolidation}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setActivePreset('custom');
                setConsolidation(val);
                handleRunSimulation({ from: modeFrom, to: modeTo, shift: shiftPct, factor: val, cPrice: carbonPrice });
              }}
              className="w-full h-2 bg-dark-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0.50 (FCL Bundling)</span>
              <span>1.00 = Baseline</span>
              <span>1.20 (Rush)</span>
            </div>
            <p className="text-[11px] text-cyan-400/90 font-mono">{consolidationHint}</p>
          </div>

          {/* Carbon Credit Price */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Carbon Credit Price:</span>
              <span className="font-mono text-amber-400 font-bold">{formatCarbonPrice(carbonPrice, currency)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="200"
              step="10"
              value={carbonPrice}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setCarbonPrice(val);
                handleRunSimulation({ from: modeFrom, to: modeTo, shift: shiftPct, factor: consolidation, cPrice: val });
              }}
              className="w-full h-2 bg-dark-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>
        </div>

        {/* Live Comparative Output */}
        {result && (
          <div className="lg:col-span-2 space-y-4">
            {/* Top Delta Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-panel p-4 rounded-xl border-l-4 border-l-emerald-400">
                <span className="text-[10px] uppercase font-mono text-slate-400">CO₂e Impact</span>
                <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                  {result.delta.co2e_pct}%
                </div>
                <span className="text-xs text-slate-300 font-mono">
                  {result.delta.co2e_kg > 0 ? '+' : ''}{formatNumber(result.delta.co2e_kg, 0)} kg ({treesSaved >= 0 ? `-${formatNumber(treesSaved, 0)}` : `+${formatNumber(Math.abs(treesSaved), 0)}`} trees/yr)
                </span>
              </div>

              <div className="glass-panel p-4 rounded-xl border-l-4 border-l-cyan-400">
                <span className="text-[10px] uppercase font-mono text-slate-400">Freight Logistics Delta</span>
                <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                  {result.delta.cost_pct > 0 ? `+${result.delta.cost_pct}%` : `${result.delta.cost_pct}%`}
                </div>
                <span className="text-xs text-slate-300 font-mono">
                  {formatCurrency(result.delta.cost, currency, { showSign: true })}
                </span>
              </div>

              <div className="glass-panel p-4 rounded-xl border-l-4 border-l-amber-400">
                <span className="text-[10px] uppercase font-mono text-slate-400">Transit Lead Time Delta</span>
                <div className="text-xl font-bold font-mono text-amber-400 mt-1">
                  {result.delta.time_pct > 0 ? `+${result.delta.time_pct}%` : `${result.delta.time_pct}%`}
                </div>
                <span className="text-xs text-slate-300 font-mono">
                  {result.delta.time_hours > 0 ? '+' : ''}{formatNumber(result.delta.time_hours, 1)} hrs
                </span>
              </div>
            </div>

            {/* Side-by-Side Comparison Table */}
            <div className="glass-panel p-5 rounded-xl">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Current Baseline vs. Simulated Scenario
                </h4>
                <span className="text-[11px] text-slate-400 font-mono">{result.name}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-dark-900/60 text-slate-400 font-mono text-[11px]">
                    <tr>
                      <th className="py-2.5 px-3">Metric</th>
                      <th className="py-2.5 px-3">Current Baseline</th>
                      <th className="py-2.5 px-3">Simulated Scenario</th>
                      <th className="py-2.5 px-3">Net Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    <tr>
                      <td className="py-3 px-3 font-sans font-medium text-slate-200">
                        Carbon Footprint (kg CO₂e &amp; Trees/yr)
                      </td>
                      <td className="py-3 px-3 text-slate-400">
                        {formatNumber(result.baseline.co2e_kg, 0)} kg
                        <div className="text-[10px] text-slate-500">~{formatNumber(baseTrees, 0)} trees/yr</div>
                      </td>
                      <td className="py-3 px-3 text-emerald-400 font-bold">
                        {formatNumber(result.scenario.co2e_kg, 0)} kg
                        <div className="text-[10px] text-emerald-300/80 font-normal">~{formatNumber(scenTrees, 0)} trees/yr</div>
                      </td>
                      <td className="py-3 px-3 text-emerald-400 font-bold">{result.delta.co2e_pct}%</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-3 font-sans font-medium text-slate-200">
                        Total Freight Logistics Spend ({getCurrencySymbol(currency)})
                      </td>
                      <td className="py-3 px-3 text-slate-400">{formatCurrency(result.baseline.cost, currency)}</td>
                      <td className="py-3 px-3 text-cyan-400 font-bold">{formatCurrency(result.scenario.cost, currency)}</td>
                      <td className="py-3 px-3 text-cyan-400 font-bold">{result.delta.cost_pct}%</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-3 font-sans font-medium text-slate-200">
                        Carbon Credit Offset Cost (@ {formatCarbonPrice(carbonPrice, currency)})
                      </td>
                      <td className="py-3 px-3 text-slate-400">{formatCurrency(result.baseline.carbon_cost, currency)}</td>
                      <td className="py-3 px-3 text-white font-bold">{formatCurrency(result.scenario.carbon_cost, currency)}</td>
                      <td className="py-3 px-3 text-emerald-400 font-bold">{result.delta.co2e_pct}%</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-3 font-sans font-medium text-slate-200">Total Transit Lead Time (hrs)</td>
                      <td className="py-3 px-3 text-slate-400">{formatNumber(result.baseline.time_hours, 1)} hrs</td>
                      <td className="py-3 px-3 text-slate-200">{formatNumber(result.scenario.time_hours, 1)} hrs</td>
                      <td className="py-3 px-3 text-amber-400 font-bold">
                        {result.delta.time_pct > 0 ? `+${result.delta.time_pct}%` : `${result.delta.time_pct}%`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
