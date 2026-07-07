# slurpup/api/calendar.py

import json
import hashlib
import frappe
from frappe import _
from frappe.utils import getdate, today


def _get_customer_color(customer_name: str) -> str:
    """Generate a consistent color for a customer name."""
    hex_dig = hashlib.md5(customer_name.encode()).hexdigest()
    r = max(80, min(220, int(hex_dig[0:2], 16)))
    g = max(80, min(220, int(hex_dig[2:4], 16)))
    b = max(80, min(220, int(hex_dig[4:6], 16)))
    return f"#{r:02x}{g:02x}{b:02x}"


def _get_dates_for_customer(filter_subscription=None):
    """Build calendar event data from CustomerOrders delivery child rows."""
    filters = {"name": filter_subscription} if filter_subscription else {}
    plans = frappe.get_all("CustomerOrders", filters=filters, fields=["name"])

    all_data = []
    meal_cache: dict = {}

    for plan in plans:
        doc = frappe.get_doc("CustomerOrders", plan.name)
        customer_name = doc.customer

        for delivery in doc.deliveries or []:
            meal = delivery.product
            date = delivery.date
            delivery_quantity = delivery.units
            index_str = f"{delivery_quantity}X{meal}"

            if index_str not in meal_cache:
                product_doc = frappe.get_doc("Items", meal)
                color = product_doc.color
                abbr = frappe.utils.get_abbr(product_doc.name1)
                recipe = product_doc.recipe if product_doc.recipe else abbr
                qty = product_doc.quantity

                if str(delivery_quantity) != "1":
                    code = f"{delivery_quantity}{customer_name[:3]}_{recipe}-{qty}"
                else:
                    code = f"{customer_name[:3]}_{recipe}-{qty}"

                meal_cache[index_str] = code
                meal_cache[f"{index_str}color"] = color
            else:
                code = meal_cache[index_str]
                color = meal_cache[f"{index_str}color"]

            all_data.append({
                "customer": customer_name,
                "start": date,
                "end": date,
                "meal": meal,
                "color": color,
                "productCode": code,
            })

    return all_data


@frappe.whitelist()
def get_events(start, end, filters=None):
    """Returns events for Gantt / Calendar view rendering."""
    filter_subscription = None

    if filters:
        if isinstance(filters, str):
            filters = frappe.parse_json(filters)
        for f in filters:
            if f[1] == "name":
                filter_subscription = f[3]

    return _get_dates_for_customer(filter_subscription)


@frappe.whitelist()
def update_delivery_date(parent, old_date, new_date):
    """Update delivery dates for drag-drop calendar interactions."""
    new_date = getdate(new_date)
    old_date = getdate(old_date)

    if new_date < getdate(today()):
        frappe.throw(_("Cannot schedule delivery for past date"))

    deliveries = frappe.get_all(
        "Delivery",
        filters={"parent": parent, "date": old_date},
        fields=["name"],
    )

    if not deliveries:
        frappe.throw(
            _("No deliveries found for {0} on {1}").format(parent, old_date)
        )

    for d in deliveries:
        doc = frappe.get_doc("Delivery", d.name)
        doc.date = new_date
        doc.save(ignore_permissions=True)

    parent_doc = frappe.get_doc("CustomerOrders", parent)
    parent_doc.save(ignore_permissions=True)
    frappe.db.commit()

    return {
        "success": True,
        "message": _("Updated {0} deliveries from {1} to {2}").format(
            len(deliveries), old_date, new_date
        ),
    }
