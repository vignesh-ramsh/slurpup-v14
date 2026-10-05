frappe.views.calendar["CustomerOrders"] = {
    field_map: {
        start: "start",
        end: "end",
        color: "color",
        title: "productCode",
    },
    gantt: false,
    get_events_method: "slurpup.api.calendar.get_events",
};