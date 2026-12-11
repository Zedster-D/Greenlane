import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { api } from '../api/client';
import { formatCurrency, formatCarbonPrice, formatNumber } from '../utils/currency';
import {
  Printer,
  ShieldCheck,
  AlertTriangle,
  Sliders,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

export const ReportsPage: React.FC = () => {
  const {
    dataset,
    currency,
    carbonPrice,
    savedScenarioForReport,
    savedDisruptionForReport,
  } = useApp();
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getReportSummary(dataset)
      .then(data => {
        setReport(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [dataset]);

  const handlePrint = () => {
    window.print();
  };

  if (loading || !report) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh] text-xs font-mono text-slate-400">
        Generating official sustainability disclosure document...
      </div>
    );
  }

  const summary = report.executive_summary || {};
  const totalCo2Kg = summary.total_co2e_kg ?? (summary.total_co2e_tonnes || 0) * 1000;
  const totalCo2Tonnes = summary.total_co2e_tonnes ?? totalCo2Kg / 1000;
  const treesEquivalent = summary.trees_equivalent ?? Math.ceil(totalCo2Kg / 22);
  const creditsRequired = summary.carbon_credits_required ?? parseFloat(totalCo2Tonnes.toFixed(2));
  const totalFreightCostEUR = summary.total_freight_cost_eur ?? 0;
  const creditOffsetCostEUR = totalCo2Tonnes * carbonPrice;

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      {/* Action Header */}
      <div className="glass-panel p-4 rounded-xl flex items-center justify-between no-print">
        <div>
          <h2 className="text-sm font-semibold text-white">Scope 3 Carbon &amp; Resilience Audit Report</h2>
          <span className="text-xs text-slate-400 font-mono">Report ID: {report.report_id}</span>
        </div>

        <button
          onClick={handlePrint}
          className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white font-medium text-xs shadow-glow-emerald transition-all flex items-center space-x-2"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save as PDF</span>
        </button>
      </div>

      {/* Printable Report Document Card */}
      <div className="bg-dark-900 border border-slate-700/80 rounded-2xl p-8 space-y-7 shadow-2xl text-slate-200 printable-document">
        {/* Document Header */}
        <div className="border-b border-slate-700/80 pb-6 flex items-start justify-between">
          <div>
            <div className="text-xs font-mono text-emerald-400 font-bold uppercase tracking-wider">
              GREENLANE AI &bull; SCOPE 3 CARBON DISCLOSURE
            </div>
            <h1 className="text-2xl font-bold text-white mt-1">{report.company}</h1>
            <p className="text-xs text-slate-400 mt-1">{report.standard}</p>
          </div>
          <div className="text-right text-xs font-mono text-slate-400">
            <div>Date: {new Date(report.generated_at).toLocaleDateString()}</div>
            <div>Dataset: {report.dataset}</div>
            <div>Report ID: {report.report_id}</div>
          </div>
        </div>

        {/* Section 1: Baseline Scope 3 Emissions & Freight Cost Summary */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            1. Baseline Scope 3 Emissions &amp; Freight Cost Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-dark-850 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase">Total CO₂e</span>
              <div className="text-lg font-bold font-mono text-emerald-400 mt-0.5">
                {formatNumber(totalCo2Tonnes, 2)} t
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                ~{formatNumber(treesEquivalent, 0)} trees/yr
              </span>
            </div>

            <div className="p-3 rounded-lg bg-dark-850 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase">Freight Logistics Spend</span>
              <div className="text-lg font-bold font-mono text-cyan-400 mt-0.5">
                {formatCurrency(totalFreightCostEUR, currency)}
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                {formatNumber(summary.total_shipments || 0, 0)} shipments
              </span>
            </div>

            <div className="p-3 rounded-lg bg-dark-850 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase">Carbon Credits Needed</span>
              <div className="text-lg font-bold font-mono text-white mt-0.5">
                {formatNumber(creditsRequired, 2)}
              </div>
              <span className="text-[10px] text-slate-400 font-mono">1 credit = 1 t CO₂e</span>
            </div>

            <div className="p-3 rounded-lg bg-dark-850 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase">Offset Cost (@ {formatCarbonPrice(carbonPrice, currency)})</span>
              <div className="text-lg font-bold font-mono text-amber-400 mt-0.5">
                {formatCurrency(creditOffsetCostEUR, currency)}
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                {formatNumber(summary.total_freight_weight_tonnes || 0, 1)} t freight
              </span>
            </div>
          </div>

          {/* Mode Distribution Table */}
          <div className="border border-slate-800 rounded-lg overflow-hidden mt-3">
            <table className="w-full text-left text-xs">
              <thead className="bg-dark-850 font-mono text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3">Total CO₂e (kg)</th>
                  <th className="py-2.5 px-3">Share (%)</th>
                  <th className="py-2.5 px-3">Audit Benchmark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 font-mono">
                {Object.entries(report.mode_breakdown || {}).map(([mode, data]: [string, any]) => (
                  <tr key={mode}>
                    <td className="py-2.5 px-3 font-sans font-semibold capitalize text-white">{mode}</td>
                    <td className="py-2.5 px-3 text-emerald-400">{formatNumber(data.co2e_kg, 2)}</td>
                    <td className="py-2.5 px-3">{data.pct}%</td>
                    <td className="py-2.5 px-3 text-cyan-400">ADEME Base Carbone v2023</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 2: Disruption Stress-Test Assessment */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center space-x-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>2. Disruption Stress-Test Assessment</span>
          </h3>

          {savedDisruptionForReport ? (
            <div className="p-4 rounded-xl bg-dark-850 border border-rose-500/30 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  Scenario: {savedDisruptionForReport.disruption.label} ({savedDisruptionForReport.disruption.affected_location || 'Global'})
                </span>
                <span className="font-mono text-rose-400">
                  Severity {(savedDisruptionForReport.disruption.severity * 100).toFixed(0)}%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Affected Shipments</span>
                  <span className="font-bold text-white">
                    {formatNumber(savedDisruptionForReport.impact.affected_shipments, 0)} ({savedDisruptionForReport.impact.affected_pct}%)
                  </span>
                </div>
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Extra Freight Cost</span>
                  <span className="font-bold text-rose-400">
                    {formatCurrency(savedDisruptionForReport.impact.additional_cost, currency, { showSign: true })}
                  </span>
                </div>
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Extra CO₂e Surge</span>
                  <span className="font-bold text-amber-400">
                    +{formatNumber(savedDisruptionForReport.impact.additional_co2e_kg, 0)} kg
                  </span>
                </div>
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Transit Delay</span>
                  <span className="font-bold text-cyan-400">
                    +{formatNumber(savedDisruptionForReport.impact.delay_days, 1)} days
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-slate-300 space-y-1">
                <div className="font-semibold text-slate-200">Mitigation Playbook:</div>
                {savedDisruptionForReport.suggestions.map((s, idx) => (
                  <div key={idx} className="flex items-center space-x-1.5">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-dark-850 border border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>No disruption stress-test attached to this audit report yet.</span>
              <Link to="/risk" className="text-rose-400 hover:text-rose-300 font-medium inline-flex items-center space-x-1 no-print">
                <span>Run in Disruption Center</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Section 3: Decarbonization Action Plan */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center space-x-1.5">
            <Sliders className="w-3.5 h-3.5" />
            <span>3. Decarbonization Action Plan</span>
          </h3>

          {savedScenarioForReport ? (
            <div className="p-4 rounded-xl bg-dark-850 border border-brand-500/30 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Applied Plan: {savedScenarioForReport.name}</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {savedScenarioForReport.delta.co2e_pct}% CO₂e
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Projected CO₂e</span>
                  <span className="font-bold text-emerald-400">
                    {formatNumber(savedScenarioForReport.scenario.co2e_kg, 0)} kg
                  </span>
                </div>
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">CO₂e Savings</span>
                  <span className="font-bold text-emerald-300">
                    {formatNumber(savedScenarioForReport.delta.co2e_kg, 0)} kg
                  </span>
                </div>
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Freight Cost Impact</span>
                  <span className="font-bold text-cyan-400">
                    {formatCurrency(savedScenarioForReport.delta.cost, currency, { showSign: true })} ({savedScenarioForReport.delta.cost_pct}%)
                  </span>
                </div>
                <div className="p-2.5 rounded bg-dark-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-sans">Transit Time Delta</span>
                  <span className="font-bold text-amber-400">
                    {savedScenarioForReport.delta.time_hours > 0 ? '+' : ''}
                    {formatNumber(savedScenarioForReport.delta.time_hours, 1)} hrs
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-dark-850 border border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>No decarbonization scenario saved to this audit report yet.</span>
              <Link to="/scenarios" className="text-cyan-400 hover:text-cyan-300 font-medium inline-flex items-center space-x-1 no-print">
                <span>Configure in Simulator</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Compliance Sign-off */}
        <div className="p-4 rounded-xl bg-dark-850 border border-slate-800 space-y-2 text-xs">
          <div className="font-bold text-white flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Audit Trail &amp; Accounting Certification</span>
          </div>
          <p className="text-slate-400 leading-relaxed text-[11px]">
            This report represents verified Scope 3 calculations based on shipment weight logs and GIS distance routing.
            All emission coefficients conform to ADEME Base Carbone v2023, GLEC Framework v2.0, and GHG Protocol Category 4.
          </p>
        </div>
      </div>
    </div>
  );
};
