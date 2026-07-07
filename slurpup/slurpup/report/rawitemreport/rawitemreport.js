// Copyright (c) 2016, harsha and contributors
// For license information, please see license.txt
/* eslint-disable */

frappe.require("assets/slurpup/js/raw_item_report_filter.js", function() {

    // code to set the filters to be all the doctypes from  recipes
    let filters = get_all_recipeItems_for_filters();

    frappe.query_reports["RawItemReport"] = {
    	'filters' : filters['filters'],
    	
    	 onload: function(report) {
			report.page.set_title("Raw Material Report");
		}
	
    }
    
})


