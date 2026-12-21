app_name = "hrmscustomization"
app_title = "Hrmscustomization"
app_publisher = "Aadhil"
app_description = "This app consist of frappe HRMS"
app_email = "aadhil@badeeltechnology.com"
app_license = "agpl-3.0"

# Apps
# ------------------

# required_apps = []

# Each item in the list will be shown as an app in the apps page
# add_to_apps_screen = [
# 	{
# 		"name": "hrmscustomization",
# 		"logo": "/assets/hrmscustomization/logo.png",
# 		"title": "Hrmscustomization",
# 		"route": "/hrmscustomization",
# 		"has_permission": "hrmscustomization.api.permission.has_app_permission"
# 	}
# ]

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# app_include_css = "/assets/hrmscustomization/css/hrmscustomization.css"
# app_include_js = "/assets/hrmscustomization/js/hrmscustomization.js"

# include js, css files in header of web template
# web_include_css = "/assets/hrmscustomization/css/hrmscustomization.css"
# web_include_js = "/assets/hrmscustomization/js/hrmscustomization.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "hrmscustomization/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
doctype_js = {
    # "Leave Application" : "public/js/leave_application.js",
    "Salary Slip" : "public/js/salary_slip.js",
    "Employee" : "public/js/employee.js",
}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "hrmscustomization/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# Jinja
# ----------

# add methods and filters to jinja environment
# jinja = {
# 	"methods": "hrmscustomization.utils.jinja_methods",
# 	"filters": "hrmscustomization.utils.jinja_filters"
# }

# Installation
# ------------

# before_install = "hrmscustomization.install.before_install"
# after_install = "hrmscustomization.install.after_install"

# Uninstallation
# ------------

# before_uninstall = "hrmscustomization.uninstall.before_uninstall"
# after_uninstall = "hrmscustomization.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "hrmscustomization.utils.before_app_install"
# after_app_install = "hrmscustomization.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "hrmscustomization.utils.before_app_uninstall"
# after_app_uninstall = "hrmscustomization.utils.after_app_uninstall"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "hrmscustomization.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# DocType Class
# ---------------
# Override standard doctype classes

# Fixtures
fixtures = [
    {
        "dt": "Custom Field",
        "filters": [
            ["module", "=", "Hrmscustomization"],
            ["name", "=", "Salary Slip-custom_dont_show"]
        ]
    },
    {
        "dt": "Custom Field",
        "filters": [
            ["name", "in", [
                "Leave Encashment-custom_forecasted_encashable_days",
                "Leave Encashment-custom_from_date",
                "Leave Encashment-custom_employee_relieving_date",
                "Leave Encashment-custom_employee_leaving_company",
                "Leave Encashment-custom_is_employee_going_on_vacation",
                "Overtime Approval Request-custom_company",
                "Salary Structure-custom_leave_salary_formula",
                "Project-custom_boq",
                "Project Graph-custom_stage_boq",
            ]]
        ]
    },
    {
        "dt": "Client Script", 
        "filters": [
            ["module", "=", "Hrmscustomization"]
        ]
    },
    {
        "dt": "Server Script",
        "filters": [
            ["module", "=", "Hrmscustomization"]
        ]
    }
]
# Document Events
# ---------------
# Hook on document methods and events

doc_events = {
    "Salary Slip": {
        "before_validate": "hrmscustomization.hrmscustomization.crud_events.fetch_overtime_details",
        # "before_save": "hrmscustomization.events.salary_slip.set_leave_settlement_dates"
    },
    "Attendance": {
        "on_submit": "hrmscustomization.hrmscustomization.overtime_calculation.calculate_overtime_on_attendance",
        "validate": "hrmscustomization.hrmscustomization.overtime_calculation.validate_overtime_approval"
    },
    "Leave Encashment": {
        "before_validate": "hrmscustomization.events.leave_encashment.cap_encashment_days",
    },
    "Stock Entry": {
        "before_validate": "hrmscustomization.hrms_overrides.stock_entry.cache_manual_rates",
        "validate": "hrmscustomization.hrms_overrides.stock_entry.enforce_manual_rate",
    },
    # "*": {
    #     "onload": "hrmscustomization.hrms_overrides.patches.override_all"
    # }
}

# Scheduled Tasks
# ---------------

scheduler_events = {
    "monthly": [
        "hrmscustomization.air_ticket_accrual.accrue_air_tickets"
    ]
}

override_doctype_class = {
    "Leave Encashment": 
        "hrmscustomization.hrms_overrides.leave_encashment.LeaveEncashmentOverride"
}
# hooks.py

# override_whitelisted_methods = {
# 	"hrmscustomization.get_open_projects_map_pins": "hrmscustomization.hrmscustomization.api.project.get_open_projects_map_pins"
# }

before_request = ["hrmscustomization.hrms_overrides.leave_application.apply_patch"]

# Testing
# -------

# before_tests = "hrmscustomization.install.before_tests"

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "hrmscustomization.event.get_events"
# }
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "hrmscustomization.task.get_dashboard_data"
# }

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
# before_request = ["hrmscustomization.utils.before_request"]
# after_request = ["hrmscustomization.utils.after_request"]

# Job Events
# ----------
# before_job = ["hrmscustomization.utils.before_job"]
# after_job = ["hrmscustomization.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"hrmscustomization.auth.validate"
# ]

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }


# Install and keep the app-owned MIS Dashboard page in sync.
after_migrate = ["hrmscustomization.hrmscustomization.setup.ensure_mis_dashboard_page"]

# Clear cached dashboard data when its ledger or chart of accounts changes.
doc_events.update({
    "GL Entry": {
        "after_insert": "hrmscustomization.hrmscustomization.api.mis_dashboard.clear_cache",
        "on_cancel": "hrmscustomization.hrmscustomization.api.mis_dashboard.clear_cache",
    },
    "Account": {
        "on_update": "hrmscustomization.hrmscustomization.api.mis_dashboard.clear_cache",
    },
})


