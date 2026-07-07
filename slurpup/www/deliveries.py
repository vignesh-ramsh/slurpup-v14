import frappe


def get_context(context):
    selected_date = frappe.form_dict.get("selectedDate")

    if selected_date:
        deliveries_day = frappe.get_all(
            "Delivery",
            filters={
                "date": ("=", selected_date),
                "deliveryagent": ("=", "Zapster"),
                "deliverystatus": ("=", "Sent"),
            },
            fields=["customer", "product", "deliveryagent"],
        )

        data = []
        for delivery in deliveries_day:
            customer_data = frappe.get_all(
                "Customers",
                filters={"name": ("=", delivery["customer"])},
                fields=["name1", "address", "phone_no"],
            )
            data.append(customer_data)

        context["data"] = data
        context["date"] = selected_date
    else:
        context["data"] = "NoDate"
        context["date"] = ""
