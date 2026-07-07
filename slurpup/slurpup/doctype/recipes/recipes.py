# -*- coding: utf-8 -*-
# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document

class Recipes(Document):
    pass



@frappe.whitelist()
def get_raw_item_report_filters():

    recipes = frappe.get_list('Recipes', fields=['name'],order_by="name")
    
    filter_data = []
    for recipe in recipes:
        filter_dict = {"fieldname" : recipe.name,
                       "label": str(recipe.name) + (" grams"),
                       "fieldtype": "Data"
                       }
        filter_data.append(filter_dict)

    #add the vegetable combination filter also.
    filter_dict = {"fieldname" : 'vegCombination',
                   "label": "Vegetable Combination",
                   "fieldtype": "Link",
                   "options" : "VegCombinations",
                   }

    filter_data.append(filter_dict)


    data = {}
    data["filters"] = filter_data


    return data


