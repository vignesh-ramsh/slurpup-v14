
import calendar
import frappe
from frappe import _
from typing import Dict, Any, Optional
from datetime import datetime, date

CATEGORY_SORT_ORDER: Dict[str, int] = {}


def _get_month_token(month_str: Optional[str]) -> str:
    if not month_str:
        return date.today().strftime("%b")

    month_str = month_str.strip()
    for fmt in ("%B %Y", "%b %Y", "%B", "%b"):
        try:
            return datetime.strptime(month_str, fmt).strftime("%b")
        except Exception:
            pass

    return date.today().strftime("%b")


def _get_month_range_from_weekdef(month_str: Optional[str]):
    month_token = _get_month_token(month_str)
    today_date = date.today()
    extracted_year = None

    if month_str:
        for fmt in ("%B %Y", "%b %Y"):
            try:
                extracted_year = datetime.strptime(month_str.strip(), fmt).year
                break
            except Exception:
                pass

    if not extracted_year:
        extracted_year = today_date.year

    display_month = f"{month_token} {extracted_year}"

    week_rows = frappe.get_all(
        "WeekDef",
        filters={"month": month_token, "year": extracted_year, "weekno": ["!=", "0"]},
        fields=["startdate", "enddate"],
        order_by="startdate asc",
    )

    if not week_rows:
        month_num = datetime.strptime(month_token, "%b").month
        last_day = calendar.monthrange(extracted_year, month_num)[1]
        return (
            f"{extracted_year}-{month_num:02d}-01",
            f"{extracted_year}-{month_num:02d}-{last_day:02d}",
            display_month,
        )

    start_date = week_rows[0]["startdate"].strftime("%Y-%m-%d")
    end_date = week_rows[-1]["enddate"].strftime("%Y-%m-%d")
    return start_date, end_date, display_month


@frappe.whitelist()
def get_stats(month: Optional[str] = None, category: str = "all"):
    """Return production quantities grouped by recipe for a month."""
    start_date, end_date, display_month = _get_month_range_from_weekdef(month)

    deliveries = frappe.get_all(
        "Delivery",
        filters=[["date", ">=", start_date], ["date", "<=", end_date]],
        fields=["product", "units"],
    )

    if not deliveries:
        return {"month": display_month, "category": category, "data": []}

    product_names = sorted({d.get("product") for d in deliveries if d.get("product")})
    if not product_names:
        return {"month": display_month, "category": category, "data": []}

    items = frappe.get_all(
        "Items",
        filters=[["name", "in", product_names]],
        fields=["name", "name1", "quantity", "recipe", "category", "units"],
    )
    item_map: Dict[str, Dict[str, Any]] = {it["name"]: it for it in items}

    recipe_buckets: Dict[str, Dict[str, Any]] = {}
    for d in deliveries:
        prod = d.get("product")
        units_delivered = d.get("units") or 0

        if not prod or prod not in item_map:
            continue

        item = item_map[prod]
        try:
            qty_per_unit = float(item.get("quantity") or 0)
        except Exception:
            qty_per_unit = 0.0
        try:
            units_f = float(units_delivered)
        except Exception:
            units_f = 0.0

        delivered_amount = qty_per_unit * units_f
        recipe_key = item.get("recipe") or item.get("name")

        if recipe_key not in recipe_buckets:
            recipe_buckets[recipe_key] = {
                "delivered_qty": 0.0,
                "categories": set(),
                "example_item_name": item.get("name"),
                "example_item_name1": item.get("name1") or item.get("name"),
                "units": item.get("units") or "",
            }

        recipe_buckets[recipe_key]["delivered_qty"] += delivered_amount
        cat = (item.get("category") or "").strip()
        if cat:
            recipe_buckets[recipe_key]["categories"].add(cat)

    if category and category.lower() != "all":
        cat_lower = category.strip().lower()
        recipe_buckets = {
            k: v for k, v in recipe_buckets.items()
            if cat_lower in {c.lower() for c in v.get("categories", set())}
        }

    if not recipe_buckets:
        return {"month": display_month, "category": category, "data": []}

    recipes_rows = frappe.get_all(
        "Recipes",
        filters=[["name", "in", list(recipe_buckets.keys())]],
        fields=["name", "name1", "multiplier", "adder"],
    )
    recipes_map = {r["name"]: r for r in recipes_rows}

    data_list = []
    for rkey, bucket in recipe_buckets.items():
        delivered = bucket.get("delivered_qty", 0.0)

        if rkey in recipes_map:
            row = recipes_map[rkey]
            recipe_name = row.get("name1") or rkey
            try:
                multiplier = float(row.get("multiplier") or 1.0)
            except Exception:
                multiplier = 1.0
            try:
                adder = float(row.get("adder") or 0.0)
            except Exception:
                adder = 0.0
        else:
            recipe_name = bucket.get("example_item_name1") or rkey
            multiplier, adder = 1.0, 0.0

        production_qty = round((delivered * multiplier) + adder)
        categories = bucket.get("categories") or set()
        cat_value = next(iter(categories)) if categories else ""

        data_list.append({
            "recipe": rkey,
            "recipe_name": recipe_name,
            "delivered_qty": int(round(delivered)),
            "production_qty": int(production_qty),
            "category": cat_value,
            "units": bucket.get("units") or "",
        })

    def _sort_key(e):
        cat = (e.get("category") or "").strip()
        empty_flag = 1 if not cat else 0
        sort_order = CATEGORY_SORT_ORDER.get(cat) if cat else None
        if sort_order is not None:
            return (0, sort_order, e.get("recipe_name", "").lower())
        return (empty_flag, e.get("recipe_name", "").lower())

    data_list.sort(key=_sort_key)

    return {
        "month": display_month,
        "category": category,
        "start_date": start_date,
        "end_date": end_date,
        "data": data_list,
    }
