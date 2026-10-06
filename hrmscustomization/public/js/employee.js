frappe.ui.form.on("Employee", {
    reports_to(frm) {
        set_user_from_employee(frm, "reports_to", "custom_reports_to_user");
    },
    custom_div_head(frm) {
        set_user_from_employee(frm, "custom_div_head", "custom_div_head_user");
    },
});

// Selected employee ka user bharo, user na ho to khali chhodo taa ke manually select ho sake
function set_user_from_employee(frm, employee_field, user_field) {
    const employee = frm.doc[employee_field];
    if (!employee) {
        frm.set_value(user_field, "");
        return;
    }
    frappe.db.get_value("Employee", employee, "user_id").then(({ message }) => {
        frm.set_value(user_field, (message && message.user_id) || "");
    });
}
