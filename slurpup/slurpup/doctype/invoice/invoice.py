# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import getdate, nowdate
from frappe.model.document import Document


class Invoice(Document):

    def autoname(self):
        prefix = "INV"
        digits = 4

        today = getdate(nowdate())
        year = today.year

        if today.month >= 4:
            start_year, end_year = year % 100, (year + 1) % 100
        else:
            start_year, end_year = (year - 1) % 100, year % 100

        fy = f"{str(start_year).zfill(2)}-{str(end_year).zfill(2)}"
        base_prefix = f"{prefix}/{fy}/"

        last_number = frappe.db.sql(
            f"SELECT MAX(CAST(SUBSTRING(name, {len(base_prefix) + 1}) AS UNSIGNED)) "
            f"FROM `tab{self.doctype}` WHERE name LIKE %s",
            (base_prefix + "%",),
        )[0][0]

        new_number = (last_number or 0) + 1
        self.name = f"{base_prefix}{str(new_number).zfill(digits)}"

    def validate(self, method=None):
        # 1. Subtotal
        subtotal = sum(float(d.amount or 0) for d in self.items)
        self.subtotal = round(subtotal, 2)

        # 2. Delivery charges
        delivery_charges = sum(float(d.total or 0) for d in self.deliverytable)
        self.delivery_charges = round(delivery_charges, 2)

        # 3. Discount
        discount_percentage = float(self.discount_percentage or 0)
        discount_rs = subtotal * discount_percentage / 100 if discount_percentage else 0
        self.discount_rs = round(discount_rs, 2)

        # 4. Total
        total = (subtotal + delivery_charges) - discount_rs
        self.total = round(total, 2)

        # 5. GST
        calculate_gst = int(getattr(self, "calculate_gst", 0) or 0)
        cgst = sgst = 0.0
        if calculate_gst:
            cgst = total * 0.09
            sgst = total * 0.09
        self.cgst = round(float(cgst), 2)
        self.sgst = round(float(sgst), 2)

        # 6. Grand total
        grand_total = total + cgst + sgst
        self.grand_total = round(grand_total)

        # 7. Auto payment row when marked Paid
        if self.status == "Paid":
            current_paid = sum(float(d.amount or 0) for d in self.paymentsmade)
            pending = float(self.grand_total) - current_paid
            if pending > 0:
                new_row = self.append("paymentsmade", {})
                new_row.date = frappe.utils.today()
                new_row.amount = pending
                current_paid += pending

        # 8. Pending amount
        paid_amount = sum(float(d.amount or 0) for d in self.paymentsmade)
        self.pendingamount = round(float(self.grand_total) - float(paid_amount))

        # 9. Payment status
        if self.pendingamount <= 0:
            self.status = "Paid"
        elif self.pendingamount == self.grand_total:
            self.status = "NotPaid"
        else:
            self.status = "Partial"

    def on_update(self):
        if getattr(self, "subscription", None):
            try:
                frappe.db.set_value(
                    "CustomerOrders",
                    self.subscription,
                    {"invoice_status": self.status, "invoiceno": self.name},
                    update_modified=True,
                )
                frappe.logger("Invoice Sync").info(
                    f"Updated CustomerOrders {self.subscription} "
                    f"→ invoiceno={self.name}, status={self.status}"
                )
            except Exception as e:
                frappe.log_error(
                    f"Failed to update CustomerOrders {self.subscription}: {e}",
                    "Invoice→CustomerOrders Sync",
                )


@frappe.whitelist()
def get_invoice_details(subscription):
    """Returns invoice details for a given subscription."""
    subscription_doc = frappe.get_doc("CustomerOrders", subscription)
    customer_name = subscription_doc.customer
    customer_doc = frappe.get_doc("Customers", customer_name)

    invoice_items_list = frappe.get_all(
        "Delivery",
        filters={"parent": subscription},
        fields=["product", "sum(units) as quantity"],
        group_by="product",
    )

    for item in invoice_items_list:
        price = frappe.db.get_value("Items", item["product"], "price") or 0
        item["price"] = price
        item["amount"] = float(item["quantity"]) * float(price)

    distinct_dates = frappe.get_all(
        "Delivery",
        filters={"parent": subscription},
        fields=["date"],
        distinct=True,
    )

    return {
        "success": 1,
        "customerName": customer_name,
        "customerEmail": customer_doc.email,
        "customerPhone": customer_doc.phone_no,
        "deliveryCharge": customer_doc.delivery_charge,
        "discountPercentage": customer_doc.discount_percentage,
        "deliveryCount": len(distinct_dates),
        "invoiceItems": invoice_items_list,
    }


@frappe.whitelist()
def updateSubscriptionDoc(subscription, invoiceNo, invoiceStatus):
    """Fast DB update for CustomerOrders invoice fields."""
    if not subscription:
        frappe.throw("Subscription name is required.")

    try:
        frappe.db.set_value(
            "CustomerOrders",
            subscription,
            {"invoiced": 1, "invoice_status": invoiceStatus, "invoiceno": invoiceNo},
            update_modified=True,
        )
        frappe.db.commit()
        return {"success": 1}
    except Exception as e:
        frappe.log_error(
            f"Failed to update CustomerOrders {subscription}: {e}", "updateSubscriptionDoc"
        )
        return {"success": 0, "error": str(e)}
