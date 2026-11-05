import frappe
from frappe.utils import flt, getdate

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

    if filters.get("company"):
        conditions += " AND si.company = %(company)s"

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


@frappe.whitelist()
def get_financial_ratios(company=None, from_date=None, to_date=None):
    if not company:
        company = frappe.defaults.get_user_default("Company")
    if not company:
        frappe.throw("Select a Company to calculate financial ratios.")
    if not from_date or not to_date:
        frappe.throw("From Date and To Date are required to calculate financial ratios.")

    from_date = getdate(from_date)
    to_date = getdate(to_date)
    if to_date < from_date:
        frappe.throw("To Date cannot be before From Date.")

    category_totals = []
    if (
        frappe.db.has_column("Account", "custom_pl_report_category")
        and frappe.db.table_exists("PL Category")
        and frappe.db.table_exists("PL Category Group")
    ):
        category_totals = frappe.db.sql(
            """
            SELECT
                plg.name1 AS category_group,
                SUM(gle.credit - gle.debit) AS amount
            FROM `tabGL Entry` gle
            INNER JOIN `tabAccount` acc ON acc.name = gle.account
            INNER JOIN `tabPL Category` plc ON plc.name = acc.custom_pl_report_category
            INNER JOIN `tabPL Category Group` plg ON plg.name = plc.category_group
            WHERE gle.company = %(company)s
                AND acc.company = %(company)s
                AND acc.is_group = 0
                AND acc.report_type = 'Profit and Loss'
                AND gle.posting_date BETWEEN %(from_date)s AND %(to_date)s
                AND gle.docstatus = 1
                AND gle.is_cancelled = 0
                AND gle.voucher_type != 'Period Closing Voucher'
            GROUP BY plg.name1
            """,
            {"company": company, "from_date": from_date, "to_date": to_date},
            as_dict=True,
        )

    if category_totals:
        group_totals = {
            (row.category_group or "").strip().lower(): flt(row.amount)
            for row in category_totals
        }
        income = group_totals.get("revenue", 0)
        cost_of_sales_signed = group_totals.get("cost of revenue", 0)
        cost_of_sales = abs(cost_of_sales_signed)
        operating_expenses = abs(group_totals.get("operating expenses", 0))
        gross_profit = income + cost_of_sales_signed
        net_income = sum(group_totals.values())
    else:
        rows = frappe.db.sql(
            """
            SELECT
                acc.root_type,
                IFNULL(acc.include_in_gross, 0) AS include_in_gross,
                IFNULL(acc.account_type, '') AS account_type,
                SUM(gle.debit) AS debit,
                SUM(gle.credit) AS credit
            FROM `tabGL Entry` gle
            INNER JOIN `tabAccount` acc ON acc.name = gle.account
            WHERE gle.company = %(company)s
                AND gle.posting_date BETWEEN %(from_date)s AND %(to_date)s
                AND gle.docstatus = 1
                AND gle.is_cancelled = 0
                AND gle.voucher_type != 'Period Closing Voucher'
                AND acc.root_type IN ('Income', 'Expense')
            GROUP BY acc.root_type, acc.include_in_gross, acc.account_type
            """,
            {"company": company, "from_date": from_date, "to_date": to_date},
            as_dict=True,
        )

        income = 0
        gross_income = 0
        expenses = 0
        cost_of_sales = 0
        operating_expenses = 0
        for row in rows:
            debit = flt(row.debit)
            credit = flt(row.credit)
            is_gross = bool(row.include_in_gross)
            if row.root_type == "Income":
                amount = credit - debit
                income += amount
                if is_gross:
                    gross_income += amount
            else:
                amount = debit - credit
                expenses += amount
                if is_gross:
                    cost_of_sales += amount
                elif row.account_type != "Tax":
                    operating_expenses += amount

        gross_profit = gross_income - cost_of_sales
        net_income = income - expenses

    def ratio(numerator, denominator):
        return round(numerator / denominator * 100, 2) if denominator else 0

    values = [
        ("Cost of Sales Ratio", "Cost of Sales ÷ Income × 100", ratio(cost_of_sales, income)),
        ("Gross Profit Margin", "Gross Profit ÷ Income × 100", ratio(gross_profit, income)),
        ("Operating Expense Ratio", "Operating Expenses ÷ Income × 100", ratio(operating_expenses, income)),
        ("Net Profit Margin", "Net Profit / Loss ÷ Income × 100", ratio(net_income, income)),
        ("Gross Return on Cost", "Gross Profit ÷ Cost of Sales × 100", ratio(gross_profit, cost_of_sales)),
        ("Net Return on Cost", "Net Profit / Loss ÷ Cost of Sales × 100", ratio(net_income, cost_of_sales)),
    ]

    return {
        "rows": [
            {"label": label, "formula": formula, "value": value, "value_fmt": f"{value:.2f}%"}
            for label, formula, value in values
        ]
    }