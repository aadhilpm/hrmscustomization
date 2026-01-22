// Copyright (c) 2026, Aadhil and contributors
// For license information, please see license.txt

frappe.query_reports["Annual Leave Movement 2"] = {
    "filters": [
        { 
            "fieldname": "year", 
            "label": "Year", 
            "fieldtype": "Int", 
            "default": frappe.datetime.nowdate().slice(0, 4), // JS slice instead of Python slicing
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
