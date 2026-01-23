frappe.query_reports["Annual Leave Movement"] = {
    filters: [
        { 
            fieldname: "year", 
            label: "Year", 
            fieldtype: "Int", 
            default: frappe.datetime.nowdate().slice(0, 4),
            reqd: 1
        },
        { 
            fieldname: "branch", 
            label: "Branch", 
            fieldtype: "Link", 
            options: "Branch" 
        }
    ]
};
