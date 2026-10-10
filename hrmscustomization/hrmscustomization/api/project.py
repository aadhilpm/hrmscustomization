# import frappe


# @frappe.whitelist()
# def get_open_projects_map_pins():
# 	projects = frappe.get_all(
# 		"Project",
# 		filters={"status": "Open"},
# 		fields=["name", "project_name","custom_map_pins", "custom_diameter_allowed"]
# 	)

# 	result = []
# 	for p in projects:
# 		if p.project_name == p.name:
# 			result.append({"project": p.name, "map_pins": p.custom_map_pins, "diameter_allowed": p.custom_diameter_allowed})
# 		else:
# 			result.append({"project": f"{p.name} - {p.project_name}", "map_pins": p.custom_map_pins, "diameter_allowed": p.custom_diameter_allowed})

# 	frappe.response["message"] = result