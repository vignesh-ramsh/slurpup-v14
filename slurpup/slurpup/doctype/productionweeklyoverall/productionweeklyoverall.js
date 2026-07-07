// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('ProductionWeeklyOverall', {
	// refresh: function(frm) {

	refresh_values : function(frm){
		frm.trigger('week');
	},

	week: function(frm){
		//console.log("inside week");

		let week = frm.doc.week;
		let vegCombination = frm.doc.vegcombination;

		//get value in JS itself
		frappe.model.get_value('WeekDef', {'name': week}, ['startdate','enddate'],
			  function(r) {
			  	frm.set_value("startdate",r["startdate"])
			  	frm.set_value("enddate",r["enddate"])
			  })

		//fill up the child table with values.
		let dicts = ''
		frappe.call({ 		// call with all options
				    method: 'slurpup.slurpup.doctype.productionweeklyoverall.productionweeklyoverall.getWeeklyOverallDetails',
				    args: {
				    	cookingWeek: week,
				    	vegcombination:vegCombination,
				    },
				    // freeze the screen until the request is completed
				    freeze: true,
				    callback: (r) => {
				    	dicts = r.message

				    	//we want to remove all entries from the child table incase its not empty.
						if (typeof frm.doc.recipeinfo !== "undefined") {
							if (frm.doc.recipeinfo.length !== 0){
								var table_size = frm.doc.recipeinfo.length;
								for (var i = 0; i <= table_size; i++) {
									frm.doc.recipeinfo.splice(0, 1);
									frm.refresh_field('recipeinfo');
								}
							}
						}

				    	for (const [key, value]  of Object.entries(dicts)) {
				    		var childTable = cur_frm.add_child("recipeinfo");
				    		childTable.recipe = key;
				    		childTable.deliveryquantity = value["DQ"];
				    		childTable.cookingquantity = value["CQ"];
				    		childTable.deliveryprice = value["DP"];
				    		childTable.discountedprice = value["DiscP"];
				    		childTable.rawitemscost = value["RawP"];
				    		cur_frm.refresh_fields("recipeinfo");
				    	}

				    	//sum up and get the values of the totals

		    			var totalD = 0;
		    			var totalDisc = 0;
		    			var totalRawItem = 0;
						frm.doc.recipeinfo.forEach(function(d){
								totalD += d.deliveryprice;
								totalDisc += d.discountedprice;
								totalRawItem += d.rawitemscost;
							})
						frm.set_value("total_delivery_price",totalD);
						frm.set_value("total_discounted_price",totalDisc);
						frm.set_value("total_raw_item_price",totalRawItem);

				    },
				    error: (r) => {
				    	console.log('error' + r.message);
				        // on error
				    },
			});

		console.log(dicts)

	}
});
