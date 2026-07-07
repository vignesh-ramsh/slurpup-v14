// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('Items', {

	name1: function(frm){
		let allFieldsAvlbl = allFieldsAvailable(frm);
		console.log(allFieldsAvlbl);
		if (allFieldsAvlbl === true){
			setFullName(frm);
		}
	},

	quantity: function(frm){
		console.log("quantity");
		let allFieldsAvlbl = allFieldsAvailable(frm);
		if (allFieldsAvlbl === true){
			setFullName(frm);
		}
		
	},

	units: function(frm){
		console.log("units");
		let allFieldsAvlbl = allFieldsAvailable(frm);
		if (allFieldsAvlbl === true){
				setFullName(frm);
		}
		
	},

	raw_wt: function(frm){
		let allFieldsAvlbl = allFieldsAvailable(frm);
		if (allFieldsAvlbl === true){
			setFullName(frm);
		}
	}


});



let allFieldsAvailable = function(frm) {

	if ((typeof frm.doc.name !== "undefined") && (typeof frm.doc.quantity !== "undefined") && (typeof frm.doc.units !== "undefined")){
		return true;
	}else{
		return false;
	} 

}


let setFullName = function(frm){
	let fullname = ""
	let quantity_string = ""
	let units_string = ""

	if (frm.doc.quantity >= 1000){
		if (frm.doc.quantity % 1000 === 0){
			quantity_string = String((frm.doc.quantity/1000).toFixed(0));
		}
		else if (frm.doc.quantity % 100 ===0) {
			quantity_string = String((frm.doc.quantity/1000).toFixed(1));
		}
		else{
			quantity_string = String((frm.doc.quantity/1000).toFixed(2));
		}

		if (frm.doc.units == "g"){
			units_string = "Kg";}
		else if (frm.doc.units == "ml"){
			units_string = "l";
		}else{
			units_string = frm.doc.units;
		}
	}
	else{
		quantity_string = String(frm.doc.quantity);
		units_string = frm.doc.units
	}

	if (frm.doc.raw_wt===0){
		fullname = frm.doc.name1 + " (" + quantity_string  + units_string + ")";
	}else{
		fullname = frm.doc.name1 + " (Raw Wt. " + quantity_string +  units_string + ")";
	}
	frm.set_value("fullname",fullname);
}		