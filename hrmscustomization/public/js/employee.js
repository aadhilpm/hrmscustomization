frappe.ui.form.on("Employee", {
    custom_div_head(frm) {
        // Div Head ka user bharo, user na ho to khali chhodo taa ke manually select ho sake
        if (!frm.doc.custom_div_head) {
            frm.set_value("custom_div_head_user", "");
            return;
        }
        frappe.db.get_value("Employee", frm.doc.custom_div_head, "user_id").then(({ message }) => {
            frm.set_value("custom_div_head_user", (message && message.user_id) || "");
        });
    },
});
