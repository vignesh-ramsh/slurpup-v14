import frappe
from frappe.model.document import Document


class ProductionWeeklyOverall(Document):
    pass


def get_weekly_production_data(cookingWeek):
    all_deliveries = frappe.get_all(
        "Delivery",
        filters=[["cookingweek", "=", cookingWeek]],
        fields=["product", "units", "parent"],
    )
    return all_deliveries
