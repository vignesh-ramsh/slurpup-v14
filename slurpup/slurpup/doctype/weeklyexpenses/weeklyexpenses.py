# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

from frappe.model.document import Document
import frappe
from frappe.model.document import Document
from pprint import pprint


class WeeklyExpenses(Document):
    def validate(self):
        self.sort_items_by_recipe('purchaseitemsmeat')
        self.sort_items_by_recipe('purchaseitemsveg')

    def sort_items_by_recipe(self, tablefield):
        items = getattr(self, tablefield, None)
        if not items or len(items) < 2:
            return

        # Sort by recipe
        sorted_items = sorted(items, key=lambda x: (x.recipe or '').lower())

        # Update idx values
        for idx, item in enumerate(sorted_items, start=1):
            item.idx = idx

        setattr(self, tablefield, sorted_items)

@frappe.whitelist()
def getWklyExpenditure(cookingWeek,vegcombination):

    #print (cookingWeek)

    #get all the deliveries
    all_deliveries = frappe.get_all("Delivery",[["cookingweek","=",cookingWeek]],["product","units","parent","customer"])

#    print (all_deliveries)

    #now get the total deliveries for each type of recipe.
    purchasedict = {}
    customerQs= {}
    for delivery in all_deliveries:
        name,quantity,price,recipe,category = frappe.db.get_value("Items",delivery["product"],["name1","quantity","price","recipe","category"])
    
        #for broths no recipe
        if recipe is not None:
            recipeName = recipe 
        else:
            recipeName = name

        if category not in purchasedict.keys():
            purchasedict[category] = {}

        if recipeName not in purchasedict[category].keys():
            purchasedict[category][recipeName] = {}
            purchasedict[category][recipeName]["DQ"] = int(quantity) * float(delivery["units"])
        else:
            purchasedict[category][recipeName]["DQ"] += int(quantity) * float(delivery["units"])

        if recipeName not in customerQs.keys():
            customerQs[recipeName] = {}
        
        if delivery['customer'] not in customerQs[recipeName]:
            customerQs[recipeName][delivery['customer']] = {}

        if "DQ" not in customerQs[recipeName][delivery['customer']].keys():
            customerQs[recipeName][delivery['customer']]["DQ"] = int(quantity) * float(delivery["units"]) #purchasedict[category][recipeName]["DQ"]
        else:
            customerQs[recipeName][delivery['customer']]["DQ"] += int(quantity) * float(delivery["units"])

    #print(customerQs)
    #print(purchasedict)
    #print (customerDQs)
    all_recipes = frappe.db.get_list('Recipes', pluck='name')
    #To get the cooking Quantities, we take each recipe and its quantitiy and 
    #apply the recipe multiplier and adder formula.
    for category in purchasedict.keys():
        for recipeName in purchasedict[category].keys():
            if recipeName in all_recipes :
                multiplier,adder = frappe.db.get_value("Recipes",recipeName,["multiplier","adder"])
                purchasedict[category][recipeName]["CQ"] = round((int(purchasedict[category][recipeName]["DQ"]) * float(multiplier)) + float(adder))
            else:
                purchasedict[category][recipeName]["CQ"] = purchasedict[category][recipeName]["DQ"]

            #add a customers key to the purchase dict
            if 'CustomerDQs' not in purchasedict[category][recipeName].keys():
                purchasedict[category][recipeName]["CustomerDQs"] = {}

            if 'CustomerCQs' not in purchasedict[category][recipeName].keys():
                purchasedict[category][recipeName]["CustomerCQs"] = {}

            for customer in customerQs[recipeName].keys():
                 if recipeName in all_recipes :
                    customerQs[recipeName][customer]["CQ"] = round((int(customerQs[recipeName][customer]["DQ"]) * float(multiplier)) + float(adder))
                 else:
                    customerQs[recipeName][customer]["CQ"]= customerQs[recipeName][customer]["DQ"]

                 purchasedict[category][recipeName]["CustomerCQs"][customer] = customerQs[recipeName][customer]["CQ"]
                 purchasedict[category][recipeName]["CustomerDQs"][customer] = customerQs[recipeName][customer]["DQ"]

    #pprint (purchasedict)
    #pprint(customerQs)
    
    #Generate a new key in the purchase Dict with customer and their Quantities



    #get Raw Item Cost
    #Except for Broth,cheese chews and cracklets
    
    veg1,veg2 = vegcombination.split("-")

    for category in purchasedict.keys():
        for recipeName in purchasedict[category].keys():
            if recipeName in all_recipes: 
                CQ = purchasedict[category][recipeName]["CQ"]
                #first get the recipe DOC and the baseQuantitiy, name and recipe items
                recipeObj = frappe.get_doc("Recipes",recipeName);
                baseQuantity = recipeObj.basequantity;
                recipe_items =  recipeObj.recipe;

                recipe_multiplier = (float(CQ)/float(baseQuantity)) 

                #print ("recipename = " + str(recipeName))
                #print ("baseQuantity = " + str(baseQuantity))
                #print ("cooking_quantity = " + str(CQ))
                #print ("recipe_multiplier = " + str(recipe_multiplier))

                #then calculate how much raw_item req for the cooking quantity
                raw_items = {}
                totalCost = 0
                for i in range(len(recipe_items)):
                    req_raw_item = recipe_items[i].items
                    if req_raw_item == "Vegetable1":
                        req_raw_item = veg1
                    if req_raw_item == "Vegetable2":
                        req_raw_item = veg2
                    
                    req_base_quantity = recipe_items[i].quantity
                    req_for_cooking_quantity = recipe_multiplier * float(req_base_quantity)
                    #get price of this amount of the raw_item
                    buyingQty,buyingPrice,buyingUnits,buyingCategory=frappe.db.get_value("RawItems",req_raw_item,["quantity","price","units","category"])   
                    price_for_CQ = round((req_for_cooking_quantity/float(buyingQty))  * float(buyingPrice),2)

                    if buyingCategory not in raw_items.keys():
                        raw_items[buyingCategory] = {}

                    raw_items[buyingCategory][req_raw_item] = {}
                    raw_items[buyingCategory][req_raw_item]["CQ"] = req_for_cooking_quantity
                    raw_items[buyingCategory][req_raw_item]["CQprice"] = price_for_CQ

                purchasedict[category][recipeName]["items"] = raw_items     

            else:
                totalCost = 0
                raw_items = {}
                purchasedict[category][recipeName]["items"] = raw_items


    #now get final data in format correct for purchase plan
    meat_total = {}
    veg_total = {}
    organs_total = {}
    for category in purchasedict.keys():
        meat_total[category] = {}
        organs_total[category] = {}
        for recipeName in purchasedict[category].keys():
            recipeDict = purchasedict[category][recipeName]
            if "Meat" in recipeDict["items"].keys():
                for key in recipeDict["items"]["Meat"].keys():
                    if key not in meat_total[category].keys():
                        meat_total[category][key] = {}
                        meat_total[category][key] = {"Q":recipeDict["items"]["Meat"][key]["CQ"],"C":recipeDict["items"]["Meat"][key]["CQprice"]}
                    else:
                        meat_total[category][key]["Q"] += recipeDict["items"]["Meat"][key]["CQ"]
                        meat_total[category][key]["C"] += recipeDict["items"]["Meat"][key]["CQprice"]

            if "Organs" in recipeDict["items"].keys():
                for key in recipeDict["items"]["Organs"].keys():
                    if key not in organs_total[category].keys():
                        organs_total[category][key] = {}
                        organs_total[category][key] = {"Q":recipeDict["items"]["Organs"][key]["CQ"],"C":recipeDict["items"]["Organs"][key]["CQprice"]}
                    else:
                        organs_total[category][key]["Q"] += recipeDict["items"]["Organs"][key]["CQ"]
                        organs_total[category][key]["C"] += recipeDict["items"]["Organs"][key]["CQprice"]

            if "Vegetables" in recipeDict["items"].keys():
                for key in recipeDict["items"]["Vegetables"].keys():
                    if key not in veg_total.keys():
                        veg_total[key] = {}
                        veg_total[key] = {"Q":recipeDict["items"]["Vegetables"][key]["CQ"],"C":recipeDict["items"]["Vegetables"][key]["CQprice"]}
                    else:
                        veg_total[key]["Q"] += recipeDict["items"]["Vegetables"][key]["CQ"]
                        veg_total[key]["C"] += recipeDict["items"]["Vegetables"][key]["CQprice"]
                #print ((category,recipeName,recipeDict["items"]["Meat"]))
    
    
    #print ("***************")
    #pprint (meat_total)
    #print ("***************")
    #pprint (veg_total)
    #print ("***************")
    #pprint (organs_total)
    
    #charanya wanted to print items in a different way. ie: Meat1 - customised/regular/organs then Meat2 -sutomised/regular/organs...
    meatOrgans = {}
    first_three = ["Mutton","Chicken","Beef"]
    for category in meat_total.keys():
        for meat in meat_total[category].keys():
            if meat not in meatOrgans.keys():
                meatOrgans[meat] = {}
            meatOrgans[meat][category]= meat_total[category][meat]

    #print (organs_total)
    for category in organs_total.keys():
	    for meatOrgan in organs_total[category].keys(): #strings are Beef Organs / Mutton Organs etc
	        if meatOrgan in meatOrgans.keys():
	            meatOrgans[meatOrgan]["ORGANS"]['C'] += organs_total[category][meatOrgan]['C']
	            meatOrgans[meatOrgan]["ORGANS"]['Q'] += organs_total[category][meatOrgan]['Q']
	        else:
	            meatOrgans[meatOrgan] = {}
	            meatOrgans[meatOrgan]["ORGANS"] = organs_total[category][meatOrgan]
    print (meatOrgans)

    list_string = printitems(purchasedict)

    data = {}
    data["HTML"] = list_string
    data["meat"] = meat_total
    data["veg"] = veg_total
    data["organs"] = organs_total
    data["meatOrgans"] = meatOrgans

    return  data
    


def printitems(dictObj, indent=1):
    p = []
    p.append('<ul>\n')
    for k,v in dictObj.items():
        if isinstance(v, dict):
            p.append('<li>'+ str(k)+ ':')
            p.append(printitems(v))
            p.append('</li>')
        else:
            p.append('<li>'+ str(k)+ ':'+ str(v)+ '</li>')
    p.append('</ul>\n')
    return '\n'.join(p)


@frappe.whitelist()
def getRawItemParams(rawItem):
    price = frappe.db.get_value("RawItems",rawItem,"price")
    raw_q = frappe.db.get_value("RawItems",rawItem,"quantity")

    return {'price' : price, 'quantity':raw_q}


@frappe.whitelist()
def getRawItemParams(rawItem):
    price = frappe.db.get_value("RawItems",rawItem,"price")
    raw_q = frappe.db.get_value("RawItems",rawItem,"quantity")

    return {'price' : price, 'quantity':raw_q}

@frappe.whitelist()
def Credit_Ramanis_AC(previousEntry,transferred,actual,week):
	#then no previous record so we create a new one.
	account  = frappe.get_doc("Accounts", "Ramani")

	if previousEntry == "":
		#create a record
		row = account.append('record', {})
		row.date = frappe.utils.nowdate()
		row.amount = transferred
		row.type = 'CREDIT'
		row.notes = week
		account.save()

		latest_entry = account.record[-1].name
	else:
		print ("previousEntry" + str(previousEntry))
		for record in account.record:
			if record.name == previousEntry:
				record.amount = transferred
				break

		account.save()
		latest_entry = previousEntry

	total = 0
	for record in account.record:
		record_type = record.type
		amount = float(record.amount)
		if record_type == 'CREDIT':
			total += amount
		else:
			total -= amount
	
	account.outstanding = total
	account.save()
	
	return {"outstanding":total,"latest_entry" : latest_entry}
	

@frappe.whitelist()
def Debit_Ramanis_AC(previousEntry,transferred,actual,week):
	account  = frappe.get_doc("Accounts", "Ramani")

	if previousEntry == "":
		#create a record
		row = account.append('record', {})
		row.date = frappe.utils.nowdate()
		row.amount = actual
		row.type = 'DEBIT'
		row.notes = week
		account.save()

		latest_entry = account.record[-1].name
	else:
		for record in account.record:
			if record.name == previousEntry:
				record.amount = actual
				break

		account.save()
		latest_entry = previousEntry

	total = 0
	for record in account.record:
		record_type = record.type
		amount = float(record.amount)
		if record_type == 'CREDIT':
			total += amount
		else:
			total -= amount
	
	account.outstanding = total
	account.save()

	return {"outstanding":total,"latest_entry" : latest_entry}
	
