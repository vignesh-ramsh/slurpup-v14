// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('WeeklyExpenses', {
    onload: function(frm) {
        // Check if a week parameter was passed in the URL
        const url_params = frappe.utils.get_query_params();
        if (url_params.week && !frm.doc.week) {
            frm.set_value('week', url_params.week);
        }

        // Similarly, if vegcombination is passed, set it too
        if (url_params.vegcombination && !frm.doc.vegcombination) {
            frm.set_value('vegcombination', url_params.vegcombination);
        }
    }
});

frappe.ui.form.on('WeeklyExpenses', {
    refresh: function(frm) {
        // Add custom button to sort both tables
        frm.add_custom_button(__('Sort Items by Recipe'), function() {
            sort_child_tables(frm);
        });
    },

    validate: function(frm) {
        // Sort both tables before saving
        sort_child_tables(frm);
    }
});

function sort_child_tables(frm) {
    // Sort meat items
    if (frm.doc.purchaseitemsmeat && frm.doc.purchaseitemsmeat.length > 1) {
        sort_by_recipe(frm, 'purchaseitemsmeat');
    }

    // Sort veg items
    if (frm.doc.purchaseitemsveg && frm.doc.purchaseitemsveg.length > 1) {
        sort_by_recipe(frm, 'purchaseitemsveg');
    }

    frm.refresh_fields();
}

function sort_by_recipe(frm, fieldname) {
    let items = frm.doc[fieldname];

    // Sort alphabetically by recipe (case-insensitive)
    items.sort(function(a, b) {
        let recipe_a = (a.recipe || '').toLowerCase();
        let recipe_b = (b.recipe || '').toLowerCase();

        if (recipe_a < recipe_b) return -1;
        if (recipe_a > recipe_b) return 1;
        return 0;
    });

    // Reassign idx after sorting
    for (let i = 0; i < items.length; i++) {
        items[i].idx = i + 1;
    }
}

frappe.ui.form.on('WeeklyExpenses', {


    refresh_values : function(frm){
        frm.trigger('week');
    },


    force_refresh: function(frm){ //planned expenses
        refresh_meat_total(frm);
        refresh_veg_total(frm);
        refresh_total_planned(frm);     

    },

    refresh_html : function(frm){

        let week = frm.doc.week;        
        let vegCombination = frm.doc.vegcombination;
        
        let dicts = ''
        let html = ''
        frappe.call({       // call with all options
                    method: 'slurpup.slurpup.doctype.weeklyexpenses.weeklyexpenses.getWklyExpenditure',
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

    credit_ramani : function(frm){
        let cookingWeek = frm.doc.week
        let transferred_amount = frm.doc.transferredamount
        let creditRecord =  frm.doc.credit_record
        if (typeof(creditRecord) === 'undefined'){
                creditRecord = ""
            }
        //We check if this weekly expense is there in  Ramani Accounts.If its not there we create a new row.Else
        //we just update the old Row. And return a Dialog with the current outstanding amount.
        frappe.call({       // call with all options
                    method: 'slurpup.slurpup.doctype.weeklyexpenses.weeklyexpenses.Credit_Ramanis_AC',
                    args: {
                        previousEntry: creditRecord,
                        transferred: transferred_amount,
                        actual:-1,
                        week : cookingWeek
                    },
                    // freeze the screen until the request is completed
                    freeze: true,
                    callback: (r) => {
                        let  dicts = r.message
                        frm.set_value("credit_record",dicts['latest_entry'])
                        frappe.msgprint({
                            title: 'Ramani Balance',
                            indicator: 'green',
                            message: "Amount with Ramani is " + dicts["outstanding"]
                            }
                        )
                    }
                })
    },

     debit_ramani : function(frm){
        let cookingWeek = frm.doc.week
        let actual_amount = frm.doc.actual_amount
        let debitRecord =  frm.doc.debit_record
        if (typeof(debitRecord) === 'undefined'){
                debitRecord = ""
            }
        //We check if this weekly expense is there in  Ramani Accounts.If its not there we create a new row.Else
        //we just update the old Row. And return a Dialog with the current outstanding amount.
        frappe.call({       // call with all options
                    method: 'slurpup.slurpup.doctype.weeklyexpenses.weeklyexpenses.Debit_Ramanis_AC',
                    args: {
                        previousEntry: debitRecord,
                        transferred: -1,
                        actual:actual_amount,
                        week : cookingWeek
                    },
                    // freeze the screen until the request is completed
                    freeze: true,
                    callback: (r) => {
                        let  dicts = r.message
                        frm.set_value("debit_record",dicts['latest_entry'])
                        frappe.msgprint({
                            title: 'Ramani Balance',
                            indicator: 'green',
                            message: "Amount with Ramani is " + dicts["outstanding"]
                            }
                        )
                    }
                })
    },

    week: function(frm){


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
        frappe.call({       // call with all options
                    method: 'slurpup.slurpup.doctype.weeklyexpenses.weeklyexpenses.getWklyExpenditure',
                    args: {
                        cookingWeek: week,
                        vegcombination:vegCombination,
                    },
                    // freeze the screen until the request is completed
                    freeze: true,
                    callback: (r) => {
                        dicts = r.message

                        // ADD the meat values to the meat table
                        //console.log(dicts["meatOrgans"])
                        var modified_row_idxs = []
                        for (const [meatName, meatObj]  of Object.entries(dicts["meatOrgans"])) {                           
                            if (Object.keys(meatObj).length !== 0){
                                for (const [categoryName, categoryObj]  of Object.entries(meatObj)){
                                        //look for a row with the same recipe and category and update the quantitiy and cost for that row.
                                        //if row not found create a new row.
                                        //keep a track off all rows modified, and then remove the rows that werent touched.
                                        var table_size = 0 
                                        if (typeof frm.doc.purchaseitemsmeat !== "undefined"){
                                                table_size = frm.doc.purchaseitemsmeat.length;
                                        }
                                    
                                        var foundRow = 0
                                        for (var i = 0; i < table_size; i++) {
                                            var category_row = frm.doc.purchaseitemsmeat[i].category;
                                            var item = frm.doc.purchaseitemsmeat[i].recipe;

                                            if ((category_row === categoryName) && (item === meatName)){
                                                frm.doc.purchaseitemsmeat[i].quantity = categoryObj["Q"];
                                                frm.doc.purchaseitemsmeat[i].expectedcost = categoryObj["C"];
                                                foundRow = 1
                                                cur_frm.refresh_fields("purchaseitemsmeat");
                                                modified_row_idxs.push(i)
                                                break;
                                            }
                                        }

                                        if (foundRow === 0){
                                            var childTable = cur_frm.add_child("purchaseitemsmeat");
                                            childTable.category = categoryName;
                                            childTable.recipe = meatName;
                                            childTable.quantity = categoryObj["Q"];
                                            childTable.expectedcost = categoryObj["C"];
                                            cur_frm.refresh_fields("purchaseitemsmeat");

                                            modified_row_idxs.push(frm.doc.purchaseitemsmeat.length - 1)
                                        }
        
                                    }
                                }
                        }
                        
                        //remove rows not in this idx list
                        for( var i = frm.doc.purchaseitemsmeat.length - 1 ; i >= 0 ; i--){
                                if (modified_row_idxs.includes(i) === false){
                                    frm.doc.purchaseitemsmeat.splice(i,1);
                                }
                            }
                        cur_frm.refresh_fields("purchaseitemsmeat");

                        for( var i = 0; i <= frm.doc.purchaseitemsmeat.length -1 ; i++){
                                frm.doc.purchaseitemsmeat[i].idx = i + 1;
                            }
                        cur_frm.refresh_fields("purchaseitemsmeat")
                        

                        //Add the vegetable values to the veg column
                        var total_veg = 0;
                        var modified_row_idxs = []
                        //console.log(dicts["veg"])

                        for (const [veg, vegObj]  of Object.entries(dicts["veg"])) {    
                                    //look for a row with the same recipe and category and update the quantitiy and cost for that row.
                                    //if row not found create a new row.
                                        var table_size = 0 
                                        if (typeof frm.doc.purchaseitemsveg !== "undefined"){
                                                table_size = frm.doc.purchaseitemsveg.length;
                                        }
                                
                                        var foundRow = 0
                                        for (var i = 0; i < table_size; i++) {
                                            var item = frm.doc.purchaseitemsveg[i].recipe;

                                            if (item === veg){
                                                frm.doc.purchaseitemsveg[i].quantity = vegObj["Q"];
                                                frm.doc.purchaseitemsveg[i].expectedcost = vegObj["C"];
                                                foundRow = 1
                                                cur_frm.refresh_fields("purchaseitemsveg");
                                                modified_row_idxs.push(i)
                                                break;
                                            }
                                        }

                                        if (foundRow === 0){
                                            var childTable = cur_frm.add_child("purchaseitemsveg");
                                            childTable.category = "All";
                                            childTable.recipe = veg;
                                            childTable.quantity = vegObj["Q"];
                                            childTable.expectedcost = vegObj["C"];
                                            cur_frm.refresh_fields("purchaseitemsveg");
                                            modified_row_idxs.push(frm.doc.purchaseitemsveg.length - 1)
                                        }
                            }

                            //remove rows not in this idx list
                            for( var i = frm.doc.purchaseitemsveg.length-1  ; i >=0 ; i--){
                                    if (modified_row_idxs.includes(i) === false){
                                        frm.doc.purchaseitemsveg.splice(i,1);
                                    }
                                }
                            cur_frm.refresh_fields("purchaseitemsveg");

                            //REORDER INDEXES
                            for( var i = 0; i <= frm.doc.purchaseitemsveg.length -1 ; i++){
                                frm.doc.purchaseitemsveg[i].idx = i + 1;
                            }
                           cur_frm.refresh_fields("purchaseitemsveg")

                           //Sum up the amounts and add it to the total
                           refresh_meat_total(cur_frm);
                           refresh_veg_total(cur_frm);
                           refresh_total_planned(cur_frm);

                    
                        //HTML
                        html = dicts["HTML"]
                        $(frm.fields_dict['breakup'].wrapper).html(html);

                    }
                })
    }

});



frappe.ui.form.on('WklyPurchasePlanItems', {

    purchaseitemsmeat_remove: function(frm) {
            refresh_meat_total(cur_frm);
            refresh_total_planned(cur_frm);
    },
    
    purchaseitemsveg_remove: function(frm) {
        refresh_veg_total(cur_frm);
        refresh_total_planned(cur_frm);
    },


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

    quantity:function(frm,cdt,cdn){

        var r = locals[cdt][cdn]
        var newQ = r.quantity
        var newCost = 0;
        frappe.call({       // call with all options
                    method: 'slurpup.slurpup.doctype.weeklyexpenses.weeklyexpenses.getRawItemParams',
                    args: {
                        rawItem: r.recipe,
                    },
                    // freeze the screen until the request is completed
                    freeze: true,
                    async : false,
                    callback: (r) => {
                        var dicts = r.message
                        var price = dicts['price']
                        var quantity_raw = dicts['quantity']
                        newCost =  newQ * price / quantity_raw;                     
                }
            })
        r.expectedcost = newCost;
        frm.refresh_field(r.parentfield);
        
        refresh_meat_total(cur_frm);
        refresh_veg_total(cur_frm);
        refresh_total_planned(cur_frm);        
    },

    expectedcost:function(frm,cdt,cdn){
        refresh_meat_total(frm);
        refresh_veg_total(frm);
        refresh_total_planned(frm);  
    }

});

frappe.ui.form.on('MeatActualItems', {

    meat_table_remove: function(frm) {
        refresh_ramani_actual(frm);
        calc_final_amount(frm);
    },

    boughtquantity:function(frm,cdt,cdn){

        var z = locals[cdt][cdn]
        var newQ = z.boughtquantity;
        var newCost = 0;
        frappe.call({       // call with all options
                    method: 'slurpup.slurpup.doctype.weeklyexpenses.weeklyexpenses.getRawItemParams',
                    args: {
                        rawItem: z.item,
                    },
                    // freeze the screen until the request is completed
                    freeze: true,
                    async : false,
                    callback: (r) => {
                        var dicts = r.message
                        var price = dicts['price']
                        var quantity_raw = dicts['quantity']
                        newCost =  newQ * price / quantity_raw;                     
                }
            })
        z.estimatedcost = newCost;
        frm.refresh_field(z.parentfield);  
    },

    actualcost:function(frm,cdt,cdn){
        refresh_ramani_actual(frm);
        calc_final_amount(frm)
    }

});

frappe.ui.form.on('OtherExpenditureTableItems', {

    ramanimisc_remove: function(frm,cdt,cdn) {
        refresh_ramani_actual(frm);
        calc_final_amount(frm)
    },

    other_items_remove: function(frm,cdt,cdn) {
        calc_final_amount(frm);
    },

    amount:function(frm,cdt,cdn){
        var z = locals[cdt][cdn]
        //only if we add something in ramani_misc table( ramanis actual) , add the value to the ramani total
        if (z.parentfield === 'ramanimisc'){
            refresh_ramani_actual(frm);
            calc_final_amount(frm)
        }
        if (z.parentfield === 'other_items'){
            calc_final_amount(frm);
        }
    }

});


//planned meat
let refresh_meat_total = function(frm){
        var totalMeat = 0;
        var totalMeatActual = 0;
        if (typeof frm.doc.purchaseitemsmeat !== 'undefined'){
                frm.doc.purchaseitemsmeat.forEach(function(d){
                    totalMeat += d.expectedcost;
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
}

//planned veg
let refresh_veg_total = function(frm){
        var totalVeg = 0;
        if (typeof frm.doc.purchaseitemsveg !== 'undefined'){
                frm.doc.purchaseitemsveg.forEach(function(d){
                    totalVeg += d.expectedcost;
                })
            }
        frm.set_value("total_veg",totalVeg);

}

let refresh_total_planned = function(frm){
        let total_meat = frm.doc.total_meat;
        let total_veg = frm.doc.total_veg;

        frm.set_value("weeklycost", total_meat+ total_veg);
}


//actual ramani bills
let refresh_ramani_actual = function(frm){
        var totalMeatactual = 0;
        if (typeof frm.doc.meat_table !== 'undefined'){
                frm.doc.meat_table.forEach(function(d){
                    totalMeatactual += d.actualcost;
                })
            }

        var totalVegAndMiscActual = 0
        if (typeof frm.doc.ramanimisc !== 'undefined'){
                frm.doc.ramanimisc.forEach(function(d){
                    totalVegAndMiscActual += d.amount;
                })
            }

        frm.set_value("actual_amount",totalVegAndMiscActual + totalMeatactual);
 }


let calc_final_amount = function(frm){

    let ramani_total = frm.doc.actual_amount
    let other_total = 0
    if (typeof frm.doc.other_items !== 'undefined'){
                frm.doc.other_items.forEach(function(d){
                other_total += d.amount;
                })
        }
    let weekly_total = ramani_total + other_total
    frm.set_value("final_weekly",weekly_total);

} 

frappe.ui.form.on('Long_Term_Expenses', {


    long_term_expense_table_remove: function(frm,cdt,cdn) {
        calc_final_amount_long_term(frm);
    },

    amount:function(frm,cdt,cdn){
        var z = locals[cdt][cdn]
        if (z.parentfield === 'long_term_expense_table'){
            calc_final_amount_long_term(frm);
        }
    }

});

let calc_final_amount_long_term = function(frm){

    let long_term_total = 0
    if (typeof frm.doc.long_term_expense_table !== 'undefined'){
                frm.doc.long_term_expense_table.forEach(function(d){
                long_term_total += d.amount;
                })
        }
    frm.set_value("final_long_term",long_term_total);

} 
