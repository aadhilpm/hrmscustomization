import frappe
from frappe import _
from frappe.model.meta import get_field_precision
from frappe.utils import flt

from erpnext.stock.doctype.landed_cost_voucher.landed_cost_voucher import LandedCostVoucher

# purchase_receipt module ko import kar rahe hain taake iska
# get_item_account_wise_additional_cost function monkey-patch kar sakein
import erpnext.stock.doctype.purchase_receipt.purchase_receipt as purchase_receipt_module


class CustomLandedCostVoucher(LandedCostVoucher):
	def validate_applicable_charges_for_item(self):
		# ORIGINAL core code yahan check karta tha:
		#   if self.distribute_charges_based_on == "Distribute Manually" and len(self.taxes) > 1:
		#       frappe.throw("Please keep one Applicable Charges...")
		# Hum is restriction ko hata rahe hain — baaki sab original logic
		# waisa hi hai (isse totals/rounding ka balance check intact rehta hai).

		based_on = self.distribute_charges_based_on.lower()

		if based_on != "distribute manually":
			total = sum(flt(d.get(based_on)) for d in self.get("items"))
		else:
			total = sum(flt(d.get("applicable_charges")) for d in self.get("items"))

		if not total:
			frappe.throw(
				_(
					"Total {0} for all items is zero, may be you should change 'Distribute Charges Based On'"
				).format(based_on)
			)

		total_applicable_charges = sum(flt(d.applicable_charges) for d in self.get("items"))

		precision = get_field_precision(
			frappe.get_meta("Landed Cost Item").get_field("applicable_charges"),
			currency=frappe.get_cached_value("Company", self.company, "default_currency"),
		)

		diff = flt(self.total_taxes_and_charges) - flt(total_applicable_charges)
		diff = flt(diff, precision)

		if abs(diff) < (2.0 / (10**precision)):
			self.items[-1].applicable_charges += diff
		else:
			frappe.throw(
				_(
					"Total Applicable Charges in Purchase Receipt Items table must be same as Total Taxes and Charges"
				)
			)


def patched_get_item_account_wise_additional_cost(purchase_document):
	"""
	Original core function (jab 'Distribute Manually' + multiple tax rows hote)
	har item ka POORA applicable_charges har ek tax row ke expense account mein
	dobara jorr deta tha -> total debit > total credit -> GL mismatch error.

	Yahan hum har item ke applicable_charges ko tax rows ke beech unke
	'amount' ke proportion mein split karte hain, taake total debit
	hamesha total credit ke barabar rahe -- chahe tax rows 1 hon, 2 hon ya
	jitni bhi.
	"""
	landed_cost_vouchers = frappe.get_all(
		"Landed Cost Purchase Receipt",
		fields=["parent"],
		filters={"receipt_document": purchase_document, "docstatus": 1},
	)

	if not landed_cost_vouchers:
		return

	item_account_wise_cost = {}

	for lcv in landed_cost_vouchers:
		landed_cost_voucher_doc = frappe.get_doc("Landed Cost Voucher", lcv.parent)

		if not landed_cost_voucher_doc.taxes:
			continue

		based_on_field = None
		if landed_cost_voucher_doc.distribute_charges_based_on != "Distribute Manually":
			based_on_field = frappe.scrub(landed_cost_voucher_doc.distribute_charges_based_on)

		total_item_cost = 0
		if based_on_field:
			for item in landed_cost_voucher_doc.items:
				total_item_cost += item.get(based_on_field)

		# Distribute Manually ke liye: total taxes, taake har tax row ka
		# proportion nikala ja sake (single row ho to ye proportion 1.0 hi banega,
		# purana behavior bilkul waisa hi rahega)
		total_taxes = sum(flt(t.base_amount) for t in landed_cost_voucher_doc.taxes)
		tax_row_count = len(landed_cost_voucher_doc.taxes)

		for item in landed_cost_voucher_doc.items:
			if item.receipt_document == purchase_document:
				for account in landed_cost_voucher_doc.taxes:
					exchange_rate = account.exchange_rate or 1
					item_account_wise_cost.setdefault((item.item_code, item.purchase_receipt_item), {})
					item_account_wise_cost[(item.item_code, item.purchase_receipt_item)].setdefault(
						account.expense_account, {"amount": 0.0, "base_amount": 0.0}
					)

					item_row = item_account_wise_cost[(item.item_code, item.purchase_receipt_item)][
						account.expense_account
					]

					if total_item_cost > 0:
						item_row["amount"] += account.amount * item.get(based_on_field) / total_item_cost
						item_row["base_amount"] += (
							account.base_amount * item.get(based_on_field) / total_item_cost
						)
					else:
						# Distribute Manually: is item ka applicable_charges is
						# tax row ke share ke hisaab se split karo
						if total_taxes:
							share = flt(account.base_amount) / total_taxes
						else:
							share = 1 / tax_row_count

						item_row["amount"] += (item.applicable_charges * share) / exchange_rate
						item_row["base_amount"] += item.applicable_charges * share

	return item_account_wise_cost


# Module-level monkey-patch: jab bhi Frappe is override file ko import karega
# (Landed Cost Voucher doctype resolve karte waqt), ye patch apply ho jayega
# aur purchase_receipt.py ka original function replace ho jayega.
purchase_receipt_module.get_item_account_wise_additional_cost = (
	patched_get_item_account_wise_additional_cost
)
