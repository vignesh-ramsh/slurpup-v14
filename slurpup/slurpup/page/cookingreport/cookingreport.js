frappe.pages['CookingReport'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Recipe Quantities',
		single_column: true //creates a page without a sidebar
	});

	let window_string = window.location ;

	let cq = new CQ(wrapper,window_string);
	$(wrapper).bind('show',()=> {
		cq.show();
	})	
}


class CQ {

	constructor(wrapper,windowString){
		this.wrapper = $(wrapper);
		this.page = wrapper.page;
		this.main_section = this.wrapper.find('.layout-main-section');
		this.windowString = windowString;
	}

	show() {
		
		let splits = this.windowString.pathname.split("/")
		var filter_dict = {};
		for (var i=0;i<splits.length;i++){
			var name = splits[i];
			var name_splits = name.split(":")
			if (name_splits.length > 1) {
				filter_dict[name_splits[0]] = name_splits[1]
			}
		}

		//console.log(filter_dict)
		//Now get the datatables for teach of these recipes.
		this.tablesNames = '';
		this.tablesData = '';
		frappe.call({ // call with all options
				    method: 'slurpup.slurpup.page.cookingreport.cookingreport.getWklyQuantities',
				    args: {'filtervals' : filter_dict },

				    		    // wait till callback responds
				    async: false,
				    callback: (r) => {
			    			this.tablesData = r.message['allTables'] ;
			    			this.tablesNames = r.message['tablenames'] ;
			    			this.weekname = r.message['weekName']
				    }
				})


		// Do 3 tables in a ROW
		$('.layout-main-section').append('<div class="tables  id="tables" style="width: 210mm; height: 297mm" "></div>');
		for (var idx=0;idx<this.tablesNames.length;idx++){
			let divName = this.tablesNames[idx];
			let divHeading = divName + "Heading";
			let divTable = divName+"Table";

			console.log(divName)
			console.log(divHeading)
			console.log(divTable)

			$('.tables').append('<div class="'+divName+'"></div>');
			$('.'+divName).append('<div class="'+divHeading+'">'+'<b>'+divName+'</b></div>');
			$('.'+divName).append('<div class="'+divTable+'"></div>');

			var table = this.wrapper.find('.'+divTable);
			var datatable = new frappe.DataTable(table.get(0),{
			columns: [
			{name:"Item",width:150,align:'left',editable:false},
			{name:"Qty",width:120,align:'left',editable:false}
			],
			data : this.tablesData[idx],
			layout: 'fixed'
			}) 
		}

		this.page.set_title("Recipe Quantities for " + this.weekname);
		
		let $btn = this.page.set_primary_action('Print', () => {
			print()
		}
		, 'octicon octicon-plus')

	
	}

}
