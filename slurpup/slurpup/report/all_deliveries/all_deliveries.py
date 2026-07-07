# Copyright (c) 2013, harsha and contributors
# For license information, please see license.txt

import frappe


def execute(filters=None):
    filters = filters or {}
    columns, data = [], []

    if not filters:
        return columns, data

    filter_ = []

    if "daterange" in filters:
        start_date, end_date = filters["daterange"][0], filters["daterange"][1]
        filter_.append(["date", "between", [start_date, end_date]])
    if "customer" in filters:
        filter_.append(["customer", "=", filters["customer"]])
    if "cookingweek" in filters:
        filter_.append(["cookingweek", "=", filters["cookingweek"]])
    if "product" in filters:
        filter_.append(["product", "=", filters["product"]])
    if "deliveryagent" in filters:
        filter_.append(["deliveryagent", "=", filters["deliveryagent"]])
    if "deliverystatus" in filters:
        filter_.append(["deliverystatus", "=", filters["deliverystatus"]])

    data = frappe.get_all(
        "Delivery",
        filters=filter_,
        fields=["date", "customer", "product", "units", "cookingweek", "deliveryagent", "deliverystatus"],
        order_by="product,date",
    )

    columns = [
        {"label": "Date", "fieldtype": "Date", "fieldname": "date", "width": 100},
        {"label": "Customer", "fieldtype": "Data", "fieldname": "customer", "width": 150},
        {"label": "Product", "fieldtype": "Data", "fieldname": "product", "width": 400},
        {"label": "Units", "fieldtype": "Data", "fieldname": "units", "width": 100},
        {"label": "CW", "fieldtype": "Data", "fieldname": "cookingweek", "width": 100},
        {"label": "Delivery Agent", "fieldtype": "Data", "fieldname": "deliveryagent", "width": 150},
        {"label": "Delivery Status", "fieldtype": "Data", "fieldname": "deliverystatus", "width": 150},
    ]

    return columns, data
