
frappe.ui.form.on('Invoice', {

    refresh: function(frm) {

        // Set default emailstatus to "Sent" on new form
        if (!frm.doc.emailstatus) {
            frm.set_value("emailstatus", "Sent");
        }

        // Determine button label based on current emailstatus
        let button_label = (frm.doc.emailstatus === "Sent") ? "Mark as Not Sent" : "Mark as Sent";

        // Add the toggle button
        frm.add_custom_button(button_label, () => {

            // Toggle the emailstatus
            let new_status = (frm.doc.emailstatus === "Sent") ? "Not Sent" : "Sent";
            frm.set_value("emailstatus", new_status);

            // Refresh form to update button
            frm.refresh();

        });

		frappe.ui.form.on("Invoice", {
    refresh: function(frm) {
        toggle_gst_fields(frm);
    },

    calculate_gst: function(frm) {
        calculate_gst_values(frm);
        toggle_gst_fields(frm);
    },

    total: function(frm) {
        calculate_gst_values(frm);
    }
});

// Helper: calculate GST & grand total with type safety
function calculate_gst_values(frm) {
    // Force-convert all numeric fields to float
    let total = parseFloat(frm.doc.total) || 0.0;
    let cgst = parseFloat(frm.doc.cgst) || 0.0;
    let sgst = parseFloat(frm.doc.sgst) || 0.0;
    let grand_total = 0.0;

    if (frm.doc.calculate_gst) {
        // Calculate GST components
        cgst = total * 0.09;
        sgst = total * 0.09;
        grand_total = total + cgst + sgst;
    } else {
        cgst = 0.0;
        sgst = 0.0;
        grand_total = total;
    }

    // Apply values with rounding
    frm.set_value("cgst", flt(cgst, 2));
    frm.set_value("sgst", flt(sgst, 2));
    frm.set_value("grand_total", flt(grand_total, 2));
}

// Helper: toggle GST visibility
function toggle_gst_fields(frm) {
    let show = !!frm.doc.calculate_gst;
    frm.set_df_property("cgst", "hidden", !show);
    frm.set_df_property("sgst", "hidden", !show);
}

// Utility: round float to 2 decimals safely
function flt(value, precision = 2) {
    let val = parseFloat(value) || 0.0;
    return parseFloat(val.toFixed(precision));
}


        // Existing Mark Paid button logic
        if (frm.doc.__unsaved !== 1) {
            frm.add_custom_button('Mark Paid', () => {
                var remaining_amount = parseFloat(frm.doc.pendingamount);
                var childTable = cur_frm.add_child("paymentsmade");
                var Now = new Date();
                var month = (parseInt(Now.getMonth()) + 1).toString();
                var year = Now.getFullYear();    
                var date = parseInt(Now.getDate());
                childTable.date = year + "-" + month + "-" + date ;
                childTable.amount = remaining_amount;
                cur_frm.refresh_fields("paymentsmade");

                var pendingAmount = getPendingAmount(frm);
                frm.set_value("pendingamount", pendingAmount);
                updateInvoiceStatus(frm, pendingAmount);
            });
        }

    },

	// after_save:function(frm){
	// 	//update the invoice status of the subscription doctype.
	// 	//make a frappe call and do it on the server.
	// 	frappe.call({ 		// call with all options
	// 			    method: 'slurpup.slurpup.doctype.invoice.invoice.updateSubscriptionDoc',
	// 			    args: {
	// 			    	subscription: frm.doc.subscription,
	// 			        invoiceNo: frm.doc.name,
	// 			        invoiceStatus : frm.doc.status
	// 			    },
	// 			    // freeze the screen until the request is completed
	// 			    freeze: true,
	// 			    callback: (r) => {
	// 			    	frappe.msgprint("Updated Subscription Doc");

	// 			    },
	// 			    error: (r) => {
	// 			    	console.log('error' + r.message);
	// 			        // on error
	// 			    },
	// 			});
	// },

	delivery_charges : function(frm){
		if (typeof frm.doc.delivery_charges !== "undefined"){
			recount(frm);
			//update pending amount
			var  pendingAmount = getPendingAmount(frm);
			frm.set_value("pendingamount",pendingAmount);
			updateInvoiceStatus(frm,pendingAmount);

		}else{
			frm.set_value("delivery_charges",0);
		}

		//frm.set_value("pendingamount",frm.doc.total);

	},

	reload_form : function(frm){
		frm.trigger('subscription');
	},

	discount_percentage : function(frm){
		if (typeof frm.doc.discount_percentage !== "undefined"){
				recount(frm);
		}else{
			frm.set_value("discount_percentage",0);
		}
		var  pendingAmount = getPendingAmount(frm);
		frm.set_value("pendingamount",pendingAmount);
		updateInvoiceStatus(frm,pendingAmount);
		
	},

	add_payment : function(frm){
		if ((typeof frm.doc.payment !== "undefined") && (frm.doc.payment != 0)){;
			var Now = new Date();
			var month = (parseInt(Now.getMonth()) + 1).toString(); //since we show only one month, we can take the month and year before the loop
			var year = Now.getFullYear(); 	
			var date = parseInt(Now.getDate());

			var childTable = cur_frm.add_child("paymentsmade");
			childTable.date = year + "-" + month + "-" + date ;
			childTable.amount = frm.doc.payment;
			console.log(frm.doc.payment)
			cur_frm.refresh_fields("paymentsmade");
			//replace this.
			var  pendingAmount = getPendingAmount(frm);
			console.log(pendingAmount)
			frm.set_value("pendingamount",pendingAmount);
			updateInvoiceStatus(frm,pendingAmount);
			frm.set_value("payment",0);
			//var remaining_amount = parseFloat(frm.doc.pendingamount) - frm.doc.payment;
			//frm.set_value("pendingamount",remaining_amount);
			//frm.set_value("status","Partial");
		}
	},

	add_default_text: function(frm){
		if (typeof frm.doc.invoice_date!== 'undefined'){
			var invoice_date = new Date(frm.doc.invoice_date);
			var month_year = invoice_date.toLocaleString('default', { month: 'long' , year : 'numeric'})
			var text = "Thank you for ordering! This Invoice is for the month of " + month_year + ".";
			frm.set_value("notes",text);
		}

	},

	invoice_date : function(frm){
		var invoice_date = new Date(frm.doc.invoice_date); 
		var sevenDaysLater = new Date(invoice_date.getTime() + (7 * 24 * 60 * 60 * 1000));
		frm.set_value("due_date",sevenDaysLater);
	},

	subscription: function(frm){
		
		// Get selected subscription
		var sel_subscription = frm.doc.subscription;
			
		if (typeof(sel_subscription) !== "undefined"){ 

			// Clear existing items child table
			if (frm.doc.items && frm.doc.items.length !== 0){
				frm.clear_table("items");
				frm.refresh_field('items');
			}

			// Clear existing delivery child table
			if (frm.doc.deliverytable && frm.doc.deliverytable.length !== 0){
				frm.clear_table("deliverytable");
				frm.refresh_field('deliverytable');
			}

			// Call server API
			frappe.call({ 
				method: 'slurpup.slurpup.doctype.invoice.invoice.get_invoice_details',
				args: { subscription: sel_subscription },
				freeze: true,
				callback: (r) => {
					let res = r.message;

					// Set customer details
					frm.set_value("customer", res.customerName);
					frm.set_value("phoneno", res.customerPhone);
					frm.set_value("email", res.customerEmail);

					// Set discount percentage
					frm.set_value("discount_percentage", res.discountPercentage);

					// Fill items child table
					var subTotal = 0;
					var invoiceItems = res.invoiceItems;
					invoiceItems.forEach(item => {
						let child = frm.add_child("items");
						child.product = item.product;
						child.quantity = item.quantity;
						child.price = item.price;
						child.amount = item.amount;
						subTotal += item.amount;
					});
					frm.refresh_field("items");

					// Only add to deliverytable if deliveryCharge > 0
					if (res.deliveryCharge && res.deliveryCharge > 0) {
						let deliveryChild = frm.add_child("deliverytable");
						deliveryChild.cost_per_delivery = res.deliveryCharge;
						deliveryChild.no_of_deliveries = res.deliveryCount;
						deliveryChild.total = res.deliveryCharge * res.deliveryCount;
						frm.refresh_field("deliverytable");

						// Set total delivery charges field
						frm.set_value("delivery_charges", deliveryChild.total);

						// Add delivery charges into total
						frm.set_value("total", subTotal + deliveryChild.total);
					} else {
						// No delivery charge
						frm.set_value("delivery_charges", 0);
						frm.set_value("total", subTotal);
					}

					// Set subtotal
					frm.set_value("subtotal", subTotal);

					// Set pending amount and update status
					let pendingAmount = getPendingAmount(frm);
					frm.set_value("pendingamount", pendingAmount);
					updateInvoiceStatus(frm, pendingAmount);
				},
				error: (r) => {
					console.log('error', r.message);
				}
			});
		}
	}



});


frappe.ui.form.on('Payments', {

	paymentsmade_remove: function(frm) {
		var  pendingAmount = getPendingAmount(frm);
		frm.set_value("pendingamount",pendingAmount);
		updateInvoiceStatus(frm,pendingAmount);

	},
})


frappe.ui.form.on('InvoiceDeliveryItems', {

	deliverytable_remove: function(frm) {
		var total = 0;
		frm.doc.deliverytable.forEach(function(d){
			total += d.total;
		})
		frm.set_value("delivery_charges",total);


	},


	cost_per_delivery : function(frm,cdt, cdn){
		var d = locals[cdt][cdn];
		var total = 0;
		frm.doc.deliverytable.forEach(function(d){
			if (typeof d.no_of_deliveries !== 'undefined'){
				d.total = d.no_of_deliveries * d.cost_per_delivery;
				total += d.total;
				frm.refresh_field('deliverytable');
				}
			})
		if (total !== 0){
				frm.set_value("delivery_charges",total);
			}	
	},

	no_of_deliveries : function(frm,cdt,cdn){
		var d = locals[cdt][cdn];

		var total = 0;
		frm.doc.deliverytable.forEach(function(d){
			if (typeof d.cost_per_delivery !== 'undefined'){
				d.total = d.no_of_deliveries * d.cost_per_delivery;
				total += d.total;
				frm.refresh_field('deliverytable');
			}
		if (total !== 0){
				frm.set_value("delivery_charges",total)
			}
		})
	}


})



let recount = function(frm) {
	var delivery_charges = frm.doc.delivery_charges;
	var subtotal = frm.doc.subtotal;
	var discount_rs = frm.doc.discount_rs;
	var discount_percentage = frm.doc.discount_percentage;
	var total = 0;
	
	if (discount_percentage !== 0){
		discount_rs = (discount_percentage * subtotal)/100.0;
	}
	else{
		discount_rs = 0;
	}
	total = subtotal + delivery_charges - discount_rs;

	frm.set_value("delivery_charges",delivery_charges);
	frm.set_value("discount_rs",discount_rs);
	frm.set_value("total",total);

};


let getPendingAmount = function(frm){
    // Start with Total field
    var total = parseFloat(frm.doc.total || 0);

    // Add 18% GST if calculate_gst is checked
    if (frm.doc.calculate_gst) {
        total = total * 1.18;  // total + 18%
    }

    var paymentmade = 0;

    // Sum all payments made
    if (frm.doc.paymentsmade && frm.doc.paymentsmade.length > 0){
        frm.doc.paymentsmade.forEach(function(d){
            paymentmade += parseFloat(d.amount || 0);
        });
    }

    var pendingamount = total - paymentmade;

    // Optional: Round to 2 decimal places
    pendingamount = Math.round(pendingamount * 100) / 100;

    return pendingamount;
}

let updateInvoiceStatus = function(frm,pendingAmount){
	if (pendingAmount == 0){
		frm.set_value("status","Paid");
	}else if (pendingAmount < frm.doc.total){
		frm.set_value("status","Partial");
	}else{
		frm.set_value("status","NotPaid");
	}
}

frappe.ui.form.on('Invoice', {
    onload: function(frm) {
        if (!frm.doc.month) { // only set if empty
            const today = new Date();
            
            // Format month abbreviation
            const monthAbbr = today.toLocaleString('default', { month: 'short' }); // e.g., "Sep"
            const year = today.getFullYear(); // e.g., 2025

            // Combine month + year
            const formatted = monthAbbr + year; // e.g., "Sep2025"

            frm.set_value("month", formatted);
        }
    }
});
