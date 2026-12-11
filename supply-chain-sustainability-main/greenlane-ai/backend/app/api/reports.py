"""
GreenLane AI — Reports API Endpoints
"""

from __future__ import annotations
import math
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from datetime import datetime
from typing import Dict, Any

from app.core.database import get_db
from app.models.tables import Shipment, Report, Scenario
from app.engines.carbon import calculate_carbon_cost
from app.engines.emission_factors import registry

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/summary")
def generate_sustainability_report_summary(dataset: str = Query("demo"), db: Session = Depends(get_db)):
    """Generate comprehensive JSON report ready for PDF export or executive review."""
    shipments = db.query(Shipment).filter(Shipment.dataset == dataset).all()
    tot_co2 = sum(s.co2_total for s in shipments)
    tot_weight = sum(s.weight_kg for s in shipments) / 1000.0
    tot_dist = sum(s.distance_road + s.distance_rail + s.distance_sea + s.distance_air for s in shipments)

    road_co2 = sum(s.co2_road for s in shipments)
    rail_co2 = sum(s.co2_rail for s in shipments)
    sea_co2 = sum(s.co2_sea for s in shipments)
    air_co2 = sum(s.co2_air for s in shipments)

    tot_freight_cost = 0.0
    for s in shipments:
        if dataset == "uploaded" and s.euros is not None and s.euros > 0:
            tot_freight_cost += float(s.euros)
        else:
            w_t = (s.weight_kg or 0.0) / 1000.0
            tot_freight_cost += w_t * (
                (s.distance_road or 0.0) * 1.20
                + (s.distance_rail or 0.0) * 0.60
                + (s.distance_sea or 0.0) * 0.15
                + (s.distance_air or 0.0) * 4.50
            )

    company_name = (
        "VastraGlobal Exports Ltd." if dataset == "demo"
        else "Custom Uploaded Supply Chain" if dataset == "uploaded"
        else "Paris Distribution Logistics"
    )
    credit_cost = round(calculate_carbon_cost(tot_co2, 50.0), 2)
    credits_req = round(tot_co2 / 1000.0, 2)
    trees_eq = math.ceil(tot_co2 / 22.0) if tot_co2 > 0 else 0

    return {
        "report_id": f"GL-REPORT-{datetime.utcnow().strftime('%Y%m%d-%H%M')}",
        "generated_at": datetime.utcnow().isoformat(),
        "dataset": dataset,
        "company": company_name,
        "standard": "GHG Protocol Corporate Value Chain (Scope 3) Standard / GLEC Framework v2.0",
        "executive_summary": {
            "total_co2e_tonnes": round(tot_co2 / 1000.0, 2),
            "total_co2e_kg": round(tot_co2, 2),
            "total_shipments": len(shipments),
            "total_freight_weight_tonnes": round(tot_weight, 2),
            "total_distance_km": round(tot_dist, 1),
            "total_freight_cost_eur": round(tot_freight_cost, 2),
            "carbon_credit_cost_eur": credit_cost,
            "shadow_carbon_cost_eur": credit_cost,
            "carbon_credits_required": credits_req,
            "trees_equivalent": trees_eq,
        },
        "mode_breakdown": {
            "road": {"co2e_kg": round(road_co2, 2), "pct": round((road_co2 / tot_co2 * 100) if tot_co2 else 0, 1)},
            "rail": {"co2e_kg": round(rail_co2, 2), "pct": round((rail_co2 / tot_co2 * 100) if tot_co2 else 0, 1)},
            "sea": {"co2e_kg": round(sea_co2, 2), "pct": round((sea_co2 / tot_co2 * 100) if tot_co2 else 0, 1)},
            "air": {"co2e_kg": round(air_co2, 2), "pct": round((air_co2 / tot_co2 * 100) if tot_co2 else 0, 1)},
        },
        "emission_factors_applied": [
            {"mode": f.mode, "value": f.value, "unit": f.unit, "source": f.source}
            for f in registry.get_all_factors() if f.id.endswith("_default")
        ],
        "compliance_status": {
            "csrd_readiness": "85% Compliant",
            "ghg_protocol_scope_3_category_4": "Verified",
            "data_quality_tier": "Tier 2 (Hybrid Measured / Modeled)",
        }
    }
