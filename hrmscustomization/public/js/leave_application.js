frappe.ui.form.on("Leave Application", {
    to_date(frm) {
        if (frm.doc.custom_leave_settlement && frm.doc.to_date) {
            let to_date = frappe.datetime.add_days(frm.doc.to_date, 1);
            frm.set_value("custom_rejoin_date", to_date);
        }
    },
    custom_leave_settlement(frm) {
        if (frm.doc.custom_leave_settlement && frm.doc.to_date) {
            let to_date = frappe.datetime.add_days(frm.doc.to_date, 1);
            frm.set_value("custom_rejoin_date", to_date);
        } else {
            frm.set_value("custom_rejoin_date", null);
        }
    },

    onload(frm) {
        // Initialize flags
        if (frm.annual_leave_loaded === undefined) frm.annual_leave_loaded = false;
        if (frm.auto_saved === undefined) frm.auto_saved = false;

        load_annual_leave(frm);
    }
});

function try_auto_save(frm) {
    // Save only once when both datasets are loaded
    if (frm.annual_leave_loaded && !frm.auto_saved) {
        frm.auto_saved = true;
        frm.save(); // auto-save the document
    }
}



function load_annual_leave(frm) {
    if (!frm.doc.name) return;

    frappe.call({
        method: "hrmscustomization.events.leave_application.get_employee_annual_leave",
        args: { employee: frm.doc.name },
        callback: function(r) {
            frm.clear_table("custom_employee_leave_balance");

            if (r.message && r.message.length > 0) {
                r.message.forEach(function(lb){
                    let row = frm.add_child("custom_employee_leave_balance");
                    row.leave_type = lb.leave_type;
                    row.opening_balance = lb.opening_balance;
                    row.new_allocated = lb.new_allocated;
                    row.leaves_taken = lb.leaves_taken;
                    row.leave_expired = lb.leave_expired;
                    row.closing_balance = lb.closing_balance;
                });
            }

            frm.refresh_field("custom_employee_leave_balance");
            frm.annual_leave_loaded = true;
            try_auto_save(frm);
        }
    });
}
