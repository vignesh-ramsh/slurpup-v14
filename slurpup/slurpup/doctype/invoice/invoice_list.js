frappe.listview_settings['Invoice'] = {
    hide_name_column: true,

    // Format numeric fields
    formatters: {
        "delivery_charges": function(value, doc) {
            return value ? value : "0.00";
        },
        "discount_rs": function(value, doc) {
            return value ? value : "0.00";
        },
        "discount_percentage": function(value, doc) {
            return value ? value : "0.00";
        },
        "cgst": function(value, doc) {
            return value ? value : "0.00";
        },
        "sgst": function(value, doc) {
            return value ? value : "0.00";
        }
    },

    onload: function(listview) {
        // Hide sidebar initially
        if (listview.page.sidebar && listview.page.sidebar.wrapper) {
            listview.page.sidebar.wrapper.style.display = "none";
        }

        // Add bulk Send Email via Notification
        listview.page.add_action_item(__('Send Email'), function() {
            let selected = listview.get_checked_items();

            if (!selected.length) {
                frappe.msgprint(__('Please select at least one Invoice.'));
                return;
            }

            // Trigger Notification for selected Invoices
            frappe.call({
                method: "slurpup.api.email.trigger_mail",
                args: {
                    docnames: selected.map(d => d.name)
                },
                callback: function(r) {
                    if (!r.exc) {
                        frappe.msgprint(__('Email have been sent for {0} Invoice(s).', [selected.length]));
                    }
                }
            });
        });
    }
};