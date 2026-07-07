# Copyright (c) 2013, harsha and contributors
# For license information, please see license.txt

import frappe


def execute(filters=None):
    filters = filters or {}
    results = []
    totals = {}
    units_str_all = {}
    total_prices = {}
    price_table = False
    new_table = []

    if not filters:
        return _columns(), [], None, None, []

    filter_ = []

    if "daterange" in filters:
        start_date, end_date = filters["daterange"][0], filters["daterange"][1]
        filter_.append(["date", "between", [start_date, end_date]])
    if "customer" in filters:
        filter_.append(["customer", "=", filters["customer"]])
    if "cookingweek" in filters:
        filter_.append(["cookingweek", "=", filters["cookingweek"]])
    if "prices" in filters:
        price_table = True

    results = frappe.get_all(
        "Delivery",
        filters=filter_,
        fields=["product", "date", "customer", "units", "packagenos", "packagetype"],
        order_by="product,date",
    )

    for result in results:
        item_details = frappe.db.get_value(
            "Items",
            result["product"],
            ["name1", "quantity", "price", "recipe", "category", "units"],
            as_dict=True,
        )
        if not item_details:
            continue

        name = item_details.name1
        quantity = item_details.quantity
        price = item_details.price
        recipe = item_details.recipe
        units_str = item_details.units

        package_size = None
        if result.get("packagetype"):
            package_size = frappe.db.get_value("PackagingTypes", result["packagetype"], "size")
        result["packagesize"] = package_size

        card_name = recipe if recipe else name

        if card_name not in totals:
            totals[card_name] = int(quantity) * float(result["units"])
            units_str_all[card_name] = units_str
        else:
            totals[card_name] += int(quantity) * float(result["units"])

        result["total"] = int(quantity) * float(result["units"])
        result["totalprice"] = int(price) * float(result["units"])

        if card_name not in total_prices:
            total_prices[card_name] = result["totalprice"]
        else:
            total_prices[card_name] += result["totalprice"]

        dt = frappe.utils.get_datetime(result["date"])
        result["weekday"] = frappe.utils.get_weekday(dt)
        result["recipe"] = recipe
        new_table.append(result)

    # Cooking quantities
    CQs = {}
    all_recipes = frappe.get_all("Recipes", pluck="name")

    for key in totals:
        if key not in all_recipes:
            CQs[key] = int(totals[key])
        else:
            multiplier, adder = frappe.db.get_value("Recipes", key, ["multiplier", "adder"])
            CQs[key] = round((int(totals[key]) * float(multiplier)) + float(adder))

    summary = []
    if not price_table:
        for key in totals:
            string_card = (
                f"{round(totals[key])}/{CQs[key]}"
                if key in CQs else str(round(totals[key]))
            )
            summary.append({
                "value": string_card,
                "label": f"{key} ({units_str_all[key]})",
                "datatype": "Data",
            })
    else:
        for key in total_prices:
            summary.append({
                "value": str(round(total_prices[key])),
                "label": f"{key} (Rs)",
                "datatype": "Data",
            })

    return _columns(), new_table, None, None, summary


def _columns():
    return [
        {"label": "Customer", "fieldtype": "Data", "fieldname": "customer", "width": 200},
        {"label": "Date", "fieldtype": "Data", "fieldname": "date", "width": 100},
        {"label": "Weekday", "fieldtype": "Data", "fieldname": "weekday", "width": 100},
        {"label": "Product", "fieldtype": "Data", "fieldname": "product", "width": 300},
        {"label": "Units", "fieldtype": "Data", "fieldname": "units", "width": 80},
        {"label": "Pack Size", "fieldtype": "Data", "fieldname": "packagesize", "width": 100},
        {"label": "No. of Pack Unit(s)", "fieldtype": "Data", "fieldname": "packagenos", "width": 120},
        {"label": "Recipe", "fieldtype": "Link", "options": "Recipes", "fieldname": "recipe", "width": 120},
    ]
