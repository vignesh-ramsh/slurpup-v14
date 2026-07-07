app_name = "slurpup"
app_title = "Slurpup"
app_publisher = "harsha"
app_description = "Slurpup ERP"
app_email = "harsha@slurpup.com"
app_license = "MIT"

# Frappe v14+ removed app_icon / app_color from hooks
# Use desk.py in config/ instead

doc_events = {
    "CustomerOrders": {
        "before_save": "slurpup.api.invoice.sync_order_to_invoice"
    }
}
