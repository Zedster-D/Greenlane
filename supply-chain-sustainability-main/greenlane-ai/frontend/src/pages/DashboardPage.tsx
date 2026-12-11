import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api, KPISummary, MonthlyEmission, ModeBreakdown, RouteSummary, ScenarioResult } from '../api/client';
import { formatCurrency, formatCarbonPrice, formatNumber } from '../utils/currency';
import { MetricCard } from '../components/common/MetricCard';
import {
  Cloud,
  Truck,
  DollarSign,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Sliders,
  Leaf,
  UploadCloud,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

export const DashboardPage: React.FC = () => {
  const {
    dataset,
    currency,
    carbonPrice,
    setIsCopilotOpen,
    setIsUploadModalOpen,
    resetToDemo,
  } = useApp();
  const [kpis, setKPIs] = useState<KPISummary | null>(null);
  const [monthly, setMonthly] = useState<MonthlyEmission[]>([]);
  const [modes, setModes] = useState<ModeBreakdown[]>([]);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [loading, setLoading] = useState(true);

  // Quick what-if simulation state
  const [airToSeaFactor, setAirToSeaFactor] = useState(50);
  const [quickSimResult, setQuickSimResult] = useState<ScenarioResult | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    setQuickSimResult(null);
    Promise.all([
      api.getKPIs(dataset),
      api.getMonthly(dataset),
      api.getModes(dataset),
      api.getRoutes(dataset),
    ]).then(([kpiData, monthData, modeData, routeData]) => {
      setKPIs(kpiData);
      setMonthly(monthData);
      setModes(modeData);
      setRoutes(routeData.slice(0, 5));
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, [dataset]);

  const handleQuickSimulate = async () => {
    setSimLoading(true);
    try {
      const res = await api.runScenario({
        name: `Air Shift (${airToSeaFactor}%)`,
        mode_overrides: { air: 'sea' },
        shift_pct: airToSeaFactor,
        consolidation_factor: 1.0 - (airToSeaFactor / 500),
        carbon_price: carbonPrice,
        dataset,
      });
      setQuickSimResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setSimLoading(false);
    }
  };

  const MODE_COLORS: Record<string, string> = {
    road: '#f59e0b',  // amber
    rail: '#10b981',  // emerald
    sea: '#06b6d4',   // cyan
    air: '#f43f5e',   // rose
  };

  if (loading || !kpis) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="flex items-center space-x-3 text-brand-400 font-mono text-sm">
          <div className="w-3 h-3 rounded-full bg-brand-400 animate-ping"></div>
          <span>Computing carbon ledger and scope 3 aggregations...</span>
        </div>
      </div>
    );
  }

  const treesEquivalent = kpis.trees_equivalent ?? Math.ceil(kpis.total_co2e_kg / 22);
  const creditsRequired = kpis.carbon_credits_required ?? parseFloat((kpis.total_co2e_kg / 1000).toFixed(2));
  const creditOffsetCostEUR = (kpis.total_co2e_kg / 1000) * carbonPrice;
  const totalFreightCostEUR = kpis.total_freight_cost ?? 0;

  const pieData = modes.map(m => ({
    name: m.mode.toUpperCase(),
    value: m.co2e_kg,
    percentage: m.percentage,
    color: MODE_COLORS[m.mode.toLowerCase()] || '#94a3b8',
  }));

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Dataset & Upload Action Bar */}
      <div className="glass-panel p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></div>
          <div className="text-xs">
            <span className="text-slate-400">Active Dataset: </span>
            <span className="font-semibold text-white">
              {dataset === 'demo'
                ? 'VastraGlobal Exports (Demo)'
                : dataset === 'uploaded'
                  ? 'Uploaded Custom CSV'
                  : 'Original CSV (5.2k Order Lines)'}
            </span>
            <span className="text-slate-400 font-mono ml-2">
              ({formatNumber(kpis.total_shipments, 0)} shipments &bull; {formatNumber(kpis.total_weight_tonnes, 2)} t)
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-brand-500/15 hover:bg-brand-500/25 text-brand-400 border border-brand-500/30 text-xs font-medium flex items-center space-x-1.5 transition-all"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload CSV</span>
          </button>
          {dataset !== 'demo' && (
            <button
              onClick={resetToDemo}
              className="px-3 py-1.5 rounded-lg bg-dark-800 hover:bg-dark-700 text-slate-300 border border-slate-700 text-xs font-medium flex items-center space-x-1.5 transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Default Demo</span>
            </button>
          )}
        </div>
      </div>

      {/* Air Freight Anomaly Alert Banner */}
      {kpis.air_freight_emissions_share > 20 && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-rose-950/60 to-dark-900 border border-rose-500/30 flex items-start justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2 rounded-lg bg-rose-500/20 text-rose-400 shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-rose-200">
                Carbon Anomaly Detected: Air Freight Disproportionate Impact
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Air shipments drive{' '}
                <strong className="text-rose-400">{kpis.air_freight_emissions_share}% of total CO₂e emissions</strong>{' '}
                due to high emission intensity (2.10 kg CO₂e/t·km ADEME factor).
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsCopilotOpen(true)}
            className="shrink-0 text-xs px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30 transition-colors flex items-center space-x-1"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1" />
            <span>AI Solution</span>
          </button>
        </div>
      )}

      {/* Primary KPI Row (4 Upgraded Operational & Environmental Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Scope 3 Emissions"
          value={formatNumber(kpis.total_co2e_tonnes, 2)}
          unit="t CO₂e"
          subtitle={`${formatNumber(kpis.total_co2e_kg, 0)} kg • ~${formatNumber(treesEquivalent, 0)} trees/yr to offset`}
          icon={Cloud}
          accentColor="emerald"
          quality="ADEME 2023"
        />
        <MetricCard
          title="Total Freight Logistics Cost"
          value={formatCurrency(totalFreightCostEUR, currency)}
          subtitle={`${formatNumber(kpis.total_shipments, 0)} shipments • ${formatNumber(kpis.total_weight_tonnes, 1)} t`}
          icon={DollarSign}
          accentColor="cyan"
          quality="Mode Rate Calc"
        />
        <MetricCard
          title={`Carbon Credit Offset (@ ${formatCarbonPrice(carbonPrice, currency)})`}
          value={formatCurrency(creditOffsetCostEUR, currency)}
          subtitle={`${formatNumber(creditsRequired, 2)} Carbon Credits required (1 credit = 1 t)`}
          icon={Leaf}
          accentColor="amber"
        />
        <MetricCard
          title="Top Emitting Mode"
          value={kpis.top_emitter_mode.toUpperCase()}
          unit={`${kpis.top_emitter_mode_pct}% CO₂e`}
          subtitle={`${formatNumber(kpis.total_distance_km, 0)} km total network haulage`}
          icon={Truck}
          accentColor="rose"
        />
      </div>

      {/* Main Visuals Grid: Monthly Trend + Mode Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Emissions Trend */}
        <div className="glass-panel p-5 rounded-xl lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Monthly Emissions Profile by Mode</h3>
              <p className="text-xs text-slate-400">Chronological Scope 3 carbon footprint across active shipments</p>
            </div>
            <div className="flex items-center space-x-2 text-xs font-mono">
              <span className="flex items-center text-amber-400"><span className="w-2 h-2 rounded-full bg-amber-400 mr-1"></span> Road</span>
              <span className="flex items-center text-rose-400"><span className="w-2 h-2 rounded-full bg-rose-400 mr-1"></span> Air</span>
              <span className="flex items-center text-cyan-400"><span className="w-2 h-2 rounded-full bg-cyan-400 mr-1"></span> Sea</span>
              <span className="flex items-center text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-400 mr-1"></span> Rail</span>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRoad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.6}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorRail" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.6}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorAir" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.6}/>
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorSea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.6}/>
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month_year" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#111722', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="road_co2" stackId="1" stroke="#f59e0b" fill="url(#colorRoad)" name="Road CO₂ (kg)" />
                <Area type="monotone" dataKey="rail_co2" stackId="1" stroke="#10b981" fill="url(#colorRail)" name="Rail CO₂ (kg)" />
                <Area type="monotone" dataKey="sea_co2" stackId="1" stroke="#06b6d4" fill="url(#colorSea)" name="Sea CO₂ (kg)" />
                <Area type="monotone" dataKey="air_co2" stackId="1" stroke="#f43f5e" fill="url(#colorAir)" name="Air CO₂ (kg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Mode Distribution Donut */}
        <div className="glass-panel p-5 rounded-xl">
          <h3 className="text-sm font-semibold text-white mb-1">Emissions by Transport Mode</h3>
          <p className="text-xs text-slate-400 mb-3">Share of overall logistics carbon footprint</p>

          <div className="h-44 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#111722', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 space-y-2">
            {modes.map((m, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/60 last:border-none">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MODE_COLORS[m.mode.toLowerCase()] }}></span>
                  <span className="font-medium text-slate-200 capitalize">{m.mode}</span>
                  <span className="text-[10px] text-slate-400 font-mono">({m.factor_used} kg/t·km)</span>
                </div>
                <div className="flex items-center space-x-2 font-mono">
                  <span className="font-semibold text-white">{m.percentage}%</span>
                  <span className="text-slate-400 text-[11px]">({formatNumber(m.co2e_tonnes, 2)} t)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Top Emitter Routes + Quick What-If Simulation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Routes */}
        <div className="glass-panel p-5 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Top Emitter Corridors</h3>
              <p className="text-xs text-slate-400">Routes generating the largest absolute emissions</p>
            </div>
            <span className="text-xs text-brand-400 font-mono">Top 5 by CO₂e</span>
          </div>

          <div className="space-y-3">
            {routes.map((r, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-dark-850 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-white flex items-center space-x-1.5">
                    <span>{r.origin}</span>
                    <ArrowRight className="w-3 h-3 text-slate-500" />
                    <span>{r.destination}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex items-center space-x-2">
                    <span className="capitalize px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">
                      {r.primary_mode}
                    </span>
                    <span>{formatNumber(r.shipment_count, 0)} shipments</span>
                    <span>&bull;</span>
                    <span>{formatNumber(r.total_weight_tonnes, 2)} t</span>
                    {r.freight_cost_eur !== undefined && r.freight_cost_eur > 0 && (
                      <>
                        <span>&bull;</span>
                        <span className="text-cyan-400 font-mono">{formatCurrency(r.freight_cost_eur, currency)}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-xs font-bold text-white">{formatNumber(r.co2e_kg, 0)} kg</div>
                  <span className="text-[10px] text-brand-400">{r.percentage}% of network</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick What-If Simulation Sandbox */}
        <div className="glass-panel p-5 rounded-xl border border-brand-500/20">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-brand-500/10 text-brand-400">
                <Sliders className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-white">Live What-If Simulator</h3>
            </div>
            <span className="text-[11px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
              Interactive
            </span>
          </div>

          <p className="text-xs text-slate-300 mb-4">
            Test shifting rush air freight to fast ocean steaming with load consolidation:
          </p>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Air Freight to Ocean Mode Shift:</span>
                <span className="font-mono text-brand-400 font-bold">{airToSeaFactor}% Shifted</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="10"
                value={airToSeaFactor}
                onChange={(e) => setAirToSeaFactor(Number(e.target.value))}
                className="w-full h-2 bg-dark-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
              />
            </div>

            <button
              onClick={handleQuickSimulate}
              disabled={simLoading}
              className="w-full py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white font-medium text-xs shadow-glow-emerald transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{simLoading ? 'Recalculating Carbon & Cost...' : 'Execute Mode Shift Simulation'}</span>
            </button>

            {quickSimResult && (
              <div className="p-3.5 rounded-lg bg-dark-900 border border-brand-500/30 space-y-2 animate-fadeIn">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">CO₂ Reduction:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {quickSimResult.delta.co2e_pct}% ({formatNumber(quickSimResult.delta.co2e_kg, 0)} kg)
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Freight Logistics Cost Delta:</span>
                  <span className="font-mono font-bold text-cyan-400">
                    {quickSimResult.delta.cost_pct}% ({formatCurrency(quickSimResult.delta.cost, currency, { showSign: true })})
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Carbon Credit Offset Delta:</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(quickSimResult.scenario.carbon_cost - quickSimResult.baseline.carbon_cost, currency, { showSign: true, decimals: 2 })}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
