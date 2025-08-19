// For license information, please see license.txt

frappe.query_reports["WPS"] = {
	"filters": [
		{
			"fieldname": "from_date",
			"label": __("From Date"),
			"fieldtype": "Date",
			"reqd": 1,
			"default": frappe.datetime.add_months(frappe.datetime.get_today(), -1),
		},
		{
			"fieldname": "to_date",
			"label": __("To Date"),
			"fieldtype": "Date",
			"reqd": 1,
			"default": frappe.datetime.get_today()
		},
		// {
		// 	"fieldname": "bank_short_name",
		// 	"label": __("Employee Bank Short Name"),
		// 	"fieldtype": "Select",
		// 	"options": [
		// 		"",
		// 		"QNB",
		// 		"CBQ",
		// 		"BBQ",
		// 		"DBQ"
		// 	],
		// 	"default": ""
		// }

	]
};
