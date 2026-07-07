import frappe


@frappe.whitelist(allow_guest=True)
def token():
    """Get CSRF token for the current session."""
    try:
        # In Frappe v14+ session data is accessed directly
        csrf_token = frappe.session.data.get("csrf_token")
        if not csrf_token:
            csrf_token = frappe.generate_hash()
            frappe.session.data["csrf_token"] = csrf_token

        return {"csrf_token": csrf_token}
    except Exception as e:
        frappe.log_error(title="Error getting CSRF token", message=str(e))
        frappe.throw("Failed to get CSRF token")
