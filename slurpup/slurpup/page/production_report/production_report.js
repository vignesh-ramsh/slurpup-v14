frappe.pages['production-report'].on_page_load = function(wrapper) {
    // Redirect user to the public page version of the dashboard
    const basepath = window.location.origin;
    const target = `${basepath}/production_report`;

    window.location.href = target;
};