import re

import frappe
from frappe.utils import now_datetime


MONTHS = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
]

MONTH_INDEX = {month: index for index, month in enumerate(MONTHS)}

NAME_PATTERN = re.compile(
    r"^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-Wk([1-5])-(\d{4})$"
)


@frappe.whitelist()
def get(
    chart_name=None,
    chart=None,
    no_cache=None,
    filters=None,
    from_date=None,
    to_date=None,
    timespan=None,
    time_interval=None,
    heatmap_year=None,
):
    # Dashboard Chart sends filters as JSON.
    if filters:
        filters = frappe.parse_json(filters)
    else:
        filters = {}

    # No filter -> current year.
    year = filters.get("year") or now_datetime().year
    year = int(year)

    # Fetch only fields needed by the chart.
    #
    # IMPORTANT:
    # Year filtering is based on the Document Name, NOT creation date.
    rows = frappe.db.sql(
        """
        SELECT
            name,
            weeklycost
        FROM `tabWeeklyExpenses`
        WHERE name LIKE %(pattern)s
        """,
        {
            "pattern": f"%-{year}",
        },
        as_dict=True,
    )

    # 5 weekly datasets:
    #
    # Week 1 -> one dataset
    # Week 2 -> one dataset
    # ...
    # Week 5 -> one dataset
    #
    # Each dataset has one value for every month.
    week_values = {
        1: [0] * 12,
        2: [0] * 12,
        3: [0] * 12,
        4: [0] * 12,
        5: [0] * 12,
    }

    for row in rows:
        match = NAME_PATTERN.match(row.name)

        # Ignore names that don't follow:
        # Month-WkN-Year
        if not match:
            continue

        month, week, row_year = match.groups()

        # Extra protection.
        if int(row_year) != year:
            continue

        week = int(week)
        month_index = MONTH_INDEX[month]

        # Store the original weekly cost.
        #
        # NO SUM
        # NO AVG
        # NO COUNT
        # NO GROUP BY
        week_values[week][month_index] = row.weeklycost or 0

    return {
        "labels": MONTHS,
        "datasets": [
            {
                "name": "Week 1",
                "values": week_values[1],
            },
            {
                "name": "Week 2",
                "values": week_values[2],
            },
            {
                "name": "Week 3",
                "values": week_values[3],
            },
            {
                "name": "Week 4",
                "values": week_values[4],
            },
            {
                "name": "Week 5",
                "values": week_values[5],
            },
        ],
        "type": "bar",
    }