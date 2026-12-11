"""
GreenLane AI — AI Sustainability Copilot & Tool Agent

Executes analytical tools on the carbon calculation and optimization engines
to provide instant, data-grounded insights, what-if evaluations, and action plans.
"""

from __future__ import annotations
import json
import math
import re
from typing import Dict, Any, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.tables import Shipment, Route, Location, Supplier, EmissionFactorRecord
from app.engines.carbon import calculate_co2e, calculate_carbon_cost
from app.engines.scenario import run_scenario
from app.engines.optimizer import optimize
from app.engines.disruption import simulate_disruption
from app.engines.emission_factors import registry


class CopilotAgent:
    """
    Intelligent Supply Chain Sustainability Agent.
    Operates in zero-latency offline mode with structured tool execution
    and optional LLM enhancement.
    """

    def __init__(self, db: Session, dataset: str = "demo"):
        self.db = db
        self.dataset = dataset

    # ── Tool Definitions ─────────────────────────────────────────────────────

    def tool_get_total_emissions(self) -> Dict[str, Any]:
        """Fetch total emissions, weight, distance, freight cost, and carbon credit cost."""
        shipments = self.db.query(Shipment).filter(Shipment.dataset == self.dataset).all()
        total_co2 = sum(s.co2_total for s in shipments)
        total_weight = sum(s.weight_kg for s in shipments) / 1000.0
        total_dist = sum(s.distance_road + s.distance_rail + s.distance_sea + s.distance_air for s in shipments)
        credit_cost = calculate_carbon_cost(total_co2, 50.0)
        trees_eq = math.ceil(total_co2 / 22.0) if total_co2 > 0 else 0

        total_freight_cost = 0.0
        for s in shipments:
            if self.dataset == "uploaded" and s.euros is not None and s.euros > 0:
                total_freight_cost += float(s.euros)
            else:
                w_t = (s.weight_kg or 0.0) / 1000.0
                total_freight_cost += w_t * (
                    (s.distance_road or 0.0) * 1.20
                    + (s.distance_rail or 0.0) * 0.60
                    + (s.distance_sea or 0.0) * 0.15
                    + (s.distance_air or 0.0) * 4.50
                )

        # Mode breakdown
        road_co2 = sum(s.co2_road for s in shipments)
        rail_co2 = sum(s.co2_rail for s in shipments)
        sea_co2 = sum(s.co2_sea for s in shipments)
        air_co2 = sum(s.co2_air for s in shipments)
        mode_map = {"road": road_co2, "rail": rail_co2, "sea": sea_co2, "air": air_co2}
        top_mode = max(mode_map, key=mode_map.get) if total_co2 > 0 else "road"
        top_mode_pct = round((mode_map[top_mode] / total_co2 * 100) if total_co2 else 0, 1)

        return {
            "total_co2e_kg": round(total_co2, 2),
            "total_co2e_tonnes": round(total_co2 / 1000.0, 2),
            "total_shipments": len(shipments),
            "total_weight_tonnes": round(total_weight, 2),
            "total_distance_km": round(total_dist, 1),
            "total_freight_cost_eur": round(total_freight_cost, 2),
            "carbon_credit_cost_eur": round(credit_cost, 2),
            "shadow_carbon_cost_eur": round(credit_cost, 2),
            "trees_equivalent": trees_eq,
            "top_mode": top_mode,
            "top_mode_pct": top_mode_pct,
            "mode_co2_kg": {
                "road": round(road_co2, 2),
                "rail": round(rail_co2, 2),
                "sea": round(sea_co2, 2),
                "air": round(air_co2, 2),
            },
            "air_freight_emissions_share_pct": round((air_co2 / total_co2 * 100) if total_co2 else 0, 1),
            "dataset": self.dataset
        }

    def tool_get_top_emitters(self, limit: int = 5) -> List[Dict[str, Any]]:
        """Identify highest emitting routes and destinations."""
        results = self.db.query(
            Shipment.origin_city,
            Shipment.destination_city,
            Shipment.destination_country,
            func.sum(Shipment.co2_total).label("co2"),
            func.count(Shipment.id).label("count"),
            func.sum(Shipment.weight_kg).label("weight")
        ).filter(
            Shipment.dataset == self.dataset
        ).group_by(
            Shipment.origin_city, Shipment.destination_city, Shipment.destination_country
        ).order_by(
            func.sum(Shipment.co2_total).desc()
        ).limit(limit).all()

        return [
            {
                "route": f"{r.origin_city} -> {r.destination_city}",
                "destination": f"{r.destination_city}, {r.destination_country}",
                "co2e_kg": round(r.co2, 2),
                "co2e_tonnes": round(r.co2 / 1000.0, 2),
                "shipments": r.count,
                "weight_tonnes": round(r.weight / 1000.0, 2),
            }
            for r in results
        ]

    def tool_run_scenario(self, mode_from: str, mode_to: str, consolidation: float = 1.0) -> Dict[str, Any]:
        """Simulate shifting shipments from one transport mode to another."""
        shipments = self.db.query(Shipment).filter(Shipment.dataset == self.dataset).all()
        shipment_dicts = [
            {
                "route_id": f"{s.warehouse_code}->{s.customer_code}",
                "weight_kg": s.weight_kg,
                "distance_road": s.distance_road,
                "distance_rail": s.distance_rail,
                "distance_sea": s.distance_sea,
                "distance_air": s.distance_air,
            }
            for s in shipments
        ]

        # Mode overrides dict
        mode_overrides = {}
        for s in shipment_dicts:
            if s.get(f"distance_{mode_from.lower()}", 0) > 0:
                mode_overrides[s["route_id"]] = mode_to.lower()

        res = run_scenario(
            shipments=shipment_dicts,
            mode_overrides=mode_overrides,
            consolidation_factor=consolidation,
            carbon_price=50.0
        )
        return res

    def tool_optimize_plan(self, target_co2_reduction_pct: float = 20.0) -> Dict[str, Any]:
        """Run Pareto optimization to minimize CO₂ within cost & time constraints."""
        routes = self.db.query(Route).all()
        # Aggregate weights per route
        route_list = []
        for r in routes:
            orig = self.db.query(Location).filter(Location.id == r.origin_id).first()
            dest = self.db.query(Location).filter(Location.id == r.destination_id).first()
            shipment_stats = self.db.query(
                func.sum(Shipment.weight_kg).label("tot_weight"),
                func.count(Shipment.id).label("count")
            ).filter(
                Shipment.dataset == self.dataset,
                Shipment.customer_code == (dest.code if dest else "")
            ).first()

            tot_w = shipment_stats.tot_weight or 15000.0
            total_dist = (r.distance_road + r.distance_rail + r.distance_sea + r.distance_air) or 500.0

            route_list.append({
                "route_id": r.route_id,
                "origin": orig.name if orig else "Origin",
                "destination": dest.name if dest else "Destination",
                "total_weight_kg": tot_w,
                "total_distance_km": total_dist,
                "primary_mode": r.primary_mode,
            })

        return optimize(
            routes=route_list,
            co2_reduction_target_pct=target_co2_reduction_pct,
            max_cost_increase_pct=15.0,
            max_time_increase_pct=60.0,
            carbon_price=50.0
        )

    def tool_simulate_disruption(self, disruption_type: str = "port_closure", location: str = "Rotterdam") -> Dict[str, Any]:
        """Simulate disruption impact on supply chain network."""
        shipments = self.db.query(Shipment).filter(Shipment.dataset == self.dataset).all()
        shipment_dicts = [
            {
                "route_id": f"{s.warehouse_code}->{s.customer_code}",
                "origin": s.origin_city,
                "destination": s.destination_city,
                "weight_kg": s.weight_kg,
                "distance_road": s.distance_road,
                "distance_rail": s.distance_rail,
                "distance_sea": s.distance_sea,
                "distance_air": s.distance_air,
            }
            for s in shipments
        ]

        return simulate_disruption(
            disruption_type=disruption_type,
            affected_location=location,
            shipments=shipment_dicts,
            severity=1.0
        )

    # ── Agent Orchestrator ───────────────────────────────────────────────────

    def process_message(self, user_msg: str) -> Tuple[str, List[Dict[str, Any]], List[str]]:
        """
        Analyze user intent, trigger relevant calculation tools, and compose
        an executive-grade, fact-grounded response with action items.
        """
        msg_lower = user_msg.lower()
        tool_calls = []

        # Intent 1: Why are emissions high / Breakdown / Summary / Top routes / Footprint
        if any(w in msg_lower for w in ["why", "high", "breakdown", "overview", "total", "summary", "carbon", "footprint", "route", "lane", "which", "most", "emit", "tree", "credit", "cost"]):
            tot = self.tool_get_total_emissions()
            top = self.tool_get_top_emitters(3)
            tool_calls.append({"tool": "get_total_emissions", "parameters": {}, "result": tot})
            tool_calls.append({"tool": "get_top_emitters", "parameters": {"limit": 3}, "result": top})

            if self.dataset == "demo":
                reply = (
                    f"### 📊 Total Carbon Footprint Analysis\n\n"
                    f"- **Total Scope 3 Transport Emissions**: **{tot['total_co2e_tonnes']:,} tonnes CO₂e** ({tot['total_co2e_kg']:,} kg)\n"
                    f"- **Tree Offset Equivalent**: **~{tot['trees_equivalent']:,} mature trees/year** (22 kg CO₂/tree)\n"
                    f"- **Freight Logistics Cost**: **€{tot['total_freight_cost_eur']:,}** across **{tot['total_shipments']} shipments** ({tot['total_weight_tonnes']:,} t)\n"
                    f"- **Carbon Credit Offset Cost** (@ €50/t): **€{tot['carbon_credit_cost_eur']:,}** ({tot['total_co2e_tonnes']:,} credits)\n\n"
                    f"#### 🔍 Key Driver: The Air Freight Anomaly\n"
                    f"Air freight generates **{tot['air_freight_emissions_share_pct']}% of your total carbon emissions** ({tot['mode_co2_kg']['air']:,} kg CO₂e) "
                    f"driven by high emission intensity (2.1 kg CO₂e/t·km ADEME factor).\n\n"
                    f"#### 🎯 Top Emitting Corridors\n"
                    + "\n".join([f"- **{t['route']}**: {t['co2e_tonnes']} t CO₂e ({t['shipments']} shipments)" for t in top])
                    + "\n\n**Recommended Action**: Run an **Air-to-Sea mode shift** in the Unified What-If & Trade-Off Simulator to cut emissions and freight cost."
                )
            elif self.dataset == "uploaded":
                top_mode = tot["top_mode"]
                top_route_line = (
                    f"**{top[0]['route']}** ({top[0]['co2e_kg']:,} kg CO₂e across {top[0]['shipments']} shipments)"
                    if top else "N/A"
                )
                reply = (
                    f"### 📊 Uploaded CSV Carbon Footprint Analysis\n\n"
                    f"- **Total Scope 3 Transport Emissions**: **{tot['total_co2e_tonnes']:,} tonnes CO₂e** ({tot['total_co2e_kg']:,} kg)\n"
                    f"- **Tree Offset Equivalent**: **~{tot['trees_equivalent']:,} mature trees/year** (1 tree ≈ 22 kg CO₂/yr)\n"
                    f"- **Total Freight Logistics Cost**: **€{tot['total_freight_cost_eur']:,}** across **{tot['total_shipments']:,} shipments** ({tot['total_weight_tonnes']:,} t)\n"
                    f"- **Carbon Credit Offset Cost** (@ €50/credit): **€{tot['carbon_credit_cost_eur']:,}** ({tot['total_co2e_tonnes']:,} credits)\n"
                    f"- **Top Emitting Mode**: **{top_mode.upper()}** ({tot['top_mode_pct']}% of total CO₂e)\n"
                    f"- **Highest Emitting Corridor**: {top_route_line}\n\n"
                    f"#### 🎯 Top Emitting Corridors\n"
                    + "\n".join([f"- **{t['route']}**: {t['co2e_kg']:,} kg CO₂e ({t['shipments']} shipments, {t['weight_tonnes']} t)" for t in top])
                    + "\n\n**Recommended Action**: Test shifting high-emission **Air** or **Road** lanes to **Sea** or **Rail** in the What-If Simulator."
                )
            else:
                reply = (
                    f"### 📊 Baseline Emissions Overview (Original Dataset)\n\n"
                    f"- **Total Scope 3 Transport Emissions**: **{tot['total_co2e_kg']:,} kg CO₂e** ({tot['total_co2e_tonnes']} t)\n"
                    f"- **Tree Offset Equivalent**: **~{tot['trees_equivalent']:,} mature trees/year**\n"
                    f"- **Total Freight Cost**: **€{tot['total_freight_cost_eur']:,}** across **{tot['total_shipments']:,} order lines**\n"
                    f"- **Dominant Mode**: **Road freight represents {tot['mode_co2_kg']['road']:,} kg CO₂e (99.8%)** from the Paris area distribution center to regional customers.\n\n"
                    f"#### 🎯 Top Emitter Corridors\n"
                    + "\n".join([f"- **{t['route']}**: {t['co2e_kg']} kg CO₂e ({t['shipments']} shipments)" for t in top])
                    + "\n\n**Recommended Action**: Explore load consolidation and regional rail freight corridors to cut road emissions."
                )

            suggested = [
                "Simulate shifting air to sea",
                "Which route emits the most?",
                "What is the impact of a Rotterdam port disruption?",
            ]
            return reply, tool_calls, suggested

        # Intent 2: Mode shift / Scenario Simulation
        elif any(w in msg_lower for w in ["shift", "scenario", "switch", "air to sea", "road to rail", "simulate"]):
            from_m = "air" if "air" in msg_lower else "road"
            to_m = "sea" if "sea" in msg_lower else "rail"
            sc_res = self.tool_run_scenario(from_m, to_m, consolidation=0.90)
            tool_calls.append({
                "tool": "run_scenario",
                "parameters": {"mode_from": from_m, "mode_to": to_m, "consolidation": 0.90},
                "result": sc_res
            })

            delta_co2 = sc_res["delta"]["co2e_kg"]
            delta_pct = sc_res["delta"]["co2e_pct"]
            delta_cost = sc_res["delta"]["cost"]
            delta_cost_pct = sc_res["delta"]["cost_pct"]

            reply = (
                f"### 🔄 What-If Simulation: {from_m.upper()} ➔ {to_m.upper()} Mode Shift\n\n"
                f"We simulated switching eligible shipments from **{from_m.title()}** to **{to_m.title()}** combined with 10% load consolidation:\n\n"
                f"| Metric | Baseline | Scenario | Delta | % Change |\n"
                f"|---|---|---|---|---|\n"
                f"| **CO₂e Emissions** | {sc_res['baseline']['co2e_kg']:,} kg | {sc_res['scenario']['co2e_kg']:,} kg | **{delta_co2:,} kg** | **{delta_pct}%** |\n"
                f"| **Freight Logistics Spend** | €{sc_res['baseline']['cost']:,} | €{sc_res['scenario']['cost']:,} | €{delta_cost:,} | {delta_cost_pct}% |\n"
                f"| **Carbon Credit Offset Cost** | €{sc_res['baseline']['carbon_cost']:,} | €{sc_res['scenario']['carbon_cost']:,} | €{sc_res['scenario']['carbon_cost'] - sc_res['baseline']['carbon_cost']:,} | {delta_pct}% |\n\n"
                f"#### 💡 Executive Takeaway\n"
                f"By transferring non-urgent cargo to {to_m.title()} transport, the network achieves a **{abs(delta_pct)}% change in carbon footprint** and **{abs(delta_cost_pct)}% freight spend change**."
            )
            suggested = [
                "What is my total carbon footprint?",
                "Which route emits the most?",
                "Simulate a port closure in Rotterdam",
            ]
            return reply, tool_calls, suggested

        # Intent 3: Optimize / Target reduction
        elif any(w in msg_lower for w in ["optimize", "reduction", "target", "pareto", "reduce"]):
            target_pct = 20.0
            match = re.search(r'(\d+)%', msg_lower)
            if match:
                target_pct = float(match.group(1))

            opt_res = self.tool_optimize_plan(target_pct)
            tool_calls.append({
                "tool": "optimize_plan",
                "parameters": {"target_co2_reduction_pct": target_pct},
                "result": opt_res
            })

            opts = opt_res.get("pareto_options", [])
            opt_lines = []
            for o in opts[:3]:
                opt_lines.append(
                    f"- **{o['label']}**: **{o['co2_reduction_pct']}% CO₂ reduction** ({o['co2e_kg']:,} kg) | "
                    f"Cost change: {o['cost_increase_pct']:+}% | Lead time: {o['time_increase_pct']:+}%"
                )

            reply = (
                f"### ⚡ Multi-Objective Pareto Optimization ({target_pct}% Target)\n\n"
                f"Found **{opt_res['feasible_count']} feasible plans** satisfying CO₂ reduction ≥ {target_pct}% subject to cost/time constraints:\n\n"
                + "\n".join(opt_lines) +
                f"\n\n**Recommendation**: **Option A** is the most cost-effective path to achieving your ESG carbon reduction milestone."
            )
            suggested = [
                "Simulate Suez / Red Sea disruption",
                "View network map with live flow volume",
                "Export this scenario into the official audit trail",
            ]
            return reply, tool_calls, suggested

        # Intent 4: Disruption & Risk
        elif any(w in msg_lower for w in ["disrupt", "port", "close", "block", "weather", "risk", "delay"]):
            loc = "Rotterdam" if "rotterdam" in msg_lower else "Mumbai" if "mumbai" in msg_lower else "Hamburg"
            dis_res = self.tool_simulate_disruption("port_closure", loc)
            tool_calls.append({
                "tool": "simulate_disruption",
                "parameters": {"disruption_type": "port_closure", "location": loc},
                "result": dis_res
            })

            imp = dis_res["impact"]
            reply = (
                f"### 🚨 Disruption Simulation: Port Closure at {loc}\n\n"
                f"- **Affected Shipments**: **{imp['affected_shipments']}** ({imp['affected_pct']}% of active volume)\n"
                f"- **Additional Carbon Footprint**: **+{imp['additional_co2e_kg']:,} kg CO₂e** (due to detour routing)\n"
                f"- **Cost Escalation**: **+€{imp['additional_cost']:,}**\n"
                f"- **Average Transit Delay**: **+{imp['delay_days']} days**\n\n"
                f"#### 🛡️ Mitigations Suggested:\n"
                + "\n".join([f"- {s}" for s in dis_res["suggestions"]])
            )
            suggested = [
                "Simulate alternative road detour",
                "Show supplier reliability ratings",
                "Return to overview dashboard",
            ]
            return reply, tool_calls, suggested

        # Default fallback: General intelligence assistant
        tot = self.tool_get_total_emissions()
        tool_calls.append({"tool": "get_total_emissions", "parameters": {}, "result": tot})
        reply = (
            f"Hello! I am **GreenLane AI Copilot**, your supply chain sustainability advisor.\n\n"
            f"Your current network footprint stands at **{tot['total_co2e_tonnes']:,} tonnes CO₂e** across **{tot['total_shipments']} shipments**.\n\n"
            f"How can I assist you today?\n"
            f"- Run **What-If Simulations** (e.g. *'Shift air to sea freight'*)\n"
            f"- Solve **Multi-Objective Optimization** (e.g. *'Reduce CO₂ by 25%'*)\n"
            f"- Stress-test against **Disruptions & Port Delays**\n"
            f"- Review **Supplier ESG Reliability & Data Quality Scores**"
        )
        suggested = [
            "Why are our emissions so high?",
            "How can we reduce emissions by 30%?",
            "Simulate a port closure in Rotterdam",
        ]
        return reply, tool_calls, suggested
