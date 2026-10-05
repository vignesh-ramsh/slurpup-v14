import frappe


def ensure_default_currency(login_manager=None):
    """
    Ensure INR is configured as the global default currency.

    This is intentionally a global default rather than a
    user-specific default, so Currency fields without an
    explicit currency continue to resolve to INR.
    """

    if frappe.defaults.get_global_default("currency") != "INR":
        frappe.defaults.set_global_default("currency", "INR")
        frappe.clear_cache()