// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('WklyExpenditure', {
	// refresh: function(frm) {

	// }

	/*
	onload_post_render: function(frm) {
		console.log(frm.get_field("purchaseitemsmeat").grid.wrapper);

		frm.fields_dict.purchaseitemsmeat.grid.wrapper.on('focus', 'input[data-fieldname="date"][data-fieldtype="Date"]', function(e) {
            console.log(e.type);
            console.log($('.data-row.editable-row'))
            console.log($('.data-row.editable-row [data-fieldtype="Date"]'))
            console.log($('.data-row.editable-row [data-fieldtype="Date"]'))


            var current_doc = $('.data-row.editable-row').parent().attr("data-name");
			var doc = locals["WklyExpenditureItems"][current_doc];
            console.log(current_doc)
            console.log(doc)
            console.log(doc.fields_dict)

            doc.date.datepicker.update({
					multipleDates : false,
					range : true,
					multipleDatesSeparator : ":",				
				});
        });
  
	},*/


	refresh_values : function(frm){
		frm.trigger('week');
	},


	refresh_final : function(frm){
	
		frm.set_value("final_weekly",frm.doc.total_others + frm.doc.actual_amount);
	},

	refresh_others : function(frm){
		var totalOthers = 0;
		if (typeof frm.doc.other_items !== 'undefined'){
				frm.doc.other_items.forEach(function(d){
					totalOthers += d.amount;
				})
			}
		frm.set_value("total_others",totalOthers);
	},

	refresh_actuals : function(frm){
		let actual_meat = frm.doc.actual_meat;
		let actual_organs = frm.doc.actual_organs;
		let actual_veg = frm.doc.actual_veg;
		let carryover = frm.doc.carryover;
		frm.set_value("actual_amount", actual_meat+ actual_organs+ actual_veg);
		if (typeof frm.doc.transferredamount !== 'undefined'){
			var balance =  frm.doc.transferredamount - (frm.doc.actual_amount + carryover);
			frm.set_value("balance",balance);
			if (frm.doc.balance > 0){
				frm.set_value("balance_dir_text","to be received by company");
			}else if (balance < 0){
				frm.set_value("balance_dir_text","to be paid by company");
			}else{
				frm.set_value("balance_dir_text","perfectly balanced!");
			}
		}

	},

	refreshvegtotal:function(frm){
		var totalVeg = 0;
		if (typeof frm.doc.purchaseitemsveg !== 'undefined'){
				frm.doc.purchaseitemsveg.forEach(function(d){
					totalVeg += d.expectedcost;
				})
			}
		frm.set_value("total_veg",totalVeg);

		let total_meat = frm.doc.total_meat;
		let total_organs = frm.doc.total_organs;
		let total_veg = frm.doc.total_veg;

		frm.set_value("weeklycost", total_meat+ total_organs+ total_veg);

	},

	refreshorganstotal:function(frm){
		var totalOrgans = 0;
		var totalOrgansActual = 0;
		if (typeof frm.doc.purchaseitemsorgans !== 'undefined'){
				frm.doc.purchaseitemsorgans.forEach(function(d){
					totalOrgans += d.expectedcost;
					totalOrgansActual += d.actualcost
				})
			}
		frm.set_value("total_organs",totalOrgans);
		frm.set_value("actual_organs",totalOrgansActual);

		let total_meat = frm.doc.total_meat;
		let total_organs = frm.doc.total_organs;
		let total_veg = frm.doc.total_veg;

		frm.set_value("weeklycost", total_meat+ total_organs+ total_veg);
	},

	refreshmeattotal:function(frm){
		var totalMeat = 0;
		var totalMeatActual = 0;
		if (typeof frm.doc.purchaseitemsmeat !== 'undefined'){
				frm.doc.purchaseitemsmeat.forEach(function(d){
					totalMeat += d.expectedcost;
					totalMeatActual += d.actualcost;
				})
			}

		//to print total meat quantitiesin  the text boc
		let meats = {}
		if (typeof frm.doc.purchaseitemsmeat !== 'undefined'){
				frm.doc.purchaseitemsmeat.forEach(function(d){
					if (d.recipe in meats){
						meats[d.recipe] += Math.round(d.quantity);
					}else{
						meats[d.recipe] = Math.round(d.quantity);
					}
				})
			}
		//create string
		frm.set_value("total_meat_quantities",JSON.stringify(meats));
		frm.set_value("total_meat",totalMeat); //cost total
		frm.set_value("actual_meat",totalMeatActual);

		let total_meat = frm.doc.total_meat;

		let total_organs = frm.doc.total_organs;
		let total_veg = frm.doc.total_veg;
		
		frm.set_value("weeklycost", total_meat+ total_organs+ total_veg);
	},

	refresh_html : function(frm){

		let week = frm.doc.week;		
		let vegCombination = frm.doc.vegcombination;
		
		let dicts = ''
		let html = ''
		frappe.call({ 		// call with all options
				    method: 'slurpup.slurpup.doctype.wklyexpenditure.wklyexpenditure.getWklyExpenditure',
				    args: {
				    	cookingWeek: week,
				    	vegcombination:vegCombination,
				    },
				    // freeze the screen until the request is completed
				    freeze: true,
				    callback: (r) => {
				    	dicts = r.message

    			    	html = dicts["HTML"]
    			    	$(frm.fields_dict['breakup'].wrapper).html(html);
    			    	//frm.set_value("breakup",html)
				    }
				})
	},

	week: function(frm){

		//we want to remove all entries from the child table incase its not empty.
		if (typeof frm.doc.purchaseitemsmeat !== "undefined") {
			if (frm.doc.purchaseitemsmeat.length !== 0){
				var table_size = frm.doc.purchaseitemsmeat.length;
				for (var i = 0; i <= table_size; i++) {
					frm.doc.purchaseitemsmeat.splice(0, 1);
					frm.refresh_field('purchaseitemsmeat');
				}
			}
		}
		//we want to remove all entries from the child table incase its not empty.
		if (typeof frm.doc.purchaseitemsorgans !== "undefined") {
			if (frm.doc.purchaseitemsorgans.length !== 0){
				var table_size = frm.doc.purchaseitemsorgans.length;
				for (var i = 0; i <= table_size; i++) {
					frm.doc.purchaseitemsorgans.splice(0, 1);
					frm.refresh_field('purchaseitemsorgans');
				}
			}
		}
		//we want to remove all entries from the child table incase its not empty.
		if (typeof frm.doc.purchaseitemsveg !== "undefined") {
			if (frm.doc.purchaseitemsveg.length !== 0){
				var table_size = frm.doc.purchaseitemsveg.length;
				for (var i = 0; i <= table_size; i++) {
					frm.doc.purchaseitemsveg.splice(0, 1);
					frm.refresh_field('purchaseitemsveg');
				}
			}
		}

		let week = frm.doc.week;
		if (typeof week === "undefined"){
			return 0
		}
		
		let vegCombination = frm.doc.vegcombination;

		//get value in JS itself
		frappe.model.get_value('WeekDef', {'name': week}, ['startdate','enddate'],
			  function(r) {
			  	frm.set_value("startdate",r["startdate"])
			  	frm.set_value("enddate",r["enddate"])
			  })

		//get Raw Items, prices and quantities 
		//fill up the child table with values.
		let dicts = ''
		let html = ''
		let breakup = ''
		frappe.call({ 		// call with all options
				    method: 'slurpup.slurpup.doctype.wklyexpenditure.wklyexpenditure.getWklyExpenditure',
				    args: {
				    	cookingWeek: week,
				    	vegcombination:vegCombination,
				    },
				    // freeze the screen until the request is completed
				    freeze: true,
				    callback: (r) => {
				    	dicts = r.message

				    	// ADD the meat values to the meat table
				    	var total_meat = 0;
				    	for (const [categoryName, categoryObj]  of Object.entries(dicts["meat"])) {				    		
				    		if (Object.keys(categoryObj).length !== 0){
				    			for (const [meat, meatObj]  of Object.entries(categoryObj)){	
										var childTable = cur_frm.add_child("purchaseitemsmeat");
										childTable.category = categoryName;
										childTable.recipe = meat;
										childTable.quantity = meatObj["Q"];
										childTable.expectedcost = meatObj["C"];
										total_meat += meatObj["C"];
										cur_frm.refresh_fields("purchaseitemsmeat");
				    				}
				    			}
				    		}
				    	frm.set_value("total_meat",total_meat);

				    	var total_organs = 0;
				    	for (const [categoryName, categoryObj]  of Object.entries(dicts["organs"])) {				    		
				    		if (Object.keys(categoryObj).length !== 0){
				    			for (const [organs, organsObj]  of Object.entries(categoryObj)){	
										var childTable = cur_frm.add_child("purchaseitemsorgans");
										childTable.category = categoryName;
										childTable.recipe = organs;
										childTable.quantity = organsObj["Q"];
										childTable.expectedcost = organsObj["C"];
										total_organs += organsObj["C"];
										cur_frm.refresh_fields("purchaseitemsorgans");
				    				}
				    			}
				    		}
				    	frm.set_value("total_organs",total_organs);


				    	//Add the vegetable values to the veg column
				    	var total_veg = 0;
				    	for (const [veg, vegObj]  of Object.entries(dicts["veg"])) {				    			
									var childTable = cur_frm.add_child("purchaseitemsveg");
									childTable.category = "All"
									childTable.recipe = veg;
									childTable.quantity = vegObj["Q"];
									childTable.expectedcost = vegObj["C"];
									total_veg += vegObj["C"];
									cur_frm.refresh_fields("purchaseitemsveg");
				    		}
				    	frm.set_value("total_veg",total_veg);


				    	frm.set_value("weeklycost", total_meat+ total_organs+ total_veg)


				    	//HTML
				    	html = dicts["HTML"]
    			    	$(frm.fields_dict['breakup'].wrapper).html(html);

					}
				})
	}

});



frappe.ui.form.on('WklyPurchasePlanItems', {


	date:function(frm,cdt, cdn){
		var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

		var d = locals[cdt][cdn];
		//Check if the date is between the start and end date
		if (typeof d.date !== "undefined"){
				let setDate = d.date;
				let d_parts = setDate.split("-");

				let startdate = frm.doc.startdate;
				let enddate = frm.doc.enddate;
				let sparts = startdate.split("-");
				let eparts = enddate.split("-");

				let selDateJS = new Date(d_parts[0], d_parts[1] - 1, d_parts[2])
				let startDateJS = new Date(sparts[0], sparts[1] - 1, sparts[2])
				let endDateJS  = new Date(eparts[0], eparts[1] - 1, eparts[2])

				if((selDateJS <= endDateJS && selDateJS >= startDateJS)){
						d.day = days[selDateJS.getDay()];
						frm.refresh_field(d.parentfield);
				}else{
					frappe.confirm("Date is outside selected Cooking Week, are you sure?",
					 () => {
					 		d.day = days[selDateJS.getDay()];
					 		frm.refresh_field(d.parentfield);
					 		},
					 () => {d.day = "";
							d.date = "";
							frm.refresh_field(d.parentfield);}
					)
				}
			}else{
				d.day = "";
				frm.refresh_field(d.parentfield);
			}
		

	},



});
