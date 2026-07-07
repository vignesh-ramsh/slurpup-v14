# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

import ast
import frappe
from frappe.model.document import Document

# NOTE: googlemaps and numpy must be listed in requirements.txt
# They are optional integrations; gracefully handled below.


class Customers(Document):
    pass


def _get_gmaps_client():
    """Lazily load and cache the Google Maps client."""
    if not hasattr(frappe.local, "_slurpup_gmaps"):
        try:
            import googlemaps
            api_key = frappe.db.get_single_value("Google Settings", "api_key")
            frappe.local._slurpup_gmaps = googlemaps.Client(key=api_key)
        except Exception as e:
            frappe.log_error(str(e), "Google Maps Client Init")
            frappe.throw("Google Maps client could not be initialised. Check API key.")
    return frappe.local._slurpup_gmaps


@frappe.whitelist()
def find_lat_long_from_address(search_address):
    gmaps = _get_gmaps_client()
    geocodes = gmaps.geocode(search_address)
    return _select_best_geocode(search_address, geocodes)


@frappe.whitelist()
def getDistanceFromSlurpup(customer_lat, customer_long):
    gmaps = _get_gmaps_client()
    slurpup_lat, slurpup_long = frappe.db.get_value(
        "Slurpup Info", "Slurpup Info", ["latitude", "longitude"]
    )
    distance_data = gmaps.distance_matrix(
        (slurpup_lat, slurpup_long), (customer_lat, customer_long), mode="driving"
    )
    distance_m = distance_data["rows"][0]["elements"][0]["distance"]["value"]
    return {
        "slurpup_Lat": slurpup_lat,
        "slurpup_Long": slurpup_long,
        "distance_m": distance_m,
    }


@frappe.whitelist()
def getZapsterRate(customer_dist):
    customer_dist_float = float(customer_dist)
    zapster_rates_doc = frappe.get_doc("ZapsterRates", "zapster_rate_table")

    min_km = min_km_rate = rate_beyond = None
    for t in zapster_rates_doc.get("zapster_rate_table"):
        if t.ratename == "NanoZap":
            min_km = t.minkm
            min_km_rate = t.minkmrate
            rate_beyond = t.ratekm_beyond_min
            break

    if min_km is None:
        frappe.throw("NanoZap rate not configured in ZapsterRates.")

    if customer_dist_float > min_km:
        rate = min_km_rate + (customer_dist_float - min_km) * rate_beyond
    else:
        rate = min_km_rate

    return {"rate": round(rate, 2)}


@frappe.whitelist()
def GenerateGeoJsonCollection(data):
    data = ast.literal_eval(data)
    features = []
    for name, latitude, longitude, markerColor in data:
        features.append({
            "type": "Feature",
            "properties": {"name": name, "popupContent": name},
            "geometry": {"type": "Point", "coordinates": [longitude, latitude]},
        })
    return {"type": "FeatureCollection", "features": features}


def _select_best_geocode(search_address, geocodes):
    """Select the geocode result with the best match for the search address."""
    try:
        import numpy as np
        _USE_NUMPY = True
    except ImportError:
        _USE_NUMPY = False

    all_possibilities = []

    for idx, geocode in enumerate(geocodes):
        address_data = {
            "houseNo": "", "building": "", "road": "",
            "locality": "", "city": "", "state": "", "country": "",
            "pinCode": "", "string_match": 0, "pinCode_match": 0,
            "geocodeIdx": idx,
            "lat": geocode["geometry"]["location"]["lat"],
            "long": geocode["geometry"]["location"]["lng"],
            "formatted_address": geocode["formatted_address"],
            "placeid": geocode["place_id"],
            "location_type": geocode["geometry"]["location_type"],
        }

        found_locality = False
        string_match = 0

        for component in geocode["address_components"]:
            types = component["types"]
            name_long = component["long_name"]
            name_short = component["short_name"]

            if "subpremise" in types:
                address_data["houseNo"] = name_long
                if name_long in search_address:
                    string_match += 1
            elif "premise" in types:
                address_data["building"] = name_long
                if name_long in search_address:
                    string_match += 1
            elif "route" in types:
                address_data["road"] = name_long
                if name_long in search_address:
                    string_match += 1
            elif "sublocality" in types and not found_locality:
                address_data["locality"] = name_short
                if "sublocality_level_1" in types:
                    found_locality = True
            elif "locality" in types:
                address_data["city"] = name_short
                if name_short in search_address:
                    string_match += 1
            elif "administrative_area_level_1" in types:
                address_data["state"] = name_long
                if name_long in search_address:
                    string_match += 1
            elif "country" in types:
                address_data["country"] = name_long
                if name_long in search_address:
                    string_match += 1
            elif "postal_code" in types:
                address_data["pinCode"] = name_short
                if name_short in search_address.replace(" ", ""):
                    string_match += 1
                    address_data["pinCode_match"] = 1

        if address_data["locality"] and address_data["locality"] in search_address:
            string_match += 1
        address_data["string_match"] = string_match
        all_possibilities.append(address_data)

    # Pick best by pincode match, then string match
    pincode_matches = [p for p in all_possibilities if p["pinCode_match"] == 1]

    if not pincode_matches:
        return {"success": 0, "finalLogic": "no PincodeMatch", "all_address_data": all_possibilities}

    if len(pincode_matches) == 1:
        final = pincode_matches[0]
        logic = "only one pinCode match"
    else:
        if _USE_NUMPY:
            import numpy as np
            scores = np.array([p["string_match"] for p in pincode_matches])
            final = pincode_matches[int(np.argmax(scores))]
        else:
            final = max(pincode_matches, key=lambda p: p["string_match"])
        logic = ">1 pincode matches, max string_matches"

    return {
        "lat": final["lat"],
        "long": final["long"],
        "formatted_address": final["formatted_address"],
        "placeid": final["placeid"],
        "location_type": final["location_type"],
        "finalLogic": logic,
        "success": 1,
        "all_address_data": None,
    }
