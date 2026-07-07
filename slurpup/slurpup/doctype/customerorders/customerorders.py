# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

import json
import frappe
from frappe.model.document import Document


class CustomerOrders(Document):

    def validate(self):
        if not self.deliveryagent:
            self.deliveryagent = (
                frappe.db.get_value("Customers", self.customer, "delivery_partner")
                or "Umapathy"
            )

        for delivery in self.deliveries or []:
            if not delivery.deliveryagent:
                delivery.deliveryagent = self.deliveryagent


@frappe.whitelist()
def get_events(start, end, filters=None):
    """Returns events for Calendar view rendering."""
    # Delegate to the api module
    from slurpup.api.calendar import get_events as _get_events
    return _get_events(start, end, filters)


@frappe.whitelist()
def get_cookingWeeks(month):
    return frappe.get_all(
        "WeekDef",
        filters={"month": month},
        fields=["name", "startdate", "enddate"],
    )


@frappe.whitelist()
def get_Order_No(customer, month, year, order_type):
    orders = frappe.get_all(
        "CustomerOrders",
        filters={
            "monthtext": month,
            "year": year,
            "customer": customer,
            "ordertype": order_type,
        },
    )
    return len(orders) + 1


@frappe.whitelist()
def updateSubscriptionDetails(customer, newText):
    frappe.db.set_value("Customers", customer, "subscription_details", newText)
    frappe.db.commit()
    return {"success": 1}


@frappe.whitelist()
def getSubscriptionDetails(customer):
    return frappe.db.get_value("Customers", customer, "subscription_details")
