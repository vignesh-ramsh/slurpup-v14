// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('Vendor Orders', {
	// refresh: function(frm) {

	// }

	vendor: function(frm) {
		if ((typeof frm.doc.vendor !== "undefined") && (typeof frm.doc.date !== "undefined")) {
			let vendorname = frappe.get_abbr(frm.doc.vendor);
			frm.set_value("order_name", vendorname + "_" + frm.doc.date);
		}
	},

	date:function(frm) {
		if ((typeof frm.doc.vendor !== "undefined") && (typeof frm.doc.date !== "undefined")) {
			let vendorname = frappe.get_abbr(frm.doc.vendor);
			frm.set_value("order_name", vendorname + "_" + frm.doc.date);
		}
	}
});
