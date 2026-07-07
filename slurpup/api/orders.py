
import json
import calendar
import frappe
from frappe.utils import getdate
from datetime import timedelta


@frappe.whitelist()
def create_subscription_orders(names, monthtext, year):
    """
    Create CustomerOrders for customers based on Subscription Master.
    Operational month boundaries derived from WeekDef (NOT calendar).
    """
    frappe.flags.ignore_permissions = True

    if isinstance(names, str):
        names = frappe.parse_json(names)

    names = [n.strip() for n in names if n and n.strip()]
    if not names:
        frappe.throw("No valid customer names provided.")

    monthtext_clean = monthtext.strip().capitalize()[:3]
    year = str(year).strip()
    month_full_name = calendar.month_name[list(calendar.month_abbr).index(monthtext_clean)]

    # Fetch WeekDef records (global, once)
    week_defs = frappe.db.sql(
        """
        SELECT name, startdate, enddate
        FROM `tabWeekDef`
        WHERE year = %s
          AND LOWER(month) = LOWER(%s)
          AND IFNULL(weekno, '') != '0'
        """,
        (year, monthtext_clean),
        as_dict=True,
    )

    if not week_defs:
        frappe.throw(f"No valid WeekDef records found for {monthtext_clean} {year}")

    for w in week_defs:
        w["startdate"] = getdate(w["startdate"])
        w["enddate"] = getdate(w["enddate"])

    month_start_date = min(w["startdate"] for w in week_defs)
    month_end_date = max(w["enddate"] for w in week_defs)

    created_orders = []

    for customer in names:
        subs = frappe.db.sql(
            """
            SELECT product, units, quantity, packets, delivery_day, week
            FROM `tabSubscription Master`
            WHERE parent = %s
            """,
            customer,
            as_dict=True,
        )

        if not subs:
            frappe.log_error(
                f"No Subscription Master rows for {customer}",
                "Subscription Order Creation",
            )
            continue

        deliveries = []
        for sub in subs:
            dates = _compute_delivery_dates(
                sub["delivery_day"], sub["week"], month_start_date, month_end_date
            )
            for d in dates:
                deliveries.append({
                    "customer": customer,
                    "product": sub["product"],
                    "units": sub["units"],
                    "packagenos": sub["quantity"],
                    "packagetype": sub["packets"],
                    "date": d,
                    "cookingweek": _get_cooking_week(week_defs, d),
                })

        if not deliveries:
            frappe.log_error(
                f"No delivery rows generated for {customer}",
                "Subscription Order Creation",
            )
            continue

        deliveries.sort(key=lambda x: x["date"])

        suffix = _get_next_order_suffix(customer, monthtext_clean, year)
        ordername = f"{customer}-{monthtext_clean}{year}:S-{suffix}"

        try:
            doc = frappe.get_doc({
                "doctype": "CustomerOrders",
                "customer": customer,
                "monthtext": month_full_name,
                "month": month_start_date,
                "ordertype": "Subscription",
                "ordername": ordername,
                "year": year,
                "deliveries": deliveries,
            })
            doc.insert(ignore_permissions=True)
            created_orders.append(doc.name)
        except Exception:
            frappe.log_error(frappe.get_traceback(), f"Failed creating order for {customer}")

    frappe.db.commit()
    return {"status": "success", "created_orders": created_orders}


def _compute_delivery_dates(delivery_day, week, start_date, end_date):
    try:
        weekday_index = list(calendar.day_name).index(delivery_day)
    except ValueError:
        frappe.log_error(f"Invalid delivery_day: {delivery_day}")
        return []

    current = start_date
    all_matches = []
    while current <= end_date:
        if current.weekday() == weekday_index:
            all_matches.append(current)
        current += timedelta(days=1)

    if not all_matches:
        return []

    if week and week.lower() == "all weeks":
        return all_matches

    try:
        week_no = int(week.split()[-1])
        if 1 <= week_no <= len(all_matches):
            return [all_matches[week_no - 1]]
    except Exception:
        frappe.log_error(f"Invalid week value: {week}")

    return []


def _get_cooking_week(week_defs, date_obj):
    date_obj = getdate(date_obj)
    for w in week_defs:
        if w["startdate"] <= date_obj <= w["enddate"]:
            return w["name"]
    return None


def _get_next_order_suffix(customer, month_abbr, year):
    rows = frappe.db.sql(
        """
        SELECT ordername FROM `tabCustomerOrders`
        WHERE customer = %s AND ordername LIKE %s
        """,
        (customer, f"{customer}-{month_abbr}{year}:S-%"),
        as_dict=True,
    )

    if not rows:
        return 1

    max_suffix = 0
    for r in rows:
        try:
            num = int(r["ordername"].split(":S-")[-1])
            max_suffix = max(max_suffix, num)
        except Exception:
            pass
    return max_suffix + 1
