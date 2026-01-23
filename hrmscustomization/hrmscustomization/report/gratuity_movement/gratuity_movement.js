// Copyright (c) 2026
// For license information, please see license.txt

frappe.query_reports["Gratuity Movement"] = {
    "filters": [
        { 
            "fieldname": "year", 
            "label": "Year", 
            "fieldtype": "Int", 
            "default": new Date().getFullYear(), 
            "reqd": 1
        },
        { 
            "fieldname": "branch", 
            "label": "Branch", 
            "fieldtype": "Link", 
            "options": "Branch" 
        }
    ]
};
