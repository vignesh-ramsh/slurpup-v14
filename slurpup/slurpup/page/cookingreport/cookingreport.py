import json
import frappe


@frappe.whitelist()
def getWklyQuantities(filtervals):
    filter_vals = frappe.parse_json(filtervals)

    vegCombination = filter_vals.pop("vegCombination", None)
    vegetable1 = vegetable2 = None
    if vegCombination:
        vegetable1, vegetable2 = vegCombination.split("-")

    weekName = filter_vals.pop("CQ", None)

    all_recipes = frappe.get_all("Recipes", pluck="name")
    recipe_type_map = frappe.get_all("Recipes", fields=["name", "type"])
    type_dict = {r["name"]: (r["type"] or "").strip().upper() for r in recipe_type_map}

    type_priority = {"REGULAR": 1, "CUSTOMISED": 2, "BONE BROTH": 3, "TREATS": 4}
    valid_recipes = [k for k in filter_vals if k in all_recipes]
    valid_recipes.sort(key=lambda x: type_priority.get(type_dict.get(x, ""), 999))

    CQ_recipe_quantities = {}

    for recipe_code in valid_recipes:
        cooking_quantity = filter_vals[recipe_code]
        recipe_doc = frappe.get_doc("Recipes", recipe_code)
        base_quantity = recipe_doc.basequantity
        recipe_items = recipe_doc.recipe
        multiplier = float(cooking_quantity) / float(base_quantity)

        CQ_recipe_quantities[recipe_code] = {}
        for item_row in recipe_items:
            if vegCombination:
                if item_row.items == "Vegetable1":
                    req_item = vegetable1
                elif item_row.items == "Vegetable2":
                    req_item = vegetable2
                else:
                    req_item = item_row.items
            else:
                req_item = item_row.items

            qty = round(multiplier * float(item_row.quantity))
            CQ_recipe_quantities[recipe_code][req_item] = qty

    all_recipes_tables = []
    recipe_table_names = list(CQ_recipe_quantities.keys())

    for recipe_code, items in CQ_recipe_quantities.items():
        recipe_table = []
        for item, qty in items.items():
            item_units = frappe.db.get_value("RawItems", item, "units")
            recipe_table.append([item, f"{qty} ({item_units})"])
        all_recipes_tables.append(recipe_table)

    return {
        "allTables": all_recipes_tables,
        "tablenames": recipe_table_names,
        "weekName": weekName,
    }
