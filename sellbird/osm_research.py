"""Read up to one Companies page by exact OSM element ID, without AI or web search."""
from datetime import datetime, timezone
import re

import httpx

FIELDS = {
    "Phone": ("phone", "contact:phone", "phone:business"),
    "Mobile": ("mobile", "contact:mobile", "phone:mobile"),
    "WhatsApp": ("whatsapp", "contact:whatsapp"),
    "Email": ("email", "contact:email"),
    "Website": ("website", "contact:website", "url", "contact:url"),
    "Facebook": ("facebook", "contact:facebook"),
    "Instagram": ("instagram", "contact:instagram"),
    "LinkedIn": ("linkedin", "contact:linkedin"),
    "Telegram": ("telegram", "contact:telegram"),
    "Twitter": ("twitter", "contact:twitter"),
    "Fax": ("fax", "contact:fax"),
}


def element_ref(company):
    match = re.fullmatch(r"(?:osm:|https://(?:www\.)?openstreetmap\.org/)"
                         r"(node|way|relation)/([1-9][0-9]{0,18})/?",
                         company.get("external_id") or company.get("source_url") or "")
    return match.groups() if match else None


def details(element):
    tags = element.get("tags", {})
    fields = {}
    for label, keys in FIELDS.items():
        values = dict.fromkeys(tags[k].strip() for k in keys if tags.get(k, "").strip())
        if values:
            fields[label] = " · ".join(values)
    address = tags.get("addr:full") or ", ".join(
        tags[k] for k in ("addr:housenumber", "addr:street", "addr:suburb") if tags.get(k))
    if address:
        fields["Address"] = address
    locality = ", ".join(dict.fromkeys(tags[k] for k in (
        "addr:city", "addr:district", "addr:state", "addr:postcode", "addr:country") if tags.get(k)))
    if locality:
        fields["Locality"] = locality
    for key, label in (("operator", "Operator"), ("opening_hours", "Opening hours")):
        if tags.get(key):
            fields[label] = tags[key]
    if "lat" in element and "lon" in element:
        fields["Coordinates"] = f"{element['lat']}, {element['lon']}"
    return {"fields": fields, "has_contact": bool(fields.keys() & FIELDS.keys()),
            "url": f"https://www.openstreetmap.org/{element['type']}/{element['id']}",
            "checked": datetime.now(timezone.utc).isoformat()}


async def read_companies(companies):
    refs = {c["id"]: element_ref(c) for c in companies}
    elements = {}
    async with httpx.AsyncClient(timeout=25, headers={"User-Agent": "CIT/1.0 (business directory)"}) as client:
        for kind in ("node", "way", "relation"):
            ids = sorted({ref[1] for ref in refs.values() if ref and ref[0] == kind})
            if not ids:
                continue
            response = await client.get(f"https://api.openstreetmap.org/api/0.6/{kind}s.json",
                                        params={kind + "s": ",".join(ids)})
            response.raise_for_status()
            for el in response.json()["elements"]:
                if el.get("visible", True):
                    elements[(el["type"], str(el["id"]))] = el
    results = {}
    for c in companies:
        el = elements.get(refs[c["id"]])
        if not el:
            continue
        names = [el.get("tags", {}).get(k, "").strip().casefold() for k in ("name", "name:en")]
        name = (c.get("name") or "").strip().casefold()
        if name and name in names:
            results[c["id"]] = details(el)
    return results
