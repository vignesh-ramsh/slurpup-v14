// Copyright (c) 2016, harsha and contributors
// For license information, please see license.txt
/* eslint-disable */

frappe.query_reports["All Deliveries"] = {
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
        	"fieldname":"product",
            "label": __("Product"),
            "fieldtype": "Link",
            "options": "Items",
        },
        {
        	"fieldname":"deliveryagent",
            "label": __("DeliveryAgent"),
            "fieldtype": "Select",
            "options": ["Zapster","Self-Pickup","Manikandan","Swiggy","Dunzo","Rapido"],
        },
        {
        	"fieldname":"deliverystatus",
            "label": __("DeliveryStatus"),
            "fieldtype": "Select",
            "options": ["Sent","Cancelled"],
        },
  
	],

};
