frappe.pages['delivery_dashboard'].on_page_load = function(wrapper) {
    // Redirect user to the public page version of the dashboard
    const basepath = window.location.origin;  // e.g. http://localhost:8000
    const target = `${basepath}/delivery_dashboard`;

    window.location.href = target;
};