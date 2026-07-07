
import frappe
from frappe.utils import getdate, today, add_days
from collections import defaultdict

DELIVERY_FIELDS = ["parent", "customer", "date", "product", "units"]
CUSTOMER_FIELDS = ["name", "email", "phone_no", "discount_percentage", "delivery_charge"]


@frappe.whitelist()
def create_invoices(docnames):
    """Create Invoices from Delivery child table rows for given CustomerOrders docnames."""
    if isinstance(docnames, str):
        docnames = frappe.parse_json(docnames)

    docnames = [d.strip() for d in docnames if d and d.strip()]
    if not docnames:
        frappe.throw("No valid Delivery Orders provided.")

    created_invoices = []
    debug_logs = []
    order_invoice_map = {}

    # Bulk fetch deliveries
    deliveries = frappe.db.sql(
        f"SELECT {', '.join(DELIVERY_FIELDS)} FROM `tabDelivery` "
        f"WHERE parent IN ({', '.join(['%s'] * len(docnames))})",
        tuple(docnames),
        as_dict=True,
    )
    debug_logs.append(f"Total delivery rows fetched: {len(deliveries)}")

    if not deliveries:
        return {"status": "error", "message": "No Delivery records found", "debug": debug_logs}

    # Bulk fetch customers
    customers = list({d["customer"] for d in deliveries if d.get("customer")})
    customer_map = {}
    if customers:
        customer_data = frappe.get_all(
            "Customers",
            filters={"name": ["in", customers]},
            fields=CUSTOMER_FIELDS,
        )
        customer_map = {c["name"]: c for c in customer_data}
    debug_logs.append(f"Customers fetched: {list(customer_map.keys())}")

    # Group by (customer, month, subscription)
    grouped: dict = defaultdict(list)
    for d in deliveries:
        try:
            key = (d["customer"], getdate(d["date"]).strftime("%b%Y"), d["parent"])
            grouped[key].append(d)
        except Exception as e:
            frappe.log_error(f"Grouping error for {d}: {e}", "Invoice Creation Debug")

    # Create invoices
    for (cust_name, month_str, subscription), delivery_rows in grouped.items():
        try:
            cust_info = customer_map.get(cust_name, {})

            product_map: dict = defaultdict(float)
            for row in delivery_rows:
                if row.get("product") and row.get("units"):
                    try:
                        product_map[row["product"]] += float(row["units"])
                    except Exception:
                        pass

            if not product_map:
                continue

            invoice_items = []
            for product, quantity in product_map.items():
                price = frappe.db.get_value("Items", product, "price") or 0
                invoice_items.append({
                    "product": product,
                    "quantity": quantity,
                    "price": price,
                    "amount": float(price) * float(quantity),
                })

            unique_dates = {getdate(d["date"]) for d in delivery_rows}
            no_of_deliveries = len(unique_dates)
            cost_per_delivery = float(cust_info.get("delivery_charge") or 0)
            total_delivery_charge = cost_per_delivery * no_of_deliveries

            invoice_doc = frappe.get_doc({
                "doctype": "Invoice",
                "subscription": subscription,
                "month": month_str,
                "customer": cust_name,
                "phoneno": cust_info.get("phone_no"),
                "email": cust_info.get("email"),
                "invoice_date": today(),
                "due_date": add_days(today(), 7),
                "discount_percentage": cust_info.get("discount_percentage", 0),
                "items": invoice_items,
                "deliverytable": [{
                    "cost_per_delivery": cost_per_delivery,
                    "no_of_deliveries": no_of_deliveries,
                    "total": total_delivery_charge,
                }],
            })
            invoice_doc.insert(ignore_permissions=True)
            frappe.db.commit()
            created_invoices.append(invoice_doc.name)
            order_invoice_map[subscription] = invoice_doc.name

        except Exception as e:
            frappe.log_error(
                f"Failed invoice for {cust_name}, {month_str}, {subscription}: {e}",
                "Invoice Creation Debug",
            )

    # Update orders with invoice numbers
    for order_name, invoice_name in order_invoice_map.items():
        try:
            frappe.db.set_value(
                "CustomerOrders",
                order_name,
                {"invoiceno": invoice_name},
                update_modified=True,
            )
            frappe.db.commit()
        except Exception as e:
            frappe.log_error(f"Failed updating Order {order_name}: {e}", "Invoice Order Update")

    if not created_invoices:
        return {"status": "error", "message": "No invoices created", "debug": debug_logs}

    return {"status": "success", "created_invoices": created_invoices, "debug": debug_logs}


def sync_order_to_invoice(doc, method=None):
    """before_save hook for CustomerOrders - syncs to related Invoice."""
    if not doc.invoiceno or doc.invoiceno == "Not Invoiced":
        return

    try:
        invoice_doc = frappe.get_doc("Invoice", doc.invoiceno)
        changes_made = False

        if invoice_doc.customer != doc.customer:
            invoice_doc.customer = doc.customer
            changes_made = True

        if hasattr(doc, "monthtext") and hasattr(doc, "year"):
            expected_month = f"{doc.monthtext[:3]}{doc.year}"
            if invoice_doc.month != expected_month:
                invoice_doc.month = expected_month
                changes_made = True

        if hasattr(doc, "deliveries") and doc.deliveries:
            product_map: dict = defaultdict(float)
            for row in doc.deliveries:
                product = getattr(row, "product", None)
                units = getattr(row, "units", None)
                if product and units:
                    try:
                        product_map[product] += float(units)
                    except Exception:
                        pass

            if product_map:
                invoice_doc.items = []
                for product, quantity in product_map.items():
                    price = frappe.db.get_value("Items", product, "price") or 0
                    invoice_doc.append("items", {
                        "product": product,
                        "quantity": quantity,
                        "price": price,
                        "amount": float(price) * float(quantity),
                    })
                changes_made = True

            unique_dates = {getdate(d.date) for d in doc.deliveries if getattr(d, "date", None)}
            no_of_deliveries = len(unique_dates)
            customer_doc = frappe.get_doc("Customers", doc.customer)
            cost_per_delivery = float(customer_doc.delivery_charge or 0)
            total_delivery_charge = cost_per_delivery * no_of_deliveries

            if invoice_doc.deliverytable:
                entry = invoice_doc.deliverytable[0]
                if (entry.cost_per_delivery != cost_per_delivery
                        or entry.no_of_deliveries != no_of_deliveries):
                    entry.cost_per_delivery = cost_per_delivery
                    entry.no_of_deliveries = no_of_deliveries
                    entry.total = total_delivery_charge
                    changes_made = True
            else:
                invoice_doc.append("deliverytable", {
                    "cost_per_delivery": cost_per_delivery,
                    "no_of_deliveries": no_of_deliveries,
                    "total": total_delivery_charge,
                })
                changes_made = True

        if changes_made:
            invoice_doc.emailstatus = "Not Sent"
            invoice_doc.save(ignore_permissions=True)
            frappe.db.commit()
            frappe.msgprint(
                f"Invoice {doc.invoiceno} updated from Order {doc.name}"
            )

    except frappe.DoesNotExistError:
        frappe.log_error(
            f"Invoice {doc.invoiceno} not found for Order {doc.name}", "Order Invoice Sync"
        )
    except Exception as e:
        frappe.log_error(
            f"Failed to sync Order {doc.name} to Invoice {doc.invoiceno}: {e}",
            "Order Invoice Sync",
        )
