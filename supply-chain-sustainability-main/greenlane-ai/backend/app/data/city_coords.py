"""
GreenLane AI — Built-in City-to-GPS Lookup Dictionary

Provides deterministic geocoding for 85+ major Indian and global logistics hubs,
seaports, inland container depots, and distribution gateways so uploaded CSVs
without lat/lng columns render accurately on the Leaflet Network Map.
"""

from __future__ import annotations
from typing import Optional, Tuple

# city_lower -> (latitude, longitude, country, location_type)
CITY_COORDS: dict[str, Tuple[float, float, str, str]] = {
    # ── Indian Logistics Hubs, Manufacturing Clusters & Ports ────────────────
    "bengaluru": (12.9716, 77.5946, "India", "warehouse"),
    "bangalore": (12.9716, 77.5946, "India", "warehouse"),
    "mumbai": (19.0760, 72.8777, "India", "port"),
    "nhava sheva": (18.9498, 72.9515, "India", "port"),
    "jnpt": (18.9498, 72.9515, "India", "port"),
    "chennai": (13.0827, 80.2707, "India", "port"),
    "delhi": (28.6139, 77.2090, "India", "warehouse"),
    "new delhi": (28.6139, 77.2090, "India", "warehouse"),
    "kolkata": (22.5726, 88.3639, "India", "port"),
    "hyderabad": (17.3850, 78.4867, "India", "warehouse"),
    "pune": (18.5204, 73.8567, "India", "factory"),
    "ahmedabad": (23.0225, 72.5714, "India", "warehouse"),
    "mundra": (22.8395, 69.7241, "India", "port"),
    "tirupur": (11.1085, 77.3411, "India", "factory"),
    "coimbatore": (11.0168, 76.9558, "India", "factory"),
    "kochi": (9.9312, 76.2673, "India", "port"),
    "cochin": (9.9312, 76.2673, "India", "port"),
    "visakhapatnam": (17.6868, 83.2185, "India", "port"),
    "vizag": (17.6868, 83.2185, "India", "port"),
    "surat": (21.1702, 72.8311, "India", "factory"),
    "jaipur": (26.9124, 75.7873, "India", "warehouse"),
    "tuticorin": (8.7642, 78.1348, "India", "port"),
    "thoothukudi": (8.7642, 78.1348, "India", "port"),
    "kandla": (23.0333, 70.2167, "India", "port"),
    "haldia": (22.0667, 88.0698, "India", "port"),
    "hazira": (21.0954, 72.6422, "India", "port"),
    "ennore": (13.2146, 80.3204, "India", "port"),
    "kattupalli": (13.3095, 80.3422, "India", "port"),
    "paradip": (20.3167, 86.6167, "India", "port"),
    "mormugao": (15.4090, 73.8010, "India", "port"),
    "mangalore": (12.9141, 74.8560, "India", "port"),
    "ludhiana": (30.9010, 75.8573, "India", "factory"),
    "nagpur": (21.1458, 79.0882, "India", "warehouse"),
    "indore": (22.7196, 75.8577, "India", "warehouse"),
    "noida": (28.5355, 77.3910, "India", "warehouse"),
    "gurugram": (28.4595, 77.0266, "India", "warehouse"),
    "gurgaon": (28.4595, 77.0266, "India", "warehouse"),
    "vadodara": (22.3072, 73.1812, "India", "factory"),
    "kanpur": (26.4499, 80.3319, "India", "factory"),
    "lucknow": (26.8467, 80.9462, "India", "warehouse"),
    "bhopal": (23.2599, 77.4126, "India", "warehouse"),
    "chandigarh": (30.7333, 76.7794, "India", "warehouse"),
    "guwahati": (26.1445, 91.7362, "India", "warehouse"),
    "patna": (25.5941, 85.1376, "India", "warehouse"),

    # ── Europe Logistics Hubs & Ports ────────────────────────────────────────
    "rotterdam": (51.9244, 4.4777, "Netherlands", "port"),
    "amsterdam": (52.3676, 4.9041, "Netherlands", "warehouse"),
    "hamburg": (53.5511, 9.9937, "Germany", "port"),
    "frankfurt": (50.1109, 8.6821, "Germany", "warehouse"),
    "berlin": (52.5200, 13.4050, "Germany", "customer"),
    "munich": (48.1351, 11.5820, "Germany", "customer"),
    "duisburg": (51.4344, 6.7623, "Germany", "warehouse"),
    "bremen": (53.0793, 8.8017, "Germany", "port"),
    "antwerp": (51.2194, 4.4025, "Belgium", "port"),
    "london": (51.5074, -0.1278, "United Kingdom", "customer"),
    "felixstowe": (51.9617, 1.3512, "United Kingdom", "port"),
    "southampton": (50.9097, -1.4044, "United Kingdom", "port"),
    "manchester": (53.4808, -2.2426, "United Kingdom", "customer"),
    "paris": (48.8566, 2.3522, "France", "warehouse"),
    "le havre": (49.4944, 0.1079, "France", "port"),
    "marseille": (43.2965, 5.3698, "France", "port"),
    "lyon": (45.7640, 4.8357, "France", "customer"),
    "chalons-en-champagne": (48.9560, 4.3630, "France", "warehouse"),
    "montmirail": (48.8710, 3.5410, "France", "warehouse"),
    "milan": (45.4642, 9.1900, "Italy", "customer"),
    "genoa": (44.4056, 8.9463, "Italy", "port"),
    "barcelona": (41.3874, 2.1686, "Spain", "port"),
    "valencia": (39.4699, -0.3763, "Spain", "port"),
    "madrid": (40.4168, -3.7038, "Spain", "customer"),
    "zurich": (47.3769, 8.5417, "Switzerland", "customer"),
    "warsaw": (52.2297, 21.0122, "Poland", "warehouse"),
    "gdansk": (54.3520, 18.6466, "Poland", "port"),
    "gothenburg": (57.7089, 11.9746, "Sweden", "port"),
    "piraeus": (37.9430, 23.6465, "Greece", "port"),
    "istanbul": (41.0082, 28.9784, "Turkey", "port"),

    # ── Middle East & Africa ─────────────────────────────────────────────────
    "dubai": (25.2048, 55.2708, "UAE", "port"),
    "jebel ali": (24.9857, 55.0273, "UAE", "port"),
    "abu dhabi": (24.4539, 54.3773, "UAE", "port"),
    "doha": (25.2854, 51.5310, "Qatar", "port"),
    "jeddah": (21.4858, 39.1925, "Saudi Arabia", "port"),
    "riyadh": (24.7136, 46.6753, "Saudi Arabia", "warehouse"),
    "cairo": (30.0444, 31.2357, "Egypt", "warehouse"),
    "port said": (31.2653, 32.3019, "Egypt", "port"),
    "suez": (29.9668, 32.5498, "Egypt", "port"),
    "durban": (-29.8587, 31.0218, "South Africa", "port"),
    "tangier": (35.7595, -5.8340, "Morocco", "port"),

    # ── Asia-Pacific ─────────────────────────────────────────────────────────
    "singapore": (1.3521, 103.8198, "Singapore", "port"),
    "port klang": (3.0005, 101.3928, "Malaysia", "port"),
    "bangkok": (13.7563, 100.5018, "Thailand", "warehouse"),
    "laem chabang": (13.0810, 100.8830, "Thailand", "port"),
    "jakarta": (-6.2088, 106.8456, "Indonesia", "port"),
    "ho chi minh city": (10.8231, 106.6297, "Vietnam", "port"),
    "manila": (14.5995, 120.9842, "Philippines", "port"),
    "shanghai": (31.2304, 121.4737, "China", "port"),
    "ningbo": (29.8683, 121.5440, "China", "port"),
    "shenzhen": (22.5431, 114.0579, "China", "port"),
    "qingdao": (36.0671, 120.3826, "China", "port"),
    "tianjin": (39.3434, 117.3616, "China", "port"),
    "hong kong": (22.3193, 114.1694, "China", "port"),
    "busan": (35.1796, 129.0756, "South Korea", "port"),
    "seoul": (37.5665, 126.9780, "South Korea", "customer"),
    "tokyo": (35.6762, 139.6503, "Japan", "port"),
    "yokohama": (35.4437, 139.6380, "Japan", "port"),
    "osaka": (34.6937, 135.5023, "Japan", "port"),
    "kaohsiung": (22.6273, 120.3014, "Taiwan", "port"),
    "colombo": (6.9271, 79.8612, "Sri Lanka", "port"),
    "chittagong": (22.3569, 91.7832, "Bangladesh", "port"),
    "dhaka": (23.8103, 90.4125, "Bangladesh", "factory"),
    "karachi": (24.8607, 67.0011, "Pakistan", "port"),
    "sydney": (-33.8688, 151.2093, "Australia", "port"),
    "melbourne": (-37.8136, 144.9631, "Australia", "port"),
    "auckland": (-36.8509, 174.7645, "New Zealand", "port"),

    # ── Americas ─────────────────────────────────────────────────────────────
    "new york": (40.7128, -74.0060, "United States", "port"),
    "newark": (40.7357, -74.1724, "United States", "port"),
    "los angeles": (34.0522, -118.2437, "United States", "port"),
    "long beach": (33.7701, -118.1937, "United States", "port"),
    "savannah": (32.0809, -81.0912, "United States", "port"),
    "houston": (29.7604, -95.3698, "United States", "port"),
    "chicago": (41.8781, -87.6298, "United States", "warehouse"),
    "seattle": (47.6062, -122.3321, "United States", "port"),
    "miami": (25.7617, -80.1918, "United States", "port"),
    "san francisco": (37.7749, -122.4194, "United States", "port"),
    "vancouver": (49.2827, -123.1207, "Canada", "port"),
    "toronto": (43.6532, -79.3832, "Canada", "warehouse"),
    "montreal": (45.5017, -73.5673, "Canada", "port"),
    "mexico city": (19.4326, -99.1332, "Mexico", "warehouse"),
    "santos": (-23.9608, -46.3336, "Brazil", "port"),
}

FALLBACK_COORDS: Tuple[float, float, str, str] = (20.5937, 78.9629, "Global", "warehouse")


def resolve_city_coords(
    city: str,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    default_type: str = "warehouse",
) -> Tuple[float, float, str, str]:
    """
    Resolve (latitude, longitude, country, location_type) for a city.
    Uses explicit CSV coordinates when valid, otherwise checks CITY_COORDS,
    falling back safely so the Leaflet map never crashes on unknown cities.
    """
    clean_city = (city or "").strip().lower()
    lookup = CITY_COORDS.get(clean_city)

    if lookup is None and clean_city:
        # Partial match fallback (e.g., "Mumbai Port" -> "mumbai")
        for key, val in CITY_COORDS.items():
            if key in clean_city or clean_city in key:
                lookup = val
                break

    if lat is not None and lng is not None:
        country = lookup[2] if lookup else "Custom"
        loc_type = lookup[3] if lookup else default_type
        return (float(lat), float(lng), country, loc_type)

    if lookup:
        return lookup

    # Deterministic slight jitter around fallback based on city name hash so unknown cities don't stack on one pixel
    if clean_city:
        h = sum(ord(c) for c in clean_city)
        lat_offset = ((h % 19) - 9) * 0.35
        lng_offset = (((h * 7) % 19) - 9) * 0.35
        return (FALLBACK_COORDS[0] + lat_offset, FALLBACK_COORDS[1] + lng_offset, "Unknown", default_type)

    return FALLBACK_COORDS
