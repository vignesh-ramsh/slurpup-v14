
import json
import frappe
from frappe.utils import today


@frappe.whitelist()
def get(date=None, deliveryagent=None):
    """Fetch delivery child records filtered by date & deliveryagent."""
    date = date or today()
    filters = {"date": date}
    if deliveryagent:
        filters["deliveryagent"] = deliveryagent

    fields = [
        "name", "parent", "customer", "product", "units", "date",
        "packagetype", "packagenos", "deliveryagent", "deliverystatus", "deliverycost",
    ]

    try:
        data = frappe.get_all("Delivery", filters=filters, fields=fields)
        return {"success": True, "count": len(data), "data": data}
    except Exception as e:
        frappe.log_error(message=frappe.get_traceback(), title="get_deliveries API Error")
        return {"success": False, "error": str(e)}


@frappe.whitelist()
def agents():
    """Fetch all delivery partners from Delivery Partners doctype."""
    try:
        partners = frappe.get_all(
            "Delivery Partners",
            fields=["partner_name"],
            order_by="partner_name asc",
        )
        return [p.partner_name for p in partners if p.partner_name]
    except Exception as e:
        frappe.log_error(message=frappe.get_traceback(), title="agents API Error")
        return []


@frappe.whitelist()
def update(updates=None, docnames=None, fields=None):
    """Delivery Bulk Update API."""
    # Parse body for PUT/POST
    if frappe.request and frappe.request.method in ("PUT", "POST"):
        try:
            raw = frappe.request.get_data(as_text=True) or ""
            if raw.strip():
                payload = frappe.parse_json(raw)
                updates = payload.get("updates", updates)
                docnames = payload.get("docnames", docnames)
                fields = payload.get("fields", fields)
        except Exception as e:
            frappe.log_error(str(e), "Delivery Bulk Update: JSON Body Parse Error")

    # Normalize docnames
    if not isinstance(docnames, list):
        if isinstance(docnames, str):
            try:
                docnames = frappe.parse_json(docnames)
            except Exception:
                docnames = [x.strip() for x in docnames.split(",") if x.strip()]

    # Normalize fields
    if not isinstance(fields, dict):
        if isinstance(fields, str):
            try:
                fields = frappe.parse_json(fields)
            except Exception:
                fields = {}

    EDITABLE_FIELDS = {
        "customer", "product", "units", "date", "packagetype",
        "packagenos", "deliveryagent", "deliverystatus",
        "delivery_status", "deliverycost",
    }

    try:
        # Bulk update mode
        if docnames and fields and isinstance(docnames, list) and isinstance(fields, dict):
            valid_fields = {k: v for k, v in fields.items() if k in EDITABLE_FIELDS}

            if not valid_fields:
                return {"success": False, "error": "No valid fields to update."}

            existing_docs = frappe.db.sql_list(
                "SELECT name FROM `tabDelivery` WHERE name IN %s",
                [tuple(docnames)],
            )

            if not existing_docs:
                return {
                    "success": False,
                    "error": "None of the provided documents exist.",
                    "updated_count": 0,
                    "updated": [],
                    "skipped": docnames,
                }

            updated, skipped = [], []
            for name in existing_docs:
                try:
                    frappe.db.set_value("Delivery", name, valid_fields, update_modified=False)
                    updated.append(name)
                except Exception as e:
                    frappe.log_error(f"Failed updating {name}: {str(e)}", "Bulk Update Row Error")
                    skipped.append(name)

            frappe.db.commit()
            skipped.extend([n for n in docnames if n not in existing_docs])

            return {
                "success": True,
                "mode": "bulk",
                "updated_count": len(updated),
                "updated": updated,
                "skipped": skipped,
            }

        # Individual update mode
        elif isinstance(updates, dict):
            updated, skipped = [], []

            for name, field_data in updates.items():
                valid = {k: v for k, v in (field_data or {}).items() if k in EDITABLE_FIELDS}

                if not valid or not frappe.db.exists("Delivery", name):
                    skipped.append(name)
                    continue

                try:
                    frappe.db.set_value("Delivery", name, valid, update_modified=False)
                    updated.append(name)
                except Exception as e:
                    frappe.log_error(f"Failed updating {name}: {str(e)}", "Individual Update Error")
                    skipped.append(name)

            frappe.db.commit()
            return {
                "success": True,
                "mode": "individual",
                "updated_count": len(updated),
                "updated": updated,
                "skipped": skipped,
            }

        else:
            return {"success": False, "error": "No valid update payload received."}

    except Exception as e:
        frappe.db.rollback()
        frappe.log_error(frappe.get_traceback(), "Delivery Bulk Update Error")
        return {"success": False, "error": str(e)}
