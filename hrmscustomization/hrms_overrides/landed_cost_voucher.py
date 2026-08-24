import frappe
from erpnext.stock.doctype.landed_cost_voucher.landed_cost_voucher import LandedCostVoucher


class CustomLandedCostVoucher(LandedCostVoucher):
	def validate_applicable_charges_for_item(self):
		# Original core validation forced exactly ONE row when
		# "Distribute Charges Based On" == "Distribute Manually".
		# We relax it here to allow multiple rows (2, 3, or more).

		based_on = frappe.scrub(self.distribute_charges_based_on)

		if based_on != "distribute_manually":
			# Not manual distribution -> let core-equivalent check still run normally
			total = 0
			based_on_field = "applicable_charges" if based_on == "distribute_manually" else based_on
			for item in self.get("items"):
				total += item.get(based_on_field) or 0

			if not total:
				frappe.throw(
					frappe._("Total Applicable Charges is mandatory, please set the amount")
				)
		# If it IS "Distribute Manually", we simply skip the
		# "must have exactly one row" restriction entirely.
