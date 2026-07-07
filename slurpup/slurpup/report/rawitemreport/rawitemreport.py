# Copyright (c) 2013, harsha and contributors
# For license information, please see license.txt

import frappe


def execute(filters=None):
    filters = filters or {}
    veg_combination = filters.pop("vegCombination", None)

    columns, data, summary = [], [], None
    raw_item_dict = {}

    if not filters:
        return columns, data, None, None, summary

    for recipe_code, cooking_quantity in filters.items():
        recipe_doc = frappe.get_doc("Recipes", recipe_code)
        base_quantity = recipe_doc.basequantity
        recipe_items = recipe_doc.recipe
        multiplier = float(cooking_quantity) / float(base_quantity)

        for row in recipe_items:
            req_raw_item = row.items
            req_qty = multiplier * float(row.quantity)
            raw_item_dict[req_raw_item] = raw_item_dict.get(req_raw_item, 0) + req_qty

    if veg_combination:
        veg_doc = frappe.get_doc("VegCombinations", veg_combination)
        for placeholder, actual_veg in [("Vegetable1", veg_doc.vegetable1), ("Vegetable2", veg_doc.vegetable2)]:
            if placeholder in raw_item_dict:
                qty = raw_item_dict.pop(placeholder)
                raw_item_dict[actual_veg] = raw_item_dict.get(actual_veg, 0) + qty

    category_totals = {}
    for key, quantity in raw_item_dict.items():
        quantity = round(quantity, 2)
        buying_qty, buying_price, buying_units, buying_category = frappe.db.get_value(
            "RawItems", key, ["quantity", "price", "units", "category"]
        )
        price_for_cq = round((quantity / float(buying_qty)) * float(buying_price), 2) if float(buying_qty) else 0
        data.append({
            "raw_item": key,
            "quantity": str(quantity),
            "price": str(price_for_cq),
            "category": buying_category,
        })
        category_totals[buying_category] = round(
            category_totals.get(buying_category, 0) + price_for_cq, 2
        )

    summary = [
        {"value": v, "label": f"{k} cost (Rs)", "datatype": "Data"}
        for k, v in category_totals.items()
    ]

    columns = [
        {"label": "RawItem", "fieldtype": "Data", "fieldname": "raw_item", "width": 400},
        {"label": "Quantity", "fieldtype": "Data", "fieldname": "quantity", "width": 300},
        {"label": "Price", "fieldtype": "Data", "fieldname": "price", "width": 150},
        {"label": "Category", "fieldtype": "Data", "fieldname": "category", "width": 300},
    ]

    return columns, data, None, None, summary
