// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('Accounts', {
	// refresh: function(frm) {

	// }

});

frappe.ui.form.on('AccountsTable', {

	record_remove : function(frm,cdt,cdn){
		refresh_outstanding(frm);
	},
		
	amount:function(frm,cdt,cdn){
		refresh_outstanding(frm);
	},

	type:function(frm,cdt,cdn){
		refresh_outstanding(frm);
	}
});


let refresh_outstanding  = function(frm){
	var total = 0 ;
	 if (typeof frm.doc.record !== 'undefined'){
            frm.doc.record.forEach(function(d){
            	if (d.type === 'CREDIT'){
                	total += d.amount;
                }
                if (d.type === 'DEBIT'){
                	total -= d.amount;
                }
            })
     }
   frm.set_value("outstanding",total);
}
