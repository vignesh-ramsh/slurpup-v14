const START_YEAR = 2021;

const CURRENT_YEAR = new Date().getFullYear();

const YEAR_OPTIONS = Array.from(
    { length: CURRENT_YEAR - START_YEAR + 1 },
    (_, index) => String(CURRENT_YEAR - index)
);

frappe.provide("frappe.dashboards.chart_sources");

frappe.dashboards.chart_sources["Week Expense Tracker"] = {
    method: "slurpup.slurpup.dashboard_chart_source.week_expense_tracker.week_expense_tracker.get",

    filters: [
        {
            fieldname: "year",
            label: __("Year"),
            fieldtype: "Select",
            options: YEAR_OPTIONS,
            default: String(CURRENT_YEAR),
        },
    ],
};