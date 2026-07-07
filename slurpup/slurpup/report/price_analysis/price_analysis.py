# Copyright (c) 2013, harsha and contributors
# For license information, please see license.txt

import frappe


def execute(filters=None):
    filters = filters or {}
    columns, data = [], []

    if filters:
        return columns, data  # No filter support - show all when no filters

    products = frappe.get_all(
        "Items",
        filters={"enabled": 1},
        fields=["name", "price", "quantity", "recipe"],
        order_by="name",
    )

    for product in products:
        recipe_code = product["recipe"]
        delivery_quantity = product["quantity"]

        if recipe_code:
            recipe_doc = frappe.get_doc("Recipes", recipe_code)
            base_quantity = recipe_doc.basequantity
            recipe_name1 = recipe_doc.name1
            recipe_items = recipe_doc.recipe
            recipe_adder = float(recipe_doc.adder or 0)
            recipe_multiplier = float(recipe_doc.multiplier or 1)

            if recipe_name1 != "FB":
                cooking_quantity = round(
                    (float(delivery_quantity) * recipe_multiplier)
                    + (recipe_adder * recipe_multiplier),
                    1,
                )
            else:
                cooking_quantity = round(float(delivery_quantity) * recipe_multiplier, 1)

            cooking_multiplier = float(cooking_quantity) / float(base_quantity)
            total_cost = 0

            for row in recipe_items:
                req_raw_item = row.items
                req_base_quantity = float(row.quantity)
                req_for_cooking = cooking_multiplier * req_base_quantity

                raw_qty, raw_price = frappe.db.get_value(
                    "RawItems", req_raw_item, ["quantity", "price"]
                )

                if raw_qty and float(raw_qty) != 0:
                    cost = round((req_for_cooking * float(raw_price)) / float(raw_qty), 2)
                else:
                    cost = 0

                total_cost += cost

            product["rawItemCost"] = round(total_cost, 2)
        else:
            product["rawItemCost"] = 0

        product["diff"] = str(round(float(product["price"]) - float(product["rawItemCost"]), 2))

    data = products

    columns = [
        {"label": "Product", "fieldtype": "Data", "fieldname": "name", "width": 400},
        {"label": "Selling Price", "fieldtype": "Data", "fieldname": "price", "width": 200},
        {"label": "RawItem Price", "fieldtype": "Data", "fieldname": "rawItemCost", "width": 200},
        {"label": "Difference", "fieldtype": "Data", "fieldname": "diff", "width": 200},
    ]

    return columns, data
