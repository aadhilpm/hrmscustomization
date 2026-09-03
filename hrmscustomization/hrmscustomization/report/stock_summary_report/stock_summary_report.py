import frappe

def execute(filters=None):
    if not filters:
        filters = {}

    columns = get_columns()
    data = get_data(filters)

    return columns, data

def get_columns():
    return [
        {
            "label": "Item Code",
            "fieldname": "item_code",
            "fieldtype": "Link",
            "options": "Item",
            "width": 140
        },
        {
            "label": "Item Name",
            "fieldname": "item_name",
            "fieldtype": "Data",
            "width": 180
        },
        {
            "label": "Item Group",
            "fieldname": "item_group",
            "fieldtype": "Link",
            "options": "Item Group",
            "width": 130
        },
        {
            "label": "Warehouse",
            "fieldname": "warehouse",
            "fieldtype": "Link",
            "options": "Warehouse",
            "width": 160
        },
        {
            "label": "Actual Qty",
            "fieldname": "actual_qty",
            "fieldtype": "Float",
            "width": 110
        },
        {
            "label": "Valuation Rate",
            "fieldname": "valuation_rate",
            "fieldtype": "Currency",
            "width": 120
        },
        {
            "label": "Stock Value",
            "fieldname": "stock_value",
            "fieldtype": "Currency",
            "width": 130
        }
    ]

def get_data(filters):
    conditions = "WHERE bin.actual_qty != 0"

    if filters.get("item_code"):
        conditions += " AND bin.item_code = %(item_code)s"

    if filters.get("item_group"):
        conditions += " AND item.item_group = %(item_group)s"

    if filters.get("max_qty") is not None and filters.get("max_qty") != "":
        conditions += " AND bin.actual_qty <= %(max_qty)s"

    query = f"""
        SELECT 
            bin.item_code,
            item.item_name,
            item.item_group,
            bin.warehouse,
            bin.actual_qty,
            bin.valuation_rate,
            bin.stock_value
        FROM 
            `tabBin` bin
        INNER JOIN 
            `tabItem` item ON bin.item_code = item.name
        {conditions}
        ORDER BY 
            bin.actual_qty ASC
    """

    return frappe.db.sql(query, filters, as_dict=True)