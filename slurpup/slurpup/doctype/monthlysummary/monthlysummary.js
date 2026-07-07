// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt


frappe.ui.form.on('MonthlySummary', {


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
	},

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

		let year = parseInt(splits[0]);
		frm.set_value("year",parseInt(year));

		var name =  month_dict[month_no] + String(year);
		frm.set_value("name1",name);

		var monthText =  frm.doc.monthtext.substring(0,3)
		console.log(monthText)

		frm.fields_dict['weekly_summary'].grid.get_field("week").get_query = function(doc, cdt, cdn) {
			return {
				filters: [
					['WeeklyExpenses', 'name', 'like', '%'+monthText+'%']
				]
			}
		};

	},


	gettotal : function(frm){
			var monthText = frm.doc.monthtext.substring(0,3);
			var year = frm.doc.year;
			frm.set_value("filterapplied",monthText+year); 
			
			var total_entries = 0
			frappe.db.get_list("Invoice", {
				filters: {
					month: ['like',monthText+year]
				},
				fields: ['count(name) as count','sum(total) as total'],
			}).then((data) => {
				frm.set_value("no_of_invoices",data[0].count);
				frm.set_value("total_invoiced_amount",data[0].total);
			})
	
	},

	summarize : function(frm){
		if (typeof frm.doc.totalspent !== "undefined"){
			frm.set_value("money_spent",frm.doc.totalspent + frm.doc.total_fixed_costs);
		}
		if (typeof frm.doc.total_invoiced_amount !== "undefined"){
			frm.set_value('money_recieved',frm.doc.total_invoiced_amount);
		}
		if ((typeof frm.doc.money_recieved !== "undefined") && (typeof frm.doc.money_recieved !== "undefined")){
			frm.set_value("delta",frm.doc.money_recieved - frm.doc.money_spent);
		}
	}

});


frappe.ui.form.on('MonthlyCWTable', {

	week : function(frm,cdt, cdn){
        var w = locals[cdt][cdn];
        if (typeof(w.week) !== "undefined"){

	        frappe.db.get_doc("WeeklyExpenses", w.week).then(doc => {
					w.plannedexpenses = doc.weeklycost
					w.totalspent = doc.final_weekly;
					w.rawitems	= doc.actual_amount //ramani total
					w.otherexpenses = doc.final_weekly - doc.actual_amount
					frm.refresh_field(w.parentfield); 

					var plannedTotal = 0;
					var spentTotal = 0;
					var vegAndMeatRough = 0;
					var OthersRough = 0;
					frm.doc.weekly_summary.forEach(function(d){
						plannedTotal += d.plannedexpenses;
						spentTotal += d.totalspent;
						vegAndMeatRough += d.rawitems;
						OthersRough += d.otherexpenses;

						var R_percent = (vegAndMeatRough*100)/spentTotal;
                  		var O_percent = (OthersRough*100)/spentTotal;

                  		frm.set_value("totalplanned",plannedTotal);
                  		frm.set_value("totalspent",spentTotal);
                  		frm.set_value("r",R_percent);
                  		frm.set_value("o",O_percent);
                  		
                    })
			});
		}
	}

});


frappe.ui.form.on('MonthlyFixedCostsTable', {

	heading : function(frm,cdt, cdn){
        var f = locals[cdt][cdn];
        if (typeof(f.heading) !== "undefined"){

	        frappe.db.get_doc("FixedExpenses", f.heading).then(doc => {
					f.category = doc.category
					f.amount = doc.amount;
					frm.refresh_field(f.parentfield); 

					var TotalFixed = 0;
					frm.doc.fixed_expenses.forEach(function(d){
						TotalFixed += parseFloat(d.amount);
                  		frm.set_value("total_fixed_costs",TotalFixed);
                  		
                    })
			});
		}
	},

	amount : function(frm,cdt,cdn){

		var TotalFixed = 0;
		frm.doc.fixed_expenses.forEach(function(d){
			TotalFixed += parseFloat(d.amount);
      		frm.set_value("total_fixed_costs",TotalFixed);
      		
        })

	}

});