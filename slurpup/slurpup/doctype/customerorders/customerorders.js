// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

let weeks;


frappe.ui.form.on('CustomerOrders', {

	refresh: function(frm) {

		// Show button only if Invoice Status is "Not Invoiced"
        if (frm.doc.invoice_status === "Not Invoiced") {
            frm.add_custom_button('Generate New Invoice', () => {

                // Check if document is saved
                if (frm.doc.__unsaved === 1) {
                    frappe.msgprint("Save this Document first");
                    return;
                }

                // Prevent generating invoice for Sample Orders
                if (frm.doc.ordername && !frm.doc.ordername.includes('Sample')) {
                    frappe.new_doc("Invoice", {
                        "subscription": frm.doc.name
                    });
                } else {
                    frappe.msgprint("Can't generate an Invoice for a Sample Order!");
                }

            });
        }

		// frm.add_custom_button('Show Calender', () => {
		// 	if (frm.doc.__unsaved === 1) {
		// 		frappe.msgprint("Save this Document first")
		// 	} else {
		// 		frappe.set_route("List", "CustomerOrders", "Calendar", "Default");
		// 		frappe.route_options = {
		// 			"name": frm.doc.name
		// 		};
		// 	}
		// });
		frm.add_custom_button('Show Calendar', () => {
			if (frm.doc.__unsaved === 1) {
				frappe.msgprint("Save this Document first");
				return;
			}

			frappe.route_options = {
				name: frm.doc.name
			};

			frappe.set_route(
				frappe.router.slug("CustomerOrders"),
				"view",
				"calendar",
				"default"
			);
		});

		// If form has already been saved then add a button to update the invoice.
		if (frm.doc.__unsaved !== 1) {

			// Show button only if not a "Sample" order AND invoiceno is not "Not Invoiced"
			if (
				frm.doc.ordername &&
				!frm.doc.ordername.includes('Sample') &&
				frm.doc.invoiceno &&
				frm.doc.invoiceno !== "Not Invoiced"
			) {
				frm.add_custom_button('Update Invoice', () => {
					if (frm.doc.__unsaved === 1) {
						frappe.msgprint("Save this Document first");
					} else {
						frappe.msgprint("Press the upload button in the Invoice Doc to update with new values");
						frappe.set_route("Form", "Invoice", frm.doc.invoiceno);
					}
				});
			}

			// Process weeks data
			weeks = getMonth_weeks(frm); // weeks is a global var
			for (var i = 0; i < weeks.length; i++) {
				let sparts = weeks[i]["startdate"].split("-");
				let eparts = weeks[i]["enddate"].split("-");

				weeks[i]["startDate_JS"] = new Date(sparts[0], sparts[1] - 1, sparts[2]);
				weeks[i]["endDate_JS"] = new Date(eparts[0], eparts[1] - 1, eparts[2]);
			}
		}


		// set the filtering for the GRID cooking week  to only come from the month selected
		frm.fields_dict['deliveries'].grid.get_field("cookingweek").get_query = function(doc, cdt, cdn) {
			return {
				filters: [
					['WeekDef', 'month', '=', String(frm.doc.monthtext).substring(0, 3)]
				]
			}
		};
	},

	validate: function(frm) {
		console.log(frm.doc.deliveries)
		if (typeof(frm.doc.deliveries) === "undefined") {
			frappe.msgprint("Deliveries cannot be empty!");
			validated = false;
		}


	},

	onload_post_render: function(frm) {
		$(frm.fields_dict.month.input).on('click', function(e) {
			//makes the calender show months.
			frm.fields_dict.month.datepicker.view = "months";

			//function that prevents us from setting the month directly
			//using datepicker is in frappe.utils.dateutils.py. Fn called
			//user_to_str. instead of changing that, here we set the numeral
			//of the month and in the python script make it Text.
			frm.fields_dict.month.datepicker.update({
				minView: "months"
			});

		});

		$(frm.fields_dict.adddates.input).on('click', function(e) {

			if (frm.doc.enablerange == 1) {
				frm.fields_dict.adddates.datepicker.update({
					multipleDates: false,
					range: true,
					multipleDatesSeparator: ":",
				});
			} else {
				frm.fields_dict.adddates.datepicker.update({
					range: false,
					multipleDates: true,
					multipleDatesSeparator: ",",
				});
			}

		});
	},

	customer: function(frm) {
		if ((typeof frm.doc.month !== "undefined") && (typeof frm.doc.customer !== "undefined")) {
			let orderNo = getOrderNo(frm);
			let year = frm.doc.year;
			var string = "";
			if (frm.doc.ordertype == "Subscription") {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "S-" + orderNo;
			} else if (frm.doc.ordertype == "Sample") {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "Sample-" + orderNo;
			} else {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "O-" + orderNo;
			}

			frm.set_value("ordername", string);
		};
	},


	ordertype : function(frm){
		if ((typeof frm.doc.month !== "undefined") && (typeof frm.doc.customer !== "undefined")) {
			let orderNo = getOrderNo(frm);
			let year = frm.doc.year;
			var string = "";
			if (frm.doc.ordertype == "Subscription") {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "S-" + orderNo;
			} else if (frm.doc.ordertype == "Sample") {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "Sample-" + orderNo;
			} else {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "O-" + orderNo;
			}

			frm.set_value("ordername", string);
		};
	},
	

	//runs when the month value is updated
	month: function(frm) {
		let month_dict = {
			"01": "January",
			"02": "February",
			"03": "March",
			"04": "April",
			"05": "May",
			"06": "June",
			"07": "July",
			"08": "August",
			"09": "September",
			"10": "October",
			"11": "November",
			"12": "December"
		};
		let selected_month = frm.doc.month;
		let splits = selected_month.split("-");
		let month_no = splits[1];
		frm.set_value("monthtext", month_dict[month_no]);

		//Also set the min and Max date os the addDates datepicker to reflect the selected month only.
		frm.fields_dict.adddates.datepicker.clear();
		let sel_date = frm.doc.month
		let date_splits = sel_date.split("-")
			//console.log(date_splits);

		let year = parseInt(date_splits[0]);
		let prev_month = parseInt(date_splits[1] - 1);
		let next_month = parseInt(date_splits[1]);

		frm.set_value("year",parseInt(year));


		//Dates are zero indexed, but printed date is 1 indexed
		let minDate = getLastSunday(year, prev_month); //one week before the end of the last month
		let maxDate = getFirstSunday(year, next_month); //gives 7 days into the next month
		let start_Date = new Date(parseInt(date_splits[0]), parseInt(date_splits[1] - 1), 1);
		//console.log(minDate);
		//console.log(maxDate);
		//console.log(start_Date);
		frm.fields_dict.adddates.datepicker.update({
			minDate: minDate,
			maxDate: maxDate,
		});
		frm.fields_dict.adddates.datepicker.date = start_Date; // sets this date in the view that opens

		//now get the weeksDefinition  for the cooking Week field here also.for the month.
		weeks = getMonth_weeks(frm); //weeks is a global var
		for (var i = 0; i < weeks.length; i++) {

			//console.log(weeks[i]["startdate"]);
			//console.log(weeks[i]["enddate"]);

			let sparts = weeks[i]["startdate"].split("-");
			let eparts = weeks[i]["enddate"].split("-");

			weeks[i]["startDate_JS"] = new Date(sparts[0], sparts[1] - 1, sparts[2])
			weeks[i]["endDate_JS"] = new Date(eparts[0], eparts[1] - 1, eparts[2])

		};

		if ((typeof frm.doc.month !== "undefined") && (typeof frm.doc.customer !== "undefined")) {
			let orderNo = getOrderNo(frm);
			//console.log(orderNo);
			var string = "";
			if (frm.doc.ordertype == "Subscription") {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "S-" + orderNo;
			} else if (frm.doc.ordertype == "Sample") {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "Sample-" + orderNo;
			} else {
				string = frm.doc.customer + "-" + frm.doc.monthtext.substring(0, 3) + String(year) + ":" + "O-" + orderNo;
			}
			frm.set_value("ordername", string);
		};



	},

	//updates text in the customer- subscription details text box when pressed.
	update:function(frm){
		//update the invoice status of the subscription doctype.
		//make a frappe call and do it on the server.
		frappe.call({ 		// call with all options
				    method: 'slurpup.slurpup.doctype.customerorders.customerorders.updateSubscriptionDetails',
				    args: {
				    	customer: frm.doc.customer,
				    	newText : frm.doc.usual_order_details

				    },
				    // freeze the screen until the request is completed
				    freeze: true,
				    callback: (r) => {
				    	frappe.show_alert("Updated",2);

				    },
				    error: (r) => {
				    	console.log('error' + r.message);
				        // on error
				    },
				});
	},

	//gets text from the customer- subscription details text box when pressed.
	get:function(frm){
		//update the invoice status of the subscription doctype.
		//make a frappe call and do it on the server.
		frappe.call({ 		// call with all options
				    method: 'slurpup.slurpup.doctype.customerorders.customerorders.getSubscriptionDetails',
				    args: {
				    	customer: frm.doc.customer
				    },
				    // freeze the screen until the request is completed
				    freeze: true,
				    callback: (r) => {
				    	frm.set_value("usual_order_details", r.message);
				    }
				});
	},

	addentries: function(frm) {
			//we have to get the dates and the format in which the dates are in from the datepicker and not doc.adddates because
			//theres something happening in the bg and we can only see the first date if we do doc.addates. so we use enable and 
			//datepicker selected dates to figure out what the dates need to be. the other values can just be got from the 
			// doc code. 

			//VALIDATE
			let customer = frm.doc.customer //customer is a hidden field in delivery. Hidden in that its not shown in the table in the customer Monthly page.
			let sel_dates = frm.fields_dict.adddates.datepicker.selectedDates;
			let product = frm.doc.product;
			let units = frm.doc.unitsdelivery;
			let enable_range = frm.doc.enablerange;
			let pkgType = frm.doc.packaging_type;
			let pkgNo = frm.doc.packaging_no;
			let deliveryAgent = frm.doc.deliveryagent;


			let validation = true;
			if (typeof(customer) === "undefined") {
				frappe.msgprint(__('Add a customer'));
				validation = false;
			}

			if (validation === true) {
				if (typeof(product) === "undefined" || typeof(pkgType) === "undefined" || typeof(pkgNo) === "undefined" || typeof(units) === "undefined") {
					frappe.msgprint(__('All fields need to have an entry!'));
					validation = false;
				}
			}

			if (validation === true) {
				if (pkgNo == 0 && validation === true) {
					frappe.msgprint(__('Cannot have 0 package Nos for delivery'));
					validation = false;
				}
			}

			if (validation === true) {
				if (sel_dates.length === 0) {
					frappe.msgprint(__('Please add dates for delivery'));
					validation = false;
				}
			}

			// if (validation === true) {
			// 	if (typeof(deliveryAgent) === "undefined") {
			// 		frappe.msgprint(__('Please select the Delivery Agent'));
			// 		validation = false;
			// 	}
			// }

			if (validation === true) {
				//console.log("going to put into childTable!");

				//when enable range is not 1
				if (enable_range === 0) {
					for (var i = 0; i < sel_dates.length; i++) {
						var month = (parseInt(sel_dates[i].getMonth()) + 1).toString();
						var year = sel_dates[i].getFullYear();
						var childTable = cur_frm.add_child("deliveries");
						childTable.customer = customer;
						childTable.product = product
						childTable.units = units;
						var date = sel_dates[i].getDate();
						childTable.date = year + "-" + month + "-" + date;

						//also need to set the default CookingWeek to be whatever the week the delivery is on.					
						for (var j = 0; j < weeks.length; j++) {
							if (sel_dates[i] >= weeks[j]["startDate_JS"] && sel_dates[i] <= weeks[j]["endDate_JS"]) {
								//console.log(weeks[j]["startDate_JS"].toString());
								//console.log(weeks[j]["endDate_JS"].toString());
								//console.log(weeks[j]["name"]);
								childTable.cookingweek = weeks[j]["name"];
							}
						}

						childTable.packagetype = pkgType;
						childTable.packagenos = pkgNo;
						childTable.deliveryagent = deliveryAgent;
						cur_frm.refresh_fields("deliveries");
					}
				} else {
					var startDate = sel_dates[0];
					var endDate = sel_dates[1];
					var startDate_int = parseInt(startDate.getDate());
					var endDate_int = parseInt(endDate.getDate());

					for (var i = startDate_int; i <= endDate_int; i++) {
						var month = (parseInt(sel_dates[i].getMonth()) + 1).toString(); //since we show only one month, we can take the month and year before the loop
						var year = sel_dates[i].getFullYear();
						var childTable = cur_frm.add_child("deliveries");
						childTable.customer = customer;
						childTable.product = product
						childTable.units = units;
						var date = i.toString();
						childTable.date = year + "-" + month + "-" + date;

						//also need to set the default CookingWeek to be whatever the week the delivery is on.					
						for (var j = 0; j < weeks.length; j++) {
							if (sel_dates[i] >= weeks[j]["startDate_JS"] && sel_dates[i] <= weeks[j]["endDate_JS"]) {
								//console.log(weeks[j]["startDate_JS"].toString());
								//console.log(weeks[j]["endDate_JS"].toString());
								//console.log(weeks[j]["name"]);
								childTable.cookingweek = weeks[j]["name"];
							}
						}

						childTable.packagetype = pkgType;
						childTable.packagenos = pkgNo;
						childTable.deliveryagent = deliveryAgent;
						cur_frm.refresh_fields("deliveries");
					}
				}


			}
		} //closes add entries button function



});


let getMonth_weeks = function(frm) {
	var month = frm.doc.monthtext;
	var month_filter = month.substring(0, 3);

	let weeks = [];
	frappe.call({ // call with all options
		method: 'slurpup.slurpup.doctype.customerorders.customerorders.get_cookingWeeks',
		args: {
			month: month_filter
		},
		// wait till callback responds
		async: false,
		callback: (r) => {
			weeks = r.message;
		}
	});

	return weeks;

}

let getOrderNo = function(frm) {
	var month = frm.doc.monthtext;
	var customer = frm.doc.customer;
	var order_type = frm.doc.ordertype;
	var year = frm.doc.year;

	let orderNo = 0;
	frappe.call({ // call with all options
		method: 'slurpup.slurpup.doctype.customerorders.customerorders.get_Order_No',
		args: {
			customer: customer,
			month: month,
			year:year,
			order_type: order_type
		},
		// wait till callback responds
		async: false,
		callback: (r) => {
			orderNo = r.message;
		}
	});

	return orderNo;

}

let getLastSunday = function(year, month) {
	let d = new Date(year, month, 0);
	d.setDate(d.getDate() - d.getDay());
	return d;
}

let getFirstSunday = function(year, month) {
	let d = new Date(year, month, 1);
	d.setDate(d.getDate() + (6 - d.getDay()));
	return d;
}

// customerorders.js
// Save this file as: customerorders/customerorders.js

// frappe.ui.form.on('CustomerOrders', {
//     refresh: function(frm) {
//         // Add Calendar button to form toolbar
//         frm.add_custom_button(__('Calendar'), function() {
//             show_document_calendar(frm);
//         }, __('View'));
//     }
// });

function show_document_calendar(frm) {
    // Get customer and date info from form
    let customer = frm.doc.customer;
    let monthtext = frm.doc.monthtext; // e.g., "November"
    let year = frm.doc.year; // e.g., 2025
    
    if (!customer) {
        frappe.msgprint(__('Customer field is required'));
        return;
    }
    
    if (!monthtext || !year) {
        frappe.msgprint(__('Month and Year fields are required'));
        return;
    }
    
    // Create dialog for document calendar
    let dialog = new frappe.ui.Dialog({
        title: __('Calendar - {0} ({1} {2})', [customer, monthtext, year]),
        size: 'extra-large',
        fields: [
            {
                fieldtype: 'HTML',
                fieldname: 'document_calendar_html'
            }
        ],
        primary_action_label: __('Close'),
        primary_action: function() {
            dialog.hide();
        }
    });
    
    // Calendar HTML with CSS
    dialog.fields_dict.document_calendar_html.$wrapper.html(`
        <style>
        .document-calendar {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
        }
        .document-calendar th, .document-calendar td {
            border: 1px solid #ddd;
            padding: 8px;
            text-align: left;
            vertical-align: top;
            height: 120px;
            width: 14.28%;
        }
        .document-calendar th {
            background-color: #f5f5f5;
            height: 40px;
            text-align: center;
            font-weight: bold;
        }
        .document-calendar-header {
            display: flex;
            justify-content: center;
            align-items: center;
            margin-bottom: 20px;
            background: #f8f9fa;
            padding: 15px;
            border-radius: 5px;
        }
        .document-calendar-title {
            font-size: 20px;
            font-weight: bold;
            color: #333;
        }
        .document-calendar-event {
            background: #28a745;
            color: white;
            padding: 3px 6px;
            margin: 2px 0;
            border-radius: 3px;
            font-size: 11px;
            cursor: pointer;
            display: block;
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .document-calendar-event:hover {
            background: #218838;
        }
        .document-calendar-date {
            font-weight: bold;
            color: #666;
            margin-bottom: 5px;
        }
        .document-today {
            background-color: #fff3cd;
        }
        .document-loading {
            text-align: center;
            padding: 50px;
            font-size: 16px;
        }
        .customer-info {
            background: #e3f2fd;
            padding: 10px;
            border-radius: 5px;
            margin-bottom: 15px;
            text-align: center;
            font-weight: bold;
            color: #1976d2;
        }
        </style>
        <div class="customer-info">
            Customer: ${customer} | Month: ${monthtext} ${year}
        </div>
        <div id="document-calendar-container">
            <div class="document-loading">Loading calendar...</div>
        </div>
    `);
    
    dialog.show();
    
    // Initialize document calendar with specific month/year
    setTimeout(() => {
        initialize_document_calendar(customer, monthtext, year);
    }, 300);
}

let document_current_date = new Date();
let document_calendar_events = {};
let document_customer_filter = '';

function initialize_document_calendar(customer, monthtext, year) {
    console.log('Initializing document calendar for:', customer, monthtext, year);
    
    // Set the calendar to specific month/year
    let month_number = get_month_number(monthtext);
    if (month_number === -1) {
        frappe.msgprint(__('Invalid month: {0}', [monthtext]));
        return;
    }
    
    document_current_date = new Date(year, month_number, 1);
    document_customer_filter = customer;
    
    load_document_calendar_events();
}

function get_month_number(monthtext) {
    const months = {
        'january': 0, 'february': 1, 'march': 2, 'april': 3,
        'may': 4, 'june': 5, 'july': 6, 'august': 7,
        'september': 8, 'october': 9, 'november': 10, 'december': 11
    };
    return months[monthtext.toLowerCase()] !== undefined ? months[monthtext.toLowerCase()] : -1;
}

function load_document_calendar_events() {
    let start_date = new Date(document_current_date.getFullYear(), document_current_date.getMonth(), 1);
    let end_date = new Date(document_current_date.getFullYear(), document_current_date.getMonth() + 1, 0);
    
    console.log('Loading events for customer:', document_customer_filter, 'from', start_date, 'to', end_date);
    
    frappe.call({
        method: 'slurpup.api.calendar.get_events',
        args: {
            start: moment(start_date).format('YYYY-MM-DD'),
            end: moment(end_date).format('YYYY-MM-DD'),
            filters: JSON.stringify({
                customer: document_customer_filter
            })
        },
        callback: function(r) {
            console.log('Document calendar events loaded:', r.message);
            if (r.message) {
                document_calendar_events = {};
                r.message.forEach(event => {
                    let date_key = event.start;
                    if (!document_calendar_events[date_key]) {
                        document_calendar_events[date_key] = [];
                    }
                    document_calendar_events[date_key].push(event);
                });
                render_document_calendar();
            } else {
                render_document_calendar();
            }
        },
        error: function(err) {
            console.error('Error loading document calendar events:', err);
            render_document_calendar();
        }
    });
}

function render_document_calendar() {
    let container = document.getElementById('document-calendar-container');
    
    if (!container) {
        console.error('Document calendar container not found');
        return;
    }
    
    // Calendar header
    let header_html = `
        <div class="document-calendar-header">
            <div class="document-calendar-title">${get_document_month_year_string()}</div>
        </div>
    `;
    
    // Calendar table
    let calendar_html = `
        <table class="document-calendar">
            <thead>
                <tr>
                    <th>Sunday</th>
                    <th>Monday</th>
                    <th>Tuesday</th>
                    <th>Wednesday</th>
                    <th>Thursday</th>
                    <th>Friday</th>
                    <th>Saturday</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    // Get calendar days
    let first_day = new Date(document_current_date.getFullYear(), document_current_date.getMonth(), 1);
    let start_date = new Date(first_day);
    start_date.setDate(start_date.getDate() - first_day.getDay());
    
    let today = new Date();
    let week_count = 0;
    
    while (week_count < 6) {
        calendar_html += '<tr>';
        
        for (let day = 0; day < 7; day++) {
            let cell_date = new Date(start_date);
            cell_date.setDate(start_date.getDate() + (week_count * 7) + day);
            
            let date_string = moment(cell_date).format('YYYY-MM-DD');
            let is_current_month = cell_date.getMonth() === document_current_date.getMonth();
            let is_today = cell_date.toDateString() === today.toDateString();
            
            let cell_class = '';
            if (is_today) cell_class += ' document-today';
            
            let events_html = '';
            if (document_calendar_events[date_string]) {
                document_calendar_events[date_string].forEach(event => {
                    events_html += `
                        <div class="document-calendar-event" 
                             onclick="handle_document_event_click('${event.extendedProps.parent}')"
                             draggable="true"
                             ondragstart="handle_document_drag_start(event, '${event.extendedProps.parent}', '${date_string}')"
                             title="Customer: ${event.extendedProps.customer}\\nDeliveries: ${event.extendedProps.count}\\nPackages: ${event.extendedProps.packages}">
                            ${event.title}
                        </div>
                    `;
                });
            }
            
            calendar_html += `
                <td class="${cell_class}" 
                    ondrop="handle_document_drop(event, '${date_string}')" 
                    ondragover="handle_document_drag_over(event)">
                    <div class="document-calendar-date" style="color: ${is_current_month ? '#333' : '#ccc'}">
                        ${cell_date.getDate()}
                    </div>
                    ${events_html}
                </td>
            `;
        }
        
        calendar_html += '</tr>';
        week_count++;
        
        // Stop if we've passed the current month
        let last_cell_date = new Date(start_date);
        last_cell_date.setDate(start_date.getDate() + (week_count * 7) - 1);
        if (last_cell_date.getMonth() > document_current_date.getMonth() && week_count > 4) {
            break;
        }
    }
    
    calendar_html += '</tbody></table>';
    
    try {
        container.innerHTML = header_html + calendar_html;
        console.log('Document calendar rendered successfully');
    } catch (error) {
        console.error('Error setting document calendar HTML:', error);
    }
}

function get_document_month_year_string() {
    const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return `${months[document_current_date.getMonth()]} ${document_current_date.getFullYear()}`;
}

function handle_document_event_click(parent) {
    console.log('Document event clicked:', parent);
    frappe.set_route('Form', 'CustomerOrders', parent);
}

let document_drag_data = {};

function handle_document_drag_start(event, parent, date) {
    console.log('Document drag started:', parent, date);
    document_drag_data = {
        parent: parent,
        old_date: date
    };
    event.dataTransfer.effectAllowed = 'move';
}

function handle_document_drag_over(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
}

function handle_document_drop(event, new_date) {
    event.preventDefault();
    
    if (!document_drag_data.parent) {
        console.log('No document drag data available');
        return;
    }
    
    let parent = document_drag_data.parent;
    let old_date = document_drag_data.old_date;
    
    console.log('Document drop event:', {
        parent: parent,
        old_date: old_date,
        new_date: new_date
    });
    
    // Prevent past dates
    let today = moment().startOf('day');
    let drop_date = moment(new_date).startOf('day');
    
    if (drop_date.isBefore(today)) {
        frappe.msgprint(__('Cannot schedule delivery for past date'));
        return;
    }
    
    // Skip if same date
    if (old_date === new_date) {
        console.log('Same date, skipping update');
        return;
    }
    
    // Update delivery date
    frappe.call({
        method: 'slurpup.api.calendar.update_delivery_date',
        args: {
            parent: parent,
            old_date: old_date,
            new_date: new_date
        },
        callback: function(r) {
            console.log('Document update response:', r);
            if (r.message && r.message.success) {
                frappe.show_alert({
                    message: r.message.message,
                    indicator: 'green'
                });
                // Reload calendar
                load_document_calendar_events();
            } else {
                frappe.msgprint(__('Failed to update delivery date'));
            }
        },
        error: function(err) {
            console.error('Document update error:', err);
            frappe.msgprint(__('Error updating delivery date'));
        }
    });
    
    // Clear drag data
    document_drag_data = {};
}

// Make functions globally available
window.handle_document_event_click = handle_document_event_click;
window.handle_document_drag_start = handle_document_drag_start;
window.handle_document_drag_over = handle_document_drag_over;
window.handle_document_drop = handle_document_drop;