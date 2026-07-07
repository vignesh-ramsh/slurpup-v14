frappe.pages['WeeklyReportBuilder'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'WeeklyReportBuilder',
		single_column: true
	});

	page.add_menu_item('Projects', () => frappe.set_route('List', 'Items'))

	frappe.ui.form.make_control({
    parent: wrapper,
    df: {
        label: 'Due Date',
        fieldname: 'due_date',
        fieldtype: 'Date Range'
    },
    render_input: true
	});

	frappe.ui.form.make_control({
    parent: wrapper,
    df: {
        label: 'Due Date',
        fieldname: 'data_ip',
        fieldtype: 'Data'
    },
    render_input: true
	});


}


$(document).on('data_ip', function(e) {
	console.log("do something");
});



