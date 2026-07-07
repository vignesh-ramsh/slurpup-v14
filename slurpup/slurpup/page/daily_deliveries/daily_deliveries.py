import datetime
import frappe


@frappe.whitelist()
def get_daily_deliveries(dateString):
    y, m, d = dateString.split("-")
    date = datetime.date(int(y), int(m), int(d))

    data = frappe.get_all(
        "Delivery",
        filters={"date": date},
        fields=[
            "name", "customer", "product", "units", "packagetype",
            "packagenos", "deliveryagent", "deliverystatus", "deliverycost",
        ],
        order_by="customer",
    )

    return [[row[key] for key in row] for row in data]


@frappe.whitelist()
def get_chart_data(dateString):
    y, m, d = dateString.split("-")
    start_date = f"{y}-{m}-01"
    filter_ = [["date", "between", [start_date, dateString]]]

    data_agent = frappe.get_all(
        "Delivery", filter_, ["count(name) as count", "deliveryagent"], group_by="deliveryagent"
    )
    data_status = frappe.get_all(
        "Delivery", filter_, ["count(name) as count", "deliverystatus"], group_by="deliverystatus"
    )
    return {"DA": data_agent, "DS": data_status}


@frappe.whitelist()
def get_options_Dlvry_agent_status():
    deliveryagent_options = []
    deliverystatus_options = []

    for field in frappe.get_meta("Delivery").get("fields"):
        if field.fieldname == "deliveryagent" and field.options:
            deliveryagent_options = [o for o in field.options.split("\n") if o.strip()]
        if field.fieldname == "deliverystatus" and field.options:
            deliverystatus_options = [o for o in field.options.split("\n") if o.strip()]

    return {"DA": deliveryagent_options, "DS": deliverystatus_options}


@frappe.whitelist()
def update_deliveries(data):
    """Bulk update delivery records from the daily deliveries page."""
    data_list = frappe.parse_json(data)

    for row in data_list:
        dlvry_name = row[1]["content"]
        dlvry_agent = row[7]["content"]
        dlvry_status = row[8]["content"]
        dlvry_cost = row[9]["content"]

        updates = {}
        current = frappe.db.get_value(
            "Delivery", dlvry_name, ["deliveryagent", "deliverystatus", "deliverycost"], as_dict=True
        )
        if not current:
            continue

        if current.deliveryagent != dlvry_agent:
            updates["deliveryagent"] = dlvry_agent
        if current.deliverystatus != dlvry_status:
            updates["deliverystatus"] = dlvry_status
        if current.deliverycost != dlvry_cost:
            updates["deliverycost"] = dlvry_cost

        if updates:
            frappe.db.set_value("Delivery", dlvry_name, updates, update_modified=False)

    frappe.db.commit()
    return 1
