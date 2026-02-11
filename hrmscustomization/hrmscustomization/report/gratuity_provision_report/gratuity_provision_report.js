	// Copyright (c) 2025, NexTash and contributors
	// For license information, please see license.txt

	frappe.query_reports["GRATUITY PROVISION REPORT"] = {
		"filters": [
			{ 
				"fieldname": "from_date", 
				"label": "From Date", 
				"fieldtype": "Date", 
				"default": "2000-01-01"
			},
			{ 
				"fieldname": "to_date", 
				"label": "To Date", 
				"fieldtype": "Date", 
				"default": frappe.datetime.get_today()
			},
			{ 
				"fieldname": "branch", 
				"label": "Branch", 
				"fieldtype": "Link", 
				"options": "Branch" 
			}
		] 
	};
