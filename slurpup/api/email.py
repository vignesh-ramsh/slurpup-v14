import frappe

@frappe.whitelist()
def trigger_mail(docnames):
    """
    Trigger the 'Invoice Email' Notification for multiple Invoice documents.
    Updates each document's email_status to 'Sent' after sending.
    Expects docnames as JSON list or Python list.
    """
    if isinstance(docnames, str):
        import json
        docnames = json.loads(docnames)

    if not isinstance(docnames, (list, tuple)):
        frappe.throw("docnames must be a list of Invoice names")

    # Load the Notification by name
    notif = frappe.get_doc("Notification", "Invoice Email")

    for name in docnames:
        doc = frappe.get_doc("Invoice", name)
        # Only send if email exists
        if getattr(doc, "email", None):
            notif.send(doc)
            # Update email_status to 'Sent'
            doc.db_set("emailstatus", "Sent")
        else:
            frappe.msgprint(f"Invoice {name} skipped: No customer email set.")

    return {"status": "success", "processed": len(docnames)}