

get_all_recipeItems_for_filters = function(){	

	let g = 0;
	frappe.call({
		method: "slurpup.slurpup.doctype.recipes.recipes.get_raw_item_report_filters",
		async : false, //IMP -  otherwise is synchronous - doesnt wait for function to respond 
		callback: (r) => {		
						g =  r.message;
				}
		})
	return g;
}