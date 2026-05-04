import frappe
from frappe.utils import flt

def execute(filters=None):
    if not filters:
        filters = {}

    columns = get_columns()
    data = get_data(filters)

    return columns, data


def get_columns():
    return [
        {"label": "Invoice No", "fieldname": "invoice", "fieldtype": "Link", "options": "Sales Invoice", "width": 150},
        {"label": "Customer", "fieldname": "customer", "fieldtype": "Link", "options": "Customer", "width": 150},
        {"label": "Customer Name", "fieldname": "customer_name", "fieldtype": "Data", "width": 180},
        {"label": "Customer Group", "fieldname": "customer_group", "fieldtype": "Link", "options": "Customer Group", "width": 150},

        {"label": "Item Code", "fieldname": "item_code", "fieldtype": "Link", "options": "Item", "width": 120},
        {"label": "Item Name", "fieldname": "item_name", "fieldtype": "Data", "width": 180},
        {"label": "Item Group", "fieldname": "item_group", "fieldtype": "Link", "options": "Item Group", "width": 150},

        {"label": "Quantity", "fieldname": "qty", "fieldtype": "Float", "width": 100},
        {"label": "Rate", "fieldname": "rate", "fieldtype": "Currency", "width": 120},
        {"label": "Amount", "fieldname": "amount", "fieldtype": "Currency", "width": 120},

        {"label": "Cost Rate", "fieldname": "cost_rate", "fieldtype": "Currency", "width": 150},
        {"label": "Cost", "fieldname": "cost", "fieldtype": "Currency", "width": 120},

        {"label": "Sales Margin", "fieldname": "margin", "fieldtype": "Currency", "width": 120},
        {"label": "Sales Margin %", "fieldname": "margin_percent", "fieldtype": "Float", "width": 120},
    ]


def get_conditions(filters):
    conditions = "WHERE si.docstatus = 1 AND si.is_return = 0"

    if filters.get("from_date"):
        conditions += " AND si.posting_date >= %(from_date)s"

    if filters.get("to_date"):
        conditions += " AND si.posting_date <= %(to_date)s"

    if filters.get("customer"):
        conditions += " AND si.customer = %(customer)s"

    if filters.get("customer_group"):
        conditions += " AND c.customer_group = %(customer_group)s"

    if filters.get("item_code"):
        conditions += " AND sii.item_code = %(item_code)s"

    if filters.get("item_group"):
        conditions += " AND i.item_group = %(item_group)s"

    return conditions


def get_data(filters):
    conditions = get_conditions(filters)

    return frappe.db.sql(f"""
        SELECT
            si.name AS invoice,
            si.customer,
            c.customer_name,
            c.customer_group,

            sii.item_code,
            i.item_name,
            i.item_group,

            IFNULL(sii.qty,0) AS qty,
            IFNULL(sii.rate,0) AS rate,

            (IFNULL(sii.qty,0) * IFNULL(sii.rate,0)) AS amount,

            IFNULL(sle.cost_per_item,0) AS cost_rate,

            (IFNULL(sii.qty,0) * IFNULL(sle.cost_per_item,0)) AS cost,

            (
                (IFNULL(sii.qty,0) * IFNULL(sii.rate,0)) -
                (IFNULL(sii.qty,0) * IFNULL(sle.cost_per_item,0))
            ) AS margin,

            CASE
                WHEN (IFNULL(sii.qty,0) * IFNULL(sii.rate,0)) = 0 THEN 0
                ELSE ROUND(
                    (
                        (
                            (IFNULL(sii.qty,0) * IFNULL(sii.rate,0)) -
                            (IFNULL(sii.qty,0) * IFNULL(sle.cost_per_item,0))
                        )
                        /
                        (IFNULL(sii.qty,0) * IFNULL(sii.rate,0))
                    ) * 100,
                    2
                )
            END AS margin_percent

        FROM `tabSales Invoice Item` sii
        INNER JOIN `tabSales Invoice` si ON si.name = sii.parent

        LEFT JOIN `tabCustomer` c ON c.name = si.customer
        LEFT JOIN `tabItem` i ON i.name = sii.item_code

        LEFT JOIN (
            SELECT
                item_code,
                voucher_no,
                SUM(stock_value_difference) / NULLIF(SUM(actual_qty),0) AS cost_per_item
            FROM `tabStock Ledger Entry`
            WHERE voucher_type = 'Sales Invoice'
            GROUP BY item_code, voucher_no
        ) sle
        ON sle.item_code = sii.item_code
        AND sle.voucher_no = si.name

        {conditions}
    """, filters, as_dict=1)