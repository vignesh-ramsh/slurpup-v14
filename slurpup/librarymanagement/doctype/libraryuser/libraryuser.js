// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('LibraryUser', {
	refresh: function(frm) {
        frm.add_custom_button('Create Membership', () => {
            frappe.new_doc('LibraryMembership', {
                librarymember: frm.doc.name
            })
        })
        frm.add_custom_button('Create Transaction', () => {
            frappe.new_doc('Library Transaction', {
                library_user: frm.doc.name
            })
        })
    }

	// refresh: function(frm) {

	// }
});
