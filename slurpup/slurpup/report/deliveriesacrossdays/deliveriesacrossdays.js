// Copyright (c) 2016, harsha and contributors
// For license information, please see license.txt
/* eslint-disable */

frappe.query_reports["DeliveriesAcrossDays"] = {	
	"filters": [
		{
            "fieldname":"cookingweek",
            "label": __("CookingWeek"),
            "fieldtype": "Link",
            "options": "WeekDef",
        },
		{
            "fieldname":"daterange",
            "label": __("DateRange"),
            "fieldtype": "DateRange",
        },
        {
        	"fieldname":"customer",
            "label": __("Customer"),
            "fieldtype": "Link",
            "options": "Customers",
        },
        {
            "fieldname":"vegCombination",
            "label": __("VegCombination"),
            "fieldtype": "Link",
            "options": "VegCombinations",
            "default":"Carrot-Broccoli"
        },
        {
            "fieldname":"prices",
            "label": __("ShowSalesPrices"),
            "fieldtype": "Check",
        },
     
	],

	onload: function(report) {

    // --- AUTO SELECT DEFAULT COOKING WEEK BASED ON TODAY ---
    let today = frappe.datetime.get_today();

    frappe.call({
      method: "frappe.client.get_list",
      args: {
        doctype: "WeekDef",
        fields: ["name", "startdate", "enddate", "weekno"],
        filters: [
          ["WeekDef", "startdate", "<=", today],
          ["WeekDef", "enddate", ">=", today],
          ["WeekDef", "weekno", "!=", "0"]
        ],
        limit_page_length: 1
      },
      callback: function (r) {
        if (r.message && r.message.length) {
          const week_name = r.message[0].name;

          try {
            report.set_filter_value("cookingweek", week_name);
          } catch (e) {
            if (
              frappe.query_report &&
              frappe.query_report.filters_by_name &&
              frappe.query_report.filters_by_name.cookingweek
            ) {
              frappe.query_report.filters_by_name.cookingweek.set_input(week_name);
            }
          }
        }
      }
    });
    // --------------------------------------------------------
		
    //menu action to create production overall doctype
    report.page.add_action_item('Create/Update Production Overall', function() {
      let weekName = frappe.query_report.filters[0].value;
      let veg_combination = frappe.query_report.filters[3].value;
      let dlvry_sales_chkbox = frappe.query_report.filters[4].last_value;

      if (weekName === null){
        frappe.msgprint("Select a Cooking Week first!")
      }
      else if (dlvry_sales_chkbox === 1){
        frappe.msgprint("De-Select 'Show Sales Price' Checkbox first")
      }
      else{
        let docname = weekName +"_Overall"
        //Check if there is an already existing doctype.
        frappe.model.get_value('ProductionWeeklyOverall', {'name': docname}, ['name'],
        function(r) {
          if (Object.entries(r).length === 0){ //#create a new doc
              window.open("/app/productionweeklyoverall/new-productionweeklyoverall-1?"+"&week="+weekName + "&vegcombination=" + veg_combination);
          }else{
              window.open("/app/productionweeklyoverall/" + docname)
          }
        })
        
      }

    })

    report.page.add_action_item('Create/Update Weekly Expenses DocType', function() {
      let weekName = frappe.query_report.filters[0].value;
      let veg_combination = frappe.query_report.filters[3].value;
      let dlvry_sales_chkbox = frappe.query_report.filters[4].last_value;

      if (weekName === null){
        frappe.msgprint("Select a Cooking Week first!")
      }
      else if (dlvry_sales_chkbox === 1){
        frappe.msgprint("De-Select 'Show Sales Price' Checkbox first")
      }
      else{
        let docname = weekName
        //Check if there is an already existing doctype.
        frappe.model.get_value('WklyExpenditure', {'name': docname}, ['name'],
        function(r) {
          if (Object.entries(r).length === 0){ //#create a new doc
              window.open("/app/weeklyexpenses/new-weeklyexpenses-1?"+"&week="+weekName + "&vegcombination=" + veg_combination);
          }else{
              window.open("/app/weeklyexpenses/" + docname)
          }
        })
        
      }

    })


    //menu action to show recipe quantities
    report.page.add_action_item('Get Recipe Quantities', function() {
       let weekName = frappe.query_report.filters[0].value;
       let dlvry_sales_chkbox = frappe.query_report.filters[4].last_value;
       if (weekName === null){
        frappe.msgprint("Select a Cooking Week first!")
      }else if (dlvry_sales_chkbox === 1){
        frappe.msgprint("De-Select 'Show Sales Price' Checkbox first")
      }else{
        summary = frappe.query_report.raw_data.report_summary;
        filters = frappe.query_report.filters

        week_filter_val = filters[0].value
        week_filter_name = "CQ"
        
        veg_combination_val = filters[3].value
        veg_combination_name = "vegCombination"

        //if we want to open the report in a new tab we need to send the filter values in the url itself.
        //so two oprions, once with frappe.set route/route options which doesnt show the filter options in the url but opens 
        //opens in the same tab, and one which shows the variables in the url but opens in a new tab.

        let route_options_dict = {}
        route_string = ""
        for (var i = 0; i < summary.length; i++) {
          split_idx = summary[i]["label"].lastIndexOf(" ");
          name  = summary[i]["label"].substr(0, split_idx)
          console.log(name)
          value_splits = summary[i]["value"].split("/") //value has both delivery and cooking quantities
          if (value_splits.length > 1){
              value = value_splits[1];
          }else{
            value = value_splits[0]
          }
          route_options_dict[name] = String(value);
          
          //to get the url route string
          if (i === 0){
            route_string = "/"+name+":"+value; //first variable starts with ?
          }
          else{
            route_string = route_string + "/" + name+":"+value; //then &s btw other vars
          }
        }

        // add the cooking Week and vegcombination also to the list of variables passed  
        route_string = route_string + "/" + week_filter_name+":"+week_filter_val;   
        route_string = route_string + "/" + veg_combination_name+":"+veg_combination_val;   

        console.log(route_string)
        window.open("/app/CookingReport" + route_string);
      }

    })

     


		report.page.add_inner_button(__("See Raw Material Report"), function() {
  
   			summary = frappe.query_report.raw_data.report_summary;
        filters = frappe.query_report.filters
        week_filter_val = filters[0].value
        week_filter_name = "CQ"
        
        veg_combination_val = filters[3].value
        veg_combination_name = "vegCombination"

   			//if we want to open the report in a new tab we need to send the filter values in the url itself.
   			//so two oprions, once with frappe.set route/route options which doesnt show the filter options in the url but opens 
   			//opens in the same tab, and one which shows the variables in the url but opens in a new tab.

   			let route_options_dict = {}
   			route_string = ""
   			for (var i = 0; i < summary.length; i++) {
   				name = summary[i]["label"].split(" ")[0];
          value_splits = summary[i]["value"].split("/") //value has both delivery and cooking quantities
   				if (value_splits.length > 1){
              value = value_splits[1];
          }else{
            value = value_splits[0]
          }
   				route_options_dict[name] = String(value);
   				
   				//to get the url route string
   				if (i === 0){
   					route_string = "?"+name+"="+value; //first variable starts with ?
   				}
   				else{
   					route_string = route_string + "&" + name+"="+value; //then &s btw other vars
   				}
   			}

        // add the cooking Week and vegcombination also to the list of variables passed  
        route_string = route_string + "&" + week_filter_name+"="+week_filter_val;   
        route_string = route_string + "&" + veg_combination_name+"="+veg_combination_val;   
   			//to OPEN IN SAME TAB
   			//frappe.route_options = route_options_dict
   			//frappe.set_route( "query-report", "RawItemReport" );

   			//TO open in new Tab
   			window.open("RawItemReport" +route_string);

		});

		report.page.set_title("Weekly Cooking Planner");

	}

};
