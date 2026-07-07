from frappe import _

def get_data():
	return [
		{
			"label": _("Link"),
			"icon": "fa fa-star",
			"items": [
				{
					"type": "report",
					"route": "/app/CustomerMonthly/Report/tester",
					"doctype": "CustomerMonthly",
					"name": "Tasks",
					"description": _("Gantt chart of all tasks."),
					"onboard": 1,
				},
			]
		}
	]