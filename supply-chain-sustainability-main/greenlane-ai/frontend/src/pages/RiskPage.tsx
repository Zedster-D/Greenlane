import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api, DisruptionResponse } from '../api/client';
import { formatCurrency, formatNumber } from '../utils/currency';
import {
  AlertTriangle,
  Play,
  ShieldAlert,
  CheckCircle2,
  Anchor,
  Flame,
  CloudRain,
  Truck,
  BookmarkCheck,
} from 'lucide-react';

export const RiskPage: React.FC = () => {
  const {
    dataset,
    currency,
    savedDisruptionForReport,
    setSavedDisruptionForReport,
    showToast,
  } = useApp();

  const [hubOptions, setHubOptions] = useState<string[]>([]);
  const [disruptionType, setDisruptionType] = useState('fuel_price_spike');
  const [location, setLocation] = useState('Global');
  const [severity, setSeverity] = useState(1.0);
  const [fallbackMode, setFallbackMode] = useState('road');
  const [result, setResult] = useState<DisruptionResponse | null>(null);
  const [loading, setLoading] = useState(false);

  // Dynamically load unique origin/destination cities from the active dataset
  useEffect(() => {
    setResult(null);
    api.getNetwork(dataset)
      .then((net) => {
        const cities = Array.from(
          new Set(
            net.nodes
              .map((n) => (n.city || '').trim())
              .filter(Boolean)
          )
        ).sort((a, b) => a.localeCompare(b));
        setHubOptions(cities);
        setLocation((prev) => {
          if (prev === 'Global' || cities.includes(prev)) return prev;
          return 'Global';
        });
      })
      .catch((err) => {
        console.error(err);
      });
  }, [dataset]);

  const handleSimulate = async (overrides?: {
    type?: string;
    loc?: string;
    sev?: number;
    fb?: string;
  }) => {
    setLoading(true);
    try {
      const res = await api.runDisruption({
        disruption_type: overrides?.type ?? disruptionType,
        affected_location: overrides?.loc ?? location,
        severity: overrides?.sev ?? severity,
        fallback_mode: overrides?.fb ?? fallbackMode,
        dataset,
      });
      setResult(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const pickPreferredCity = (preferred: string[], fallback = 'Global'): string => {
    for (const p of preferred) {
      const match = hubOptions.find((c) => c.toLowerCase() === p.toLowerCase());
      if (match) return match;
    }
    return hubOptions[0] || fallback;
  };

  const disruptions = [
    {
      id: 'fuel_price_spike',
      label: 'Fuel Price Spike (+35%)',
      icon: Flame,
      resolveLoc: () => 'Global',
      defaultFb: 'rail',
    },
    {
      id: 'port_closure',
      label: 'Port Closure / Congestion',
      icon: Anchor,
      resolveLoc: () => pickPreferredCity(['Rotterdam', 'Hamburg', 'Mumbai', 'Singapore']),
      defaultFb: 'road',
    },
    {
      id: 'severe_weather',
      label: 'Severe Weather / Monsoon Delay',
      icon: CloudRain,
      resolveLoc: () => pickPreferredCity(['Mumbai', 'Bengaluru', 'Chennai', 'London']),
      defaultFb: 'rail',
    },
    {
      id: 'road_closure',
      label: 'Critical Highway Blockage',
      icon: Truck,
      resolveLoc: () => pickPreferredCity(['Bengaluru', 'Pune', 'Delhi', 'Tirupur']),
      defaultFb: 'rail',
    },
  ];

  const isIncluded =
    savedDisruptionForReport &&
    result &&
    savedDisruptionForReport.disruption.type === result.disruption.type &&
    savedDisruptionForReport.disruption.affected_location === result.disruption.affected_location &&
    savedDisruptionForReport.impact.additional_cost === result.impact.additional_cost;

  const handleToggleAuditInclude = () => {
    if (!result) return;
    if (isIncluded) {
      setSavedDisruptionForReport(null);
      showToast('Removed disruption stress-test from Audit Report.');
    } else {
      setSavedDisruptionForReport(result);
      showToast(`Included "${result.disruption.label}" in Audit Report!`);
    }
  };

  const extraCost = result ? (result.impact.extra_freight_cost ?? result.impact.additional_cost) : 0;
  const extraCo2 = result ? (result.impact.extra_co2e_kg ?? result.impact.additional_co2e_kg) : 0;
  const delayHours = result ? (result.impact.delay_hours ?? result.impact.additional_time_hours) : 0;
  const extraTrees = result ? (result.impact.extra_trees_equivalent ?? (extraCo2 > 0 ? Math.ceil(extraCo2 / 22) : 0)) : 0;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="glass-panel p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center space-x-2">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
            <span>Disruption &amp; Resilience Center</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Stress-test active logistics corridors against fuel spikes, port shutdowns, severe weather, and highway blockages.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => handleSimulate()}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs shadow-glow-rose transition-all flex items-center space-x-2 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{loading ? 'Simulating Impact...' : 'Simulate Disruption'}</span>
          </button>

          {result && (
            <button
              onClick={handleToggleAuditInclude}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-all flex items-center space-x-1.5 ${
                isIncluded
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-dark-800 hover:bg-dark-700 text-cyan-400 border-cyan-500/30'
              }`}
            >
              {isIncluded ? <CheckCircle2 className="w-3.5 h-3.5" /> : <BookmarkCheck className="w-3.5 h-3.5" />}
              <span>{isIncluded ? 'Included in Audit Report' : 'Include Disruption in Audit Report'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Disruption Archetype Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {disruptions.map((d) => {
          const Icon = d.icon;
          const isSelected = disruptionType === d.id;
          const previewScope = d.resolveLoc();
          return (
            <div
              key={d.id}
              onClick={() => {
                setDisruptionType(d.id);
                setLocation(previewScope);
                setFallbackMode(d.defaultFb);
              }}
              className={`glass-panel p-4 rounded-xl cursor-pointer transition-all ${
                isSelected
                  ? 'border-rose-500 bg-dark-850 shadow-glow-rose'
                  : 'glass-panel-hover'
              }`}
            >
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-lg ${isSelected ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-400'}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">{d.label}</h3>
                  <span className="text-[10px] text-slate-400 font-mono">Scope: {previewScope}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Grid: Parameters + Impact Results */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Controls */}
        <div className="glass-panel p-5 rounded-xl space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Disruption Parameters</h3>

          <div>
            <label className="text-xs text-slate-300">Target Location / Hub</label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full mt-1 bg-dark-850 border border-slate-700 text-slate-200 text-xs rounded-lg p-2.5 focus:outline-none focus:border-rose-500 font-mono"
            >
              <option value="Global">Global (All Active Hubs)</option>
              {hubOptions.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-300">Severity Factor</label>
            <div className="flex justify-between text-xs text-rose-400 font-mono font-bold mt-1">
              <span>Low (0.5x)</span>
              <span>{(severity * 100).toFixed(0)}%</span>
              <span>Severe (2.0x)</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={severity}
              onChange={(e) => setSeverity(Number(e.target.value))}
              className="w-full h-2 bg-dark-800 rounded-lg appearance-none cursor-pointer accent-rose-500 mt-1"
            />
          </div>

          <div>
            <label className="text-xs text-slate-300">Fallback Detour Mode</label>
            <select
              value={fallbackMode}
              onChange={(e) => setFallbackMode(e.target.value)}
              disabled={disruptionType === 'fuel_price_spike'}
              className="w-full mt-1 bg-dark-850 border border-slate-700 text-slate-200 text-xs rounded-lg p-2.5 focus:outline-none focus:border-rose-500 capitalize font-mono disabled:opacity-50"
            >
              <option value="road">Road Freight Detour</option>
              <option value="rail">Rail Corridor</option>
              <option value="air">Air Freight Rush Backup</option>
            </select>
          </div>

          <button
            onClick={() => handleSimulate()}
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-medium text-xs shadow-glow-rose transition-all"
          >
            Calculate Risk Exposure
          </button>
        </div>

        {/* Impact Output */}
        <div className="lg:col-span-2 space-y-4">
          {result ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-panel p-4 rounded-xl border-l-4 border-l-rose-400">
                  <span className="text-[10px] uppercase font-mono text-slate-400">Extra Freight Cost</span>
                  <div className="text-lg font-bold font-mono text-rose-400 mt-1">
                    {formatCurrency(extraCost, currency, { showSign: true })}
                  </div>
                  <span className="text-[11px] text-slate-400">Cost surge vs baseline</span>
                </div>

                <div className="glass-panel p-4 rounded-xl border-l-4 border-l-amber-400">
                  <span className="text-[10px] uppercase font-mono text-slate-400">Extra CO₂e</span>
                  <div className="text-lg font-bold font-mono text-amber-400 mt-1">
                    {extraCo2 > 0 ? `+${formatNumber(extraCo2, 0)}` : formatNumber(extraCo2, 0)} kg
                  </div>
                  <span className="text-[11px] text-slate-400">
                    +{formatNumber(extraTrees, 0)} extra trees/yr
                  </span>
                </div>

                <div className="glass-panel p-4 rounded-xl border-l-4 border-l-cyan-400">
                  <span className="text-[10px] uppercase font-mono text-slate-400">Transit Delay</span>
                  <div className="text-lg font-bold font-mono text-cyan-400 mt-1">
                    {result.impact.delay_days > 0 ? `+${formatNumber(result.impact.delay_days, 1)}` : formatNumber(result.impact.delay_days, 1)} days
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {delayHours > 0 ? `+${formatNumber(delayHours, 1)}` : formatNumber(delayHours, 1)} hrs
                  </span>
                </div>

                <div className="glass-panel p-4 rounded-xl border-l-4 border-l-slate-400">
                  <span className="text-[10px] uppercase font-mono text-slate-400">Affected Volume</span>
                  <div className="text-lg font-bold font-mono text-white mt-1">
                    {formatNumber(result.impact.affected_shipments, 0)} ({result.impact.affected_pct}%)
                  </div>
                  <span className="text-[11px] text-slate-400">Shipments impacted</span>
                </div>
              </div>

              {/* Recommended Mitigations */}
              <div className="glass-panel p-5 rounded-xl space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  <span>Automated Mitigation Playbook</span>
                </h4>
                <div className="space-y-2">
                  {result.suggestions.map((sug, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-dark-850 border border-slate-800 flex items-center space-x-2.5 text-xs text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-brand-400 shrink-0" />
                      <span>{sug}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="glass-panel p-8 rounded-xl flex items-center justify-center text-xs text-slate-400 font-mono">
              Select a disruption preset and click &apos;Simulate Disruption&apos; to quantify extra freight cost, CO₂e surge, extra trees equivalent, and transit delays.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
