import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api, NetworkData, MapNode, MapEdge } from '../api/client';
import { formatCurrency, formatNumber } from '../utils/currency';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Globe, Navigation, ArrowRight } from 'lucide-react';

// Custom Leaflet DivIcons
const createNodeIcon = (type: string) => {
  const bgColor = type === 'warehouse' || type === 'factory' ? '#10b981' : type === 'port' ? '#06b6d4' : '#f59e0b';
  return L.divIcon({
    className: 'custom-map-pin',
    html: `
      <div style="
        width: 18px;
        height: 18px;
        background: ${bgColor};
        border: 2px solid #ffffff;
        border-radius: 50%;
        box-shadow: 0 0 12px ${bgColor};
      "></div>
    `,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
};

// Auto-fit map viewport to loaded nodes
const FitBoundsController: React.FC<{ nodes: MapNode[]; dataset: string }> = ({ nodes, dataset }) => {
  const map = useMap();
  useEffect(() => {
    if (nodes.length > 1) {
      const bounds = L.latLngBounds(nodes.map(n => [n.latitude, n.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 6 });
    } else if (nodes.length === 1) {
      map.setView([nodes[0].latitude, nodes[0].longitude], 5);
    }
  }, [nodes, dataset, map]);
  return null;
};

export const NetworkPage: React.FC = () => {
  const { dataset, currency } = useApp();
  const [network, setNetwork] = useState<NetworkData | null>(null);
  const [selectedNode, setSelectedNode] = useState<MapNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<MapEdge | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setSelectedNode(null);
    setSelectedEdge(null);
    api.getNetwork(dataset)
      .then(data => {
        setNetwork(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [dataset]);

  const MODE_COLORS: Record<string, string> = {
    road: '#f59e0b',
    rail: '#10b981',
    sea: '#06b6d4',
    air: '#f43f5e',
  };

  const centerCoords: [number, number] = dataset === 'original' ? [48.8566, 2.3522] : [25.0, 45.0];
  const zoomLevel = dataset === 'original' ? 5 : 3;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 glass-panel p-4 rounded-xl">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center space-x-2">
            <Globe className="w-5 h-5 text-brand-400" />
            <span>Interactive Multi-Modal Supply Chain Network</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Geospatial visualization of origin clusters, transit ports, and delivery lanes for the active dataset.
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center space-x-4 text-xs font-mono bg-dark-850 px-3 py-1.5 rounded-lg border border-slate-700">
          <span className="flex items-center text-amber-400"><span className="w-2.5 h-2.5 rounded-full bg-amber-400 mr-1.5"></span> Road</span>
          <span className="flex items-center text-emerald-400"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400 mr-1.5"></span> Rail</span>
          <span className="flex items-center text-cyan-400"><span className="w-2.5 h-2.5 rounded-full bg-cyan-400 mr-1.5"></span> Sea</span>
          <span className="flex items-center text-rose-400"><span className="w-2.5 h-2.5 rounded-full bg-rose-400 mr-1.5"></span> Air</span>
        </div>
      </div>

      {/* Main Map Container + Side Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 glass-panel rounded-xl overflow-hidden h-[580px] border border-slate-800 relative z-10">
          {loading || !network ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-slate-400">
              Loading geospatial coordinates and active route vectors...
            </div>
          ) : (
            <MapContainer
              center={centerCoords}
              zoom={zoomLevel}
              scrollWheelZoom={true}
              style={{ height: '100%', width: '100%' }}
            >
              <FitBoundsController nodes={network.nodes} dataset={dataset} />
              <TileLayer
                attribution='&copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, DeLorme, NAVTEQ'
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
                maxZoom={16}
              />

              {/* Draw Route Polylines */}
              {network.edges.map((edge) => {
                const modeKey = edge.primary_mode.toLowerCase();
                return (
                  <Polyline
                    key={edge.id}
                    positions={[edge.origin_coords, edge.destination_coords]}
                    pathOptions={{
                      color: MODE_COLORS[modeKey] || '#10b981',
                      weight: modeKey === 'air' ? 2.5 : 2.5,
                      opacity: 0.8,
                      dashArray: modeKey === 'air' ? '5, 8' : undefined,
                    }}
                    eventHandlers={{
                      click: () => {
                        setSelectedEdge(edge);
                        setSelectedNode(null);
                      },
                    }}
                  >
                    <Popup>
                      <div className="p-1 space-y-1 text-xs">
                        <div className="font-bold text-white flex items-center space-x-1">
                          <span>{edge.origin_name}</span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span>{edge.destination_name}</span>
                        </div>
                        <div className="text-slate-300 capitalize">Mode: <strong>{edge.primary_mode}</strong></div>
                        <div className="text-slate-300">Distance: {formatNumber(edge.distance_km, 0)} km</div>
                        <div className="text-emerald-400 font-bold font-mono">Emissions: {formatNumber(edge.total_co2_kg, 0)} kg CO₂e</div>
                        {edge.freight_cost_eur !== undefined && (
                          <div className="text-cyan-400 font-mono">Freight Cost: {formatCurrency(edge.freight_cost_eur, currency)}</div>
                        )}
                        <div className="text-slate-400">{formatNumber(edge.shipment_count, 0)} shipments</div>
                      </div>
                    </Popup>
                  </Polyline>
                );
              })}

              {/* Draw Nodes */}
              {network.nodes.map((node) => (
                <Marker
                  key={node.id}
                  position={[node.latitude, node.longitude]}
                  icon={createNodeIcon(node.location_type)}
                  eventHandlers={{
                    click: () => {
                      setSelectedNode(node);
                      setSelectedEdge(null);
                    },
                  }}
                >
                  <Popup>
                    <div className="p-1 space-y-1 text-xs">
                      <div className="font-bold text-white">{node.name}</div>
                      <div className="text-slate-400">{node.city}, {node.country}</div>
                      <div className="text-slate-300 capitalize">Type: {node.location_type}</div>
                      <div className="text-emerald-400 font-mono font-bold">Inbound CO₂e: {formatNumber(node.total_co2_kg, 0)} kg</div>
                      <div className="text-slate-300">Flow: {formatNumber(node.inbound_shipments + node.outbound_shipments, 0)} shipments</div>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          )}
        </div>

        {/* Side Panel: Corridor Inspector & Network Nodes */}
        <div className="space-y-4">
          <div className="glass-panel p-4 rounded-xl">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center space-x-1.5">
              <Navigation className="w-4 h-4 text-brand-400" />
              <span>Corridor Inspector</span>
            </h3>

            {selectedEdge ? (
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-dark-850 border border-slate-700">
                  <span className="text-[10px] text-slate-400 font-mono">SELECTED ROUTE</span>
                  <div className="font-semibold text-white mt-0.5">
                    {selectedEdge.origin_name} ➔ {selectedEdge.destination_name}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded bg-dark-850 border border-slate-800">
                    <span className="text-[10px] text-slate-400">Mode</span>
                    <div className="font-bold capitalize text-white font-mono">{selectedEdge.primary_mode}</div>
                  </div>
                  <div className="p-2 rounded bg-dark-850 border border-slate-800">
                    <span className="text-[10px] text-slate-400">Distance</span>
                    <div className="font-bold text-white font-mono">{formatNumber(selectedEdge.distance_km, 0)} km</div>
                  </div>
                </div>

                <div className="p-2.5 rounded bg-dark-850 border border-slate-800">
                  <span className="text-[10px] text-slate-400">Total Carbon Impact</span>
                  <div className="text-sm font-bold text-emerald-400 font-mono">
                    {formatNumber(selectedEdge.total_co2_kg, 0)} kg CO₂e
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded bg-dark-850 border border-slate-800">
                    <span className="text-[10px] text-slate-400">Freight Cost</span>
                    <div className="font-bold text-cyan-400 font-mono">
                      {formatCurrency(selectedEdge.freight_cost_eur || 0, currency)}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-dark-850 border border-slate-800">
                    <span className="text-[10px] text-slate-400">Shipments</span>
                    <div className="font-bold text-white font-mono">
                      {formatNumber(selectedEdge.shipment_count, 0)}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded bg-dark-850 border border-slate-800 flex items-center justify-between">
                  <span className="text-slate-400">Corridor Risk Index:</span>
                  <span className={`font-mono font-bold ${selectedEdge.risk_score > 0.3 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {(selectedEdge.risk_score * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
            ) : selectedNode ? (
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-dark-850 border border-slate-700">
                  <span className="text-[10px] text-slate-400 font-mono">SELECTED HUB</span>
                  <div className="font-semibold text-white mt-0.5">{selectedNode.name}</div>
                  <div className="text-[11px] text-slate-400">{selectedNode.city}, {selectedNode.country}</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded bg-dark-850 border border-slate-800">
                    <span className="text-[10px] text-slate-400">Inbound</span>
                    <div className="font-bold text-white font-mono">{selectedNode.inbound_shipments}</div>
                  </div>
                  <div className="p-2 rounded bg-dark-850 border border-slate-800">
                    <span className="text-[10px] text-slate-400">Outbound</span>
                    <div className="font-bold text-white font-mono">{selectedNode.outbound_shipments}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded bg-dark-850 border border-slate-800">
                  <span className="text-[10px] text-slate-400">Node Inbound CO₂e</span>
                  <div className="text-sm font-bold text-emerald-400 font-mono">
                    {formatNumber(selectedNode.total_co2_kg, 0)} kg
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 leading-relaxed">
                Click any line or glowing pin on the map to inspect route carbon, freight cost, distance, shipment count, and vulnerability rating.
              </p>
            )}
          </div>

          {/* Quick Hub Breakdown */}
          {network && (
            <div className="glass-panel p-4 rounded-xl">
              <h4 className="text-xs font-semibold text-white mb-2">Network Nodes ({network.nodes.length})</h4>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {network.nodes.map(n => (
                  <div
                    key={n.id}
                    onClick={() => {
                      setSelectedNode(n);
                      setSelectedEdge(null);
                    }}
                    className="p-2 rounded bg-dark-850 hover:bg-dark-800 border border-slate-800/80 flex items-center justify-between text-xs cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="font-medium text-slate-200">{n.city}</div>
                      <span className="text-[10px] text-slate-400 capitalize">{n.location_type}</span>
                    </div>
                    <span className="font-mono text-emerald-400 text-[11px]">
                      {formatNumber(n.total_co2_kg / 1000, 1)} t
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
