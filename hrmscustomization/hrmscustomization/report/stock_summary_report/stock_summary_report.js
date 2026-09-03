frappe.query_reports["Stock Summary Report"] = {
    "filters": [
        {
            "fieldname": "item_code",
            "label": __("Item"),
            "fieldtype": "Link",
            "options": "Item"
        },
        {
            "fieldname": "item_group",
            "label": __("Item Group"),
            "fieldtype": "Link",
            "options": "Item Group"
        },
        {
            "fieldname": "max_qty",
            "label": __("Max Stock Qty (<=)"),
            "fieldtype": "Float",
            "default": 10,
            "description": __("Show items with stock less than or equal to this quantity")
        }
    ]
};