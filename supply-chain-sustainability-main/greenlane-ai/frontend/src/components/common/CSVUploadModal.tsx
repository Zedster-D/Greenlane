import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../api/client';
import {
  X,
  UploadCloud,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';

const SAMPLE_CSV_CONTENT = `order_number,date,origin_city,destination_city,mode,weight_kg,distance_km
5001,2026-01-12,Bengaluru,Rotterdam,air,1850,7600
5002,2026-01-15,Tirupur,Hamburg,sea,14200,13100
5003,2026-01-18,Mumbai,London,sea,18500,11200
5004,2026-01-22,Delhi,Dubai,air,920,2200
5005,2026-02-03,Bengaluru,Nhava Sheva,road,12400,985
5006,2026-02-08,Delhi,Mundra,rail,22000,1150
5007,2026-02-14,Chennai,Singapore,sea,16800,2950
5008,2026-02-19,Shanghai,Rotterdam,sea,24000,19500
5009,2026-02-24,Pune,Mumbai,road,8600,150
5010,2026-03-02,Bengaluru,New York,air,1400,13400
5011,2026-03-09,Kochi,Los Angeles,sea,15500,16800
5012,2026-03-14,Ahmedabad,Frankfurt,air,1100,6400
`;

export const CSVUploadModal: React.FC = () => {
  const {
    isUploadModalOpen,
    setIsUploadModalOpen,
    setUploadedDataset,
    resetToDemo,
    dataset,
  } = useApp();
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isUploadModalOpen) return null;

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'greenlane_sample_shipments.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFilePick = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a valid .csv file.');
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleUpload = async (fileToUpload?: File) => {
    const targetFile = fileToUpload || selectedFile;
    if (!targetFile) return;

    setUploading(true);
    setError(null);
    try {
      const res = await api.uploadShipmentsCSV(targetFile);
      setUploadedDataset(res);
      setSelectedFile(null);
      setIsUploadModalOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload CSV. Verify backend is running and columns match the template.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-dark-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-dark-850">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-500/20 text-brand-400 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Upload Custom Logistics CSV</h2>
              <p className="text-[11px] text-slate-400">Auto-geocodes 85+ hubs &amp; calculates ADEME Scope 3 CO₂e</p>
            </div>
          </div>
          <button
            onClick={() => setIsUploadModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Required Schema Info */}
          <div className="p-3 rounded-lg bg-dark-850 border border-slate-800 text-[11px] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Required CSV Columns:</span>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center space-x-1 text-cyan-400 hover:text-cyan-300 font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Sample CSV (12 rows)</span>
              </button>
            </div>
            <div className="font-mono text-[10px] text-emerald-400 bg-dark-950 p-2 rounded border border-slate-800 overflow-x-auto">
              order_number, date, origin_city, destination_city, mode, weight_kg, distance_km
            </div>
            <p className="text-slate-400">
              Optional: <span className="font-mono text-slate-300">freight_cost_eur, origin_lat, origin_lng, dest_lat, dest_lng</span>.
            </p>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFilePick(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
              dragging
                ? 'border-brand-400 bg-brand-500/10'
                : 'border-slate-700 hover:border-brand-500/60 bg-dark-850/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
            />
            <UploadCloud className="w-8 h-8 text-brand-400 mx-auto mb-2" />
            {selectedFile ? (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-emerald-400 flex items-center justify-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{selectedFile.name}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {(selectedFile.size / 1024).toFixed(1)} KB &bull; Ready to ingest
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-200">
                  Drag &amp; drop your shipment CSV here, or click to browse
                </p>
                <p className="text-[11px] text-slate-500">
                  Modes supported: road, rail, sea, air
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-300 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-2">
            {dataset !== 'demo' ? (
              <button
                type="button"
                onClick={() => {
                  resetToDemo();
                  setIsUploadModalOpen(false);
                }}
                className="px-3 py-2 rounded-lg bg-dark-800 hover:bg-dark-700 border border-slate-700 text-xs text-slate-300 flex items-center space-x-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to VastraGlobal Demo</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedFile || uploading}
                onClick={() => handleUpload()}
                className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold shadow-glow-emerald disabled:opacity-40 transition-all"
              >
                {uploading ? 'Calculating & Geocoding...' : 'Upload & Analyze'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
