let datatable = [] //global var
let dateString = [] // global var

frappe.pages['daily-deliveries'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Daily Deliveries',
		single_column: true
	});

	let daily_delivery = new DailyDelivery(wrapper);
	$(wrapper).bind('show',()=> {
		daily_delivery.show();
	})	
}


class DailyDelivery {

	constructor(wrapper){
		this.wrapper = $(wrapper);
		this.page = wrapper.page;
		//this.sidebar = this.wrapper.find('.layout-side-section');
		this.main_section = this.wrapper.find('.layout-main-section');
		$('.layout-main-section').append('<div class="datepicker_div"></div>');
		$('.layout-main-section').append('<div style="display: flex;" class="charts"></div>');
		$('.charts').append('<div style="width: 50%;" class="chart1"></div>');
		$('.charts').append('<div style="flex-grow: 1;"class="chart2"></div>');
		$('.layout-main-section').append('<div class="table_div"></div>');


		this.dlvryoptions = "";
		frappe.call({ // call with all options
		    method: 'slurpup.slurpup.page.daily_deliveries.daily_deliveries.get_options_Dlvry_agent_status',
		    		    // wait till callback responds
		    async: false,
		    callback: (r) => {
		    			this.dlvryoptions = r.message ;
		    }
		});

	
	}

	show() {
		//this.sidebar.empty();
		
		let $btn = this.page.set_primary_action('Save Changes', () => saveChanges(datatable,dateString), 'octicon octicon-plus')
		
		this.page.add_inner_button('Set Selected as Sent', () => setSelected(datatable,'Sent',''), 'DlvryStatus Options')
		this.page.add_inner_button('Set Selected as Cancelled', () => setSelected(datatable,'Cancelled',''), 'DlvryStatus Options')
		this.page.add_inner_button('Set Selected as NotSet', () => setSelected(datatable,'NotSet',''), 'DlvryStatus Options')

		this.page.add_inner_button('Set Selected as Zapster', () => setSelected(datatable,'','Zapster'), 'DlvryAgent Options')
		this.page.add_inner_button('Set Selected as Swiggy', () => setSelected(datatable,'','Swiggy'), 'DlvryAgent Options')
		this.page.add_inner_button('Set Selected as Dunzo', () => setSelected(datatable,'','Dunzo'), 'DlvryAgent Options')
		this.page.add_inner_button('Set Selected as Self-Pickup', () => setSelected(datatable,'','Self-Pickup'), 'DlvryAgent Options')

		
		var datepicker = this.wrapper.find('.datepicker_div').get(0);
		var table = this.wrapper.find('.table_div').get(0);

		//console.log(datepicker);
		//console.log(table);

		let calledOnce = 0;
		let sel_date = frappe.ui.form.make_control({
		    parent: datepicker,
		    df: {
		        label: 'Date',
		        fieldname: 'date',
		        fieldtype: 'Date',
		        change : ()=> {
		        	//everytime you click this gets called twice. So this is some stupid code
		        	//to make sure it only calls once.
		        	//console.log(calledOnce);
		        	if (calledOnce === 1){
		        		calledOnce = 0;
		        		dateString = sel_date.get_value();
			        	drawTable(dateString,table,this.dlvryoptions)
			        	drawCharts(dateString);
		        	}else{
		        		calledOnce = calledOnce + 1;
		        	}
		        }
		    },
		    render_input: true
			});

		let today = moment().format('YYYY-MM-DD'); // "08-13-19"
		sel_date.set_value(today);
	}

}


let drawTable = function(date,element,dlvryoptions) {

		let dailydata = [];

		// call to get the data to fill in the cols.
		frappe.call({ 		// call with all options
		    method: 'slurpup.slurpup.page.daily_deliveries.daily_deliveries.get_daily_deliveries',
		    args: {
		        dateString: date
		    },
		    // wait till callback responds
		    async: false,
		    callback: (r) => {
		    			dailydata = r.message ;
		    }
		});

		datatable = new frappe.DataTable(element,{
		columns: [
		//format: formatFileName, default: "A Month Ago"
		{ name: 'id', width: 50 , align : 'left', editable : false},
		{ name: 'Customer', width: 150 , align : 'left', editable : false},
		{ name: 'Product', width: 300, align: 'left',editable : false},
		{ name: 'Units', width: 75, align: 'left',editable : false},
		{ name: 'PkgingType', width: 120, align: 'left', editable : false},
		{ name: 'PkgUnits', width: 75, align: 'left',editable : false},
		{ name: 'DeliveryAgent', width: 140, align: 'left'},
		{ name: 'DeliveryStatus', width: 150, align: 'left'},
		{ name: 'DeliveryCost', width: 150, align: 'left'}
		],
		data: dailydata,
		serialNoColumn:false,
		checkboxColumn:true,
		checkedRowStatus:true,

		getEditor(colIndex, rowIndex, value, parent, column, row, data) {
        // colIndex, rowIndex of the cell being edited
        // value: value of cell before edit
        // parent: edit container (use this to append your own custom control)
        // column: the column object of editing cell
        // row: the row of editing cell
        // data: array of all rows

        if (column.id == "DeliveryAgent"){
	        var $input = document.createElement('select');
	        for (var j = 0; j < dlvryoptions["DA"].length; j++){
	        	opt = dlvryoptions["DA"][j];
		        $input.append(new Option(opt,opt));
	        }
	        parent.appendChild($input);
	    }
	    if (column.id == "DeliveryStatus"){
	        var $input = document.createElement('select');
	        for (var j = 0; j < dlvryoptions["DS"].length; j++){
	        	opt = dlvryoptions["DS"][j];
		        $input.append(new Option(opt,opt));
	        }
	        parent.appendChild($input);
	    }

	    if (column.id == "DeliveryCost"){
	        var $input = document.createElement('input');
	        parent.appendChild($input);
	    }

        return {
            // called when cell is being edited
            initValue(value) {
               	$input.value = value
               	console.log("init");
                //$input.value = 0;
            },
            //called when cell value is set
            setValue(value) {
                $input.value = value;//1;//parse(value);
                console.log("set");
            },
            // value to show in cell
            getValue() {
                return $input.value;
            },
     
   		 }//closes return
  
	}//closes getEditor
 });//closes Datatable

} //closes fun drawtable



let drawCharts = function(today){
	let	data_agents = [];
	let data_status = [];
	// call to get the data to fill in the charts.
	frappe.call({ 	// call with all options
	    method: 'slurpup.slurpup.page.daily_deliveries.daily_deliveries.get_chart_data',
	    args: {
	        dateString: today
	    },
	    // wait till callback responds
	    async: false,
	    callback: (r) => {
	    			data_agents = r.message["DA"];
	    			data_status = r.message["DS"];
	    }
	});

	dataAgent_labels = [];
	dataAgent_values = [];
	for (var j = 0; j < data_agents.length; j++){
	        	dataAgent_labels.push(data_agents[j].deliveryagent);
		        dataAgent_values.push(data_agents[j].count);
	        }

	dataStatus_labels = [];
	dataStatus_values = [];
	for (var j = 0; j < data_status.length; j++){
	        	dataStatus_labels.push(data_status[j].deliverystatus);
		        dataStatus_values.push(data_status[j].count);
	        }

	const data = {
		    labels: dataStatus_labels,
		    datasets: [
		        {
		            name: "DeliveryStatus", chartType: "percentage",
		            values: dataStatus_values
		        },
		    ]
		}

	const data2 = {
		    labels: dataAgent_labels,
		    datasets: [
		        {
		            name: "DeliveryAgent", chartType: "percentage",
		            values: dataAgent_values
		        },
		    ]
		}

	const chart = new frappe.Chart(".chart1", {  // or a DOM element,
		                                            // new Chart() in case of ES6 module with above usage
		    title: "Delivery Status from beginning of month till selected Date",
		    data: data,
		    type: 'percentage', // or 'axis-mixed', bar', 'line', 'scatter', 'pie', 'percentage'
		    height: 250,
    	    colors: ['#82e0aa','#ca6f1e','#d4ac0d','#2e86c1','#884ea0','#cb4335','# #f6ddcc ','# #c39bd3']
    	    
		})

	const chart2 = new frappe.Chart(".chart2", {  // or a DOM element,
		                                            // new Chart() in case of ES6 module with above usage
		    title: "Delivery Agents from beginning of month till selected Date",
		    data: data2,
		    type: 'percentage', // or 'axis-mixed', bar', 'line', 'scatter', 'pie', 'percentage'
		    height: 250,
		    colors: ['#82e0aa','#ca6f1e','#d4ac0d','#2e86c1','#884ea0','#cb4335','# #f6ddcc ','# #c39bd3']
		})

}




let updateTable = function(datatable,dateString){
	fulldata = datatable.datamanager.getRows();
	datatable.freeze();
	frappe.call({ 		// call with all options
		    method: 'slurpup.slurpup.page.daily_deliveries.daily_deliveries.update_deliveries',
		    args: {
		        data: fulldata
		    },
		    // wait till callback responds
		    async: false,
		    callback: (r) => {
		    			dailydata = r.message ;
		    }
		});

	datatable.unfreeze();
	frappe.show_alert({
    	message:__('Delivery Details Updated!'),
    	indicator:'green'
		}, 5);
	drawCharts(dateString)
}

let saveChanges = function(datatable,dateString){

	datatable.cellmanager.deactivateEditing(true); // to submit an edited cell if its still selected.
	setTimeout(() => { updateTable(datatable,dateString) }, 1000);	//we have to wait till the data is updated. 
}



let setSelected = function(datatable,status,agent){


	fulldata = datatable.datamanager.getRows();
	var full_data_without_checkbox = [];
	for (var i = fulldata.length - 1; i >= 0; i--) {
		full_data_without_checkbox[i] = fulldata[i].slice(1,fulldata[i].length);
	}

	if (status !== ''){
	  	var selectRows = datatable.rowmanager.getCheckedRows()                                                                                                                                       
	  	for (var i = selectRows.length - 1; i >= 0; i--) {
	  		int_i = selectRows[parseInt(i)];
	  		full_data_without_checkbox[int_i][7] = status
	  	}
	 }

	if (agent !== ''){
	  	var selectRows = datatable.rowmanager.getCheckedRows()                                                                                                                                       
	  	for (var i = selectRows.length - 1; i >= 0; i--) {
	  		int_i = selectRows[parseInt(i)];
	  		full_data_without_checkbox[int_i][8] = agent
	  	}
	}

  	datatable.refresh(full_data_without_checkbox)
  	
}