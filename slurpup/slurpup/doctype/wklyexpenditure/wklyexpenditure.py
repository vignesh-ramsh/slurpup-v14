# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class WklyExpenditure(Document):
    pass


@frappe.whitelist()
def getWklyExpenditure(cookingWeek, vegcombination):
    """Get weekly expenditure data for the given cooking week."""
    all_deliveries = frappe.get_all(
        "Delivery",
        filters=[["cookingweek", "=", cookingWeek]],
        fields=["product", "units", "parent", "customer"],
    )

    purchasedict = {}
    customer_qs = {}

    for delivery in all_deliveries:
        name, quantity, price, recipe, category = frappe.db.get_value(
            "Items", delivery["product"], ["name1", "quantity", "price", "recipe", "category"]
        )

        recipe_name = recipe if recipe else name

        purchasedict.setdefault(category, {})
        if recipe_name not in purchasedict[category]:
            purchasedict[category][recipe_name] = {"DQ": int(quantity) * float(delivery["units"])}
        else:
            purchasedict[category][recipe_name]["DQ"] += int(quantity) * float(delivery["units"])

        customer_qs.setdefault(recipe_name, {})
        customer_qs[recipe_name].setdefault(delivery["customer"], {"DQ": 0})
        customer_qs[recipe_name][delivery["customer"]]["DQ"] += int(quantity) * float(delivery["units"])

    for category in purchasedict:
        for recipe_name in purchasedict[category]:
            if "Broth" not in recipe_name:
                multiplier, adder = frappe.db.get_value("Recipes", recipe_name, ["multiplier", "adder"])
                purchasedict[category][recipe_name]["CQ"] = round(
                    int(purchasedict[category][recipe_name]["DQ"]) * float(multiplier) + float(adder)
                )
            else:
                purchasedict[category][recipe_name]["CQ"] = purchasedict[category][recipe_name]["DQ"]

            purchasedict[category][recipe_name]["CustomerDQs"] = {}
            purchasedict[category][recipe_name]["CustomerCQs"] = {}

            for customer in customer_qs.get(recipe_name, {}):
                if "Broth" not in recipe_name:
                    cq = round(
                        int(customer_qs[recipe_name][customer]["DQ"]) * float(multiplier) + float(adder)
                    )
                else:
                    cq = customer_qs[recipe_name][customer]["DQ"]
                customer_qs[recipe_name][customer]["CQ"] = cq
                purchasedict[category][recipe_name]["CustomerCQs"][customer] = cq
                purchasedict[category][recipe_name]["CustomerDQs"][customer] = (
                    customer_qs[recipe_name][customer]["DQ"]
                )

    veg1, veg2 = vegcombination.split("-")

    for category in purchasedict:
        for recipe_name in purchasedict[category]:
            if "Broth" not in recipe_name:
                CQ = purchasedict[category][recipe_name]["CQ"]
                recipe_doc = frappe.get_doc("Recipes", recipe_name)
                base_quantity = recipe_doc.basequantity
                recipe_items = recipe_doc.recipe
                multiplier = float(CQ) / float(base_quantity)

                raw_items = {}
                for row in recipe_items:
                    req_raw = row.items
                    if req_raw == "Vegetable1":
                        req_raw = veg1
                    elif req_raw == "Vegetable2":
                        req_raw = veg2

                    req_qty = multiplier * float(row.quantity)
                    buying_qty, buying_price, buying_units, buying_cat = frappe.db.get_value(
                        "RawItems", req_raw, ["quantity", "price", "units", "category"]
                    )
                    price_cq = round(
                        (req_qty / float(buying_qty)) * float(buying_price), 2
                    ) if float(buying_qty) else 0

                    raw_items.setdefault(buying_cat, {})[req_raw] = {
                        "CQ": req_qty,
                        "CQprice": price_cq,
                    }
                purchasedict[category][recipe_name]["items"] = raw_items
            else:
                purchasedict[category][recipe_name]["items"] = {}

    meat_total, veg_total, organs_total = {}, {}, {}
    for category in purchasedict:
        meat_total[category] = {}
        organs_total[category] = {}
        for recipe_name in purchasedict[category]:
            items = purchasedict[category][recipe_name].get("items", {})
            for item_cat, item_data in items.items():
                for key, vals in item_data.items():
                    if item_cat == "Meat":
                        target = meat_total[category]
                    elif item_cat == "Organs":
                        target = organs_total[category]
                    elif item_cat == "Vegetables":
                        target = veg_total
                    else:
                        continue
                    if key not in target:
                        target[key] = {"Q": vals["CQ"], "C": vals["CQprice"]}
                    else:
                        target[key]["Q"] += vals["CQ"]
                        target[key]["C"] += vals["CQprice"]

    return {
        "HTML": _printitems(purchasedict),
        "meat": meat_total,
        "veg": veg_total,
        "organs": organs_total,
    }


def _printitems(d, indent=1):
    parts = ["<ul>\n"]
    for k, v in d.items():
        if isinstance(v, dict):
            parts.append(f"<li>{k}:")
            parts.append(_printitems(v))
            parts.append("</li>")
        else:
            parts.append(f"<li>{k}:{v}</li>")
    parts.append("</ul>\n")
    return "\n".join(parts)
