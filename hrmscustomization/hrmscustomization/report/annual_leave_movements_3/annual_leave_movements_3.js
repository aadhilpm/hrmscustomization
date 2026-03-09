frappe.query_reports["Annual Leave Movements 3"] = {
    filters: [

        {
            fieldname: "year",
            label: "Year",
            fieldtype: "Int",
            default: frappe.datetime.nowdate().slice(0,4),
            reqd: 1
        },

        {
            fieldname: "employee",
            label: "Employee",
            fieldtype: "Link",
            options: "Employee"
        },

        {
            fieldname: "company",
            label: "Company",
            fieldtype: "Link",
            options: "Company"
        },

        {
            fieldname: "branch",
            label: "Branch",
            fieldtype: "Link",
            options: "Branch"
        }

    ]
};