"""
GreenLane AI — Network Map API Endpoints
"""

from __future__ import annotations
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List

from app.core.database import get_db
from app.data.city_coords import resolve_city_coords
from app.models.tables import Location, Route, Shipment
from app.schemas.schemas import NetworkData, MapNode, MapEdge

router = APIRouter(prefix="/network", tags=["Network"])


def _calc_shipment_freight_cost(s: Shipment, dataset: str) -> float:
    if dataset == "uploaded" and s.euros is not None and s.euros > 0:
        return float(s.euros)
    w_t = (s.weight_kg or 0.0) / 1000.0
    return w_t * (
        (s.distance_road or 0.0) * 1.20
        + (s.distance_rail or 0.0) * 0.60
        + (s.distance_sea or 0.0) * 0.15
        + (s.distance_air or 0.0) * 4.50
    )


@router.get("", response_model=NetworkData)
def get_network_graph(dataset: str = Query("demo"), db: Session = Depends(get_db)):
    """Return nodes and connected shipment edges for the interactive Leaflet map."""
    shipments = db.query(Shipment).filter(Shipment.dataset == dataset).all()
    locations = db.query(Location).all()
    loc_by_code = {loc.code: loc for loc in locations}

    # Collect active cities and their aggregates
    node_map = {}
    edge_map = {}

    for s in shipments:
        # Destination node
        dest_key = s.destination_city or "Destination"
        dest_loc = loc_by_code.get(s.customer_code)
        if dest_key not in node_map:
            if s.latitude is not None and s.longitude is not None:
                d_lat, d_lng = s.latitude, s.longitude
                d_country = s.destination_country or (dest_loc.country if dest_loc else "Unknown")
                d_type = dest_loc.location_type if dest_loc else "customer"
            elif dest_loc and dest_loc.latitude is not None and dest_loc.longitude is not None:
                d_lat, d_lng = dest_loc.latitude, dest_loc.longitude
                d_country = dest_loc.country or s.destination_country or "Unknown"
                d_type = dest_loc.location_type or "customer"
            else:
                d_lat, d_lng, d_country, d_type = resolve_city_coords(dest_key, default_type="customer")

            node_map[dest_key] = {
                "id": f"node_{dest_key}",
                "code": s.customer_code,
                "name": f"{dest_key} Hub",
                "city": dest_key,
                "country": d_country,
                "latitude": d_lat,
                "longitude": d_lng,
                "location_type": d_type,
                "total_co2_kg": 0.0,
                "inbound_shipments": 0,
                "outbound_shipments": 0,
                "risk_score": dest_loc.risk_score if dest_loc else 0.15,
            }
        node_map[dest_key]["total_co2_kg"] += s.co2_total
        node_map[dest_key]["inbound_shipments"] += 1

        # Origin node
        orig_key = s.origin_city or "Origin"
        orig_loc = loc_by_code.get(s.warehouse_code)
        if orig_key not in node_map:
            if orig_loc and orig_loc.latitude is not None and orig_loc.longitude is not None:
                orig_lat, orig_lng = orig_loc.latitude, orig_loc.longitude
                o_country = orig_loc.country or s.origin_country or "Unknown"
                o_type = orig_loc.location_type or "warehouse"
            else:
                orig_lat, orig_lng, o_country, o_type = resolve_city_coords(orig_key, default_type="warehouse")

            node_map[orig_key] = {
                "id": f"node_{orig_key}",
                "code": s.warehouse_code,
                "name": f"{orig_key} Central DC",
                "city": orig_key,
                "country": o_country,
                "latitude": orig_lat,
                "longitude": orig_lng,
                "location_type": o_type,
                "total_co2_kg": 0.0,
                "inbound_shipments": 0,
                "outbound_shipments": 0,
                "risk_score": orig_loc.risk_score if orig_loc else 0.10,
            }
        node_map[orig_key]["outbound_shipments"] += 1

        # Edge (group by origin -> destination -> primary mode so multi-mode lanes show distinctly)
        pmode = (
            "air" if s.distance_air > 0
            else "sea" if s.distance_sea > 0
            else "rail" if s.distance_rail > 0
            else "road"
        )
        edge_key = f"{orig_key}➔{dest_key}➔{pmode}"
        if edge_key not in edge_map:
            edge_map[edge_key] = {
                "id": f"edge_{orig_key}_{dest_key}_{pmode}",
                "origin_code": s.warehouse_code,
                "origin_name": orig_key,
                "origin_coords": [node_map[orig_key]["latitude"], node_map[orig_key]["longitude"]],
                "destination_code": s.customer_code,
                "destination_name": dest_key,
                "destination_coords": [node_map[dest_key]["latitude"], node_map[dest_key]["longitude"]],
                "primary_mode": pmode,
                "distance_km": round(s.distance_road + s.distance_rail + s.distance_sea + s.distance_air, 1),
                "total_co2_kg": 0.0,
                "shipment_count": 0,
                "risk_score": 0.35 if pmode == "sea" else 0.15 if pmode == "air" else 0.20,
                "freight_cost_eur": 0.0,
            }
        edge_map[edge_key]["total_co2_kg"] += s.co2_total
        edge_map[edge_key]["shipment_count"] += 1
        edge_map[edge_key]["freight_cost_eur"] += _calc_shipment_freight_cost(s, dataset)

    for e in edge_map.values():
        e["total_co2_kg"] = round(e["total_co2_kg"], 2)
        e["freight_cost_eur"] = round(e["freight_cost_eur"], 2)

    nodes = [MapNode(**v) for v in node_map.values()]
    edges = [MapEdge(**v) for v in edge_map.values()]

    return NetworkData(nodes=nodes, edges=edges)
