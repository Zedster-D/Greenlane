"""
GreenLane AI — Shipments CRUD, Upload & Table API Endpoints
"""

from __future__ import annotations
import csv
import io
import re
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.data.city_coords import resolve_city_coords
from app.engines.carbon import calculate_co2e
from app.models.tables import Location, Route, Shipment
from app.schemas.schemas import ShipmentListResponse, ShipmentItem

router = APIRouter(prefix="/shipments", tags=["Shipments"])

MODE_COST_RATES = {"road": 1.20, "rail": 0.60, "sea": 0.15, "air": 4.50}
MODE_TIME_RATES = {"road": 0.02, "rail": 0.03, "sea": 0.06, "air": 0.002}
REQUIRED_CSV_COLUMNS = {
    "order_number",
    "date",
    "origin_city",
    "destination_city",
    "mode",
    "weight_kg",
    "distance_km",
}


def _slug_code(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", (name or "").strip().upper()).strip("_")
    return (cleaned[:24] or "HUB")


def _parse_date(date_str: str) -> datetime:
    raw = (date_str or "").strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%m/%d/%Y", "%Y/%m/%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(raw, fmt)
        except ValueError:
            continue
    return datetime.utcnow()


def _parse_optional_float(val: Optional[str]) -> Optional[float]:
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


@router.post("/upload")
async def upload_shipments_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """
    Ingest a single flat CSV file of shipments, resolve GPS coordinates via
    CITY_COORDS (if lat/lng omitted), calculate Scope 3 CO2e via carbon.py
    and freight cost via standard mode rates, and store under dataset='uploaded'.
    """
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV file is empty or missing a header row.")

    # Normalize column headers
    field_map = {col.strip().lower(): col for col in reader.fieldnames if col}
    missing = REQUIRED_CSV_COLUMNS - set(field_map.keys())
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required CSV columns: {', '.join(sorted(missing))}",
        )

    rows = list(reader)
    if not rows:
        raise HTTPException(status_code=400, detail="CSV file contains no data rows.")

    # Replace previous uploaded dataset shipments & uploaded-only locations/routes
    db.query(Shipment).filter(Shipment.dataset == "uploaded").delete(synchronize_session=False)
    db.query(Route).filter(Route.route_id.like("UPL_%")).delete(synchronize_session=False)
    db.query(Location).filter(Location.code.like("UPL_%")).delete(synchronize_session=False)
    db.commit()

    location_cache: dict[str, Location] = {}
    route_cache: dict[str, Route] = {}
    shipment_batch: list[Shipment] = []
    cities_resolved: set[str] = set()
    warnings: list[str] = []

    total_co2_kg = 0.0
    total_freight_cost_eur = 0.0

    def get_or_create_location(
        city: str,
        lat: Optional[float],
        lng: Optional[float],
        default_type: str,
    ) -> Location:
        code = f"UPL_{_slug_code(city)}"
        if code in location_cache:
            return location_cache[code]

        r_lat, r_lng, r_country, r_type = resolve_city_coords(city, lat=lat, lng=lng, default_type=default_type)
        loc = Location(
            code=code,
            name=f"{city.strip()} ({r_type.title()})",
            city=city.strip(),
            country=r_country,
            latitude=r_lat,
            longitude=r_lng,
            location_type=r_type if default_type == "warehouse" else default_type,
            capacity=50000,
            risk_score=0.15,
        )
        db.add(loc)
        db.flush()
        location_cache[code] = loc
        cities_resolved.add(city.strip())
        return loc

    for idx, raw_row in enumerate(rows, start=2):
        def cell(col_name: str) -> str:
            orig_key = field_map.get(col_name)
            return (raw_row.get(orig_key) or "").strip() if orig_key else ""

        origin_city = cell("origin_city")
        dest_city = cell("destination_city")
        mode = cell("mode").lower()
        if mode in {"ocean", "ship", "maritime"}:
            mode = "sea"
        elif mode in {"truck", "trucking"}:
            mode = "road"
        elif mode in {"flight", "plane"}:
            mode = "air"
        elif mode in {"train"}:
            mode = "rail"

        if mode not in MODE_COST_RATES:
            warnings.append(f"Row {idx}: unsupported mode '{cell('mode')}', defaulted to 'road'.")
            mode = "road"

        weight_kg = _parse_optional_float(cell("weight_kg"))
        distance_km = _parse_optional_float(cell("distance_km"))
        if weight_kg is None or distance_km is None or weight_kg < 0 or distance_km < 0:
            raise HTTPException(
                status_code=400,
                detail=f"Row {idx}: invalid weight_kg or distance_km.",
            )

        if not origin_city or not dest_city:
            raise HTTPException(
                status_code=400,
                detail=f"Row {idx}: origin_city and destination_city are required.",
            )

        order_num_raw = cell("order_number")
        try:
            order_num = int(float(re.sub(r"[^\d.]", "", order_num_raw) or idx))
        except ValueError:
            order_num = idx

        dt = _parse_date(cell("date"))
        month_year = f"{dt.month}-{dt.year}"

        orig_lat = _parse_optional_float(cell("origin_lat"))
        orig_lng = _parse_optional_float(cell("origin_lng"))
        dest_lat = _parse_optional_float(cell("dest_lat"))
        dest_lng = _parse_optional_float(cell("dest_lng"))

        orig_loc = get_or_create_location(origin_city, orig_lat, orig_lng, "warehouse")
        dest_loc = get_or_create_location(dest_city, dest_lat, dest_lng, "customer")

        # Deterministic Scope 3 carbon calculation via carbon.py
        em_res = calculate_co2e(
            weight_kg=weight_kg,
            distance_km=distance_km,
            mode=mode,
            weight_data_quality="MEASURED",
            distance_data_quality="MEASURED" if (dest_lat is not None and dest_lng is not None) else "ESTIMATED",
        )

        # Freight cost: explicit column if provided, else base mode rate formula
        explicit_cost = _parse_optional_float(cell("freight_cost_eur"))
        freight_cost_eur = (
            explicit_cost
            if explicit_cost is not None
            else (weight_kg / 1000.0) * distance_km * MODE_COST_RATES[mode]
        )

        # Upsert Route record
        route_key = f"UPL_{orig_loc.code}_{dest_loc.code}_{mode.upper()}"
        if route_key not in route_cache:
            r_obj = Route(
                route_id=route_key,
                origin_id=orig_loc.id,
                destination_id=dest_loc.id,
                distance_road=distance_km if mode == "road" else 0.0,
                distance_rail=distance_km if mode == "rail" else 0.0,
                distance_sea=distance_km if mode == "sea" else 0.0,
                distance_air=distance_km if mode == "air" else 0.0,
                primary_mode=mode,
                cost_per_tonne_km=MODE_COST_RATES[mode],
                transit_time_hours=distance_km * MODE_TIME_RATES[mode],
                risk_score=0.35 if mode == "sea" else 0.15 if mode == "air" else 0.20,
            )
            db.add(r_obj)
            route_cache[route_key] = r_obj

        s = Shipment(
            order_number=order_num,
            order_line=1,
            date=dt,
            month_year=month_year,
            warehouse_code=orig_loc.code,
            customer_code=dest_loc.code,
            item_code="CUSTOM_CSV",
            units=1.0,
            euros=round(freight_cost_eur, 2),
            weight_kg=weight_kg,
            distance_road=distance_km if mode == "road" else 0.0,
            distance_rail=distance_km if mode == "rail" else 0.0,
            distance_sea=distance_km if mode == "sea" else 0.0,
            distance_air=distance_km if mode == "air" else 0.0,
            co2_road=em_res.co2e_kg if mode == "road" else 0.0,
            co2_rail=em_res.co2e_kg if mode == "rail" else 0.0,
            co2_sea=em_res.co2e_kg if mode == "sea" else 0.0,
            co2_air=em_res.co2e_kg if mode == "air" else 0.0,
            co2_total=em_res.co2e_kg,
            origin_city=origin_city,
            origin_country=orig_loc.country,
            destination_city=dest_city,
            destination_country=dest_loc.country,
            latitude=dest_loc.latitude,
            longitude=dest_loc.longitude,
            data_quality=em_res.data_quality,
            dataset="uploaded",
        )
        shipment_batch.append(s)
        total_co2_kg += em_res.co2e_kg
        total_freight_cost_eur += freight_cost_eur

    db.bulk_save_objects(shipment_batch)
    db.commit()

    return {
        "status": "success",
        "dataset": "uploaded",
        "filename": file.filename,
        "shipments_ingested": len(shipment_batch),
        "total_co2e_kg": round(total_co2_kg, 2),
        "total_co2e_tonnes": round(total_co2_kg / 1000.0, 2),
        "total_freight_cost_eur": round(total_freight_cost_eur, 2),
        "cities_resolved": sorted(cities_resolved),
        "warnings": warnings[:10],
    }


@router.get("", response_model=ShipmentListResponse)
def list_shipments(
    dataset: str = Query("demo"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
    mode: Optional[str] = Query(None, description="road | rail | sea | air"),
    search: Optional[str] = Query(None),
    quality: Optional[str] = Query(None, description="MEASURED | ESTIMATED"),
    db: Session = Depends(get_db)
):
    """Return paginated, filtered shipment ledger."""
    query = db.query(Shipment).filter(Shipment.dataset == dataset)

    if mode:
        m = mode.lower()
        if m == "road":
            query = query.filter(Shipment.distance_road > 0)
        elif m == "rail":
            query = query.filter(Shipment.distance_rail > 0)
        elif m == "sea":
            query = query.filter(Shipment.distance_sea > 0)
        elif m == "air":
            query = query.filter(Shipment.distance_air > 0)

    if quality:
        query = query.filter(Shipment.data_quality == quality.upper())

    if search:
        s_term = f"%{search}%"
        query = query.filter(
            (Shipment.item_code.ilike(s_term)) |
            (Shipment.destination_city.ilike(s_term)) |
            (Shipment.customer_code.ilike(s_term))
        )

    total = query.count()
    shipments = query.order_by(Shipment.id.desc()).offset((page - 1) * page_size).limit(page_size).all()

    items = [
        ShipmentItem(
            id=s.id,
            order_number=s.order_number or 0,
            order_line=s.order_line or 1,
            date=s.date.strftime("%Y-%m-%d") if s.date else "2023-01-01",
            month_year=s.month_year or "",
            warehouse_code=s.warehouse_code or "",
            customer_code=s.customer_code or "",
            item_code=s.item_code or "",
            units=s.units or 0,
            euros=s.euros or 0,
            weight_kg=round(s.weight_kg or 0, 2),
            co2_total=round(s.co2_total or 0, 2),
            co2_road=round(s.co2_road or 0, 2),
            co2_rail=round(s.co2_rail or 0, 2),
            co2_sea=round(s.co2_sea or 0, 2),
            co2_air=round(s.co2_air or 0, 2),
            origin_city=s.origin_city or "",
            destination_city=s.destination_city or "",
            destination_country=s.destination_country or "",
            data_quality=s.data_quality or "ESTIMATED",
            dataset=s.dataset or "demo"
        )
        for s in shipments
    ]

    return ShipmentListResponse(
        total=total,
        page=page,
        page_size=page_size,
        shipments=items
    )
