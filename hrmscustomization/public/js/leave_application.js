frappe.ui.form.on("Leave Application", {

    onload(frm) {
        if (!frm.is_new()) return;

        if (frm.annual_leave_loaded === undefined) {
            frm.annual_leave_loaded = false;
        }

        if (frm.doc.employee) {
            load_annual_leave(frm);
        }
    },

    refresh(frm) {
        if (!frm.is_new()) return;

        if (frm.doc.employee) {
            load_annual_leave(frm);
        }
    },

    employee(frm) {
        if (!frm.is_new()) return;

        if (frm.doc.employee) {
            load_annual_leave(frm);
        } else {
            frm.clear_table("custom_employee_leave_balance");
            frm.refresh_field("custom_employee_leave_balance");
        }
    },

    to_date(frm) {
        set_rejoin_date(frm);
    },

    custom_leave_settlement(frm) {
        set_rejoin_date(frm);
    }
});


function set_rejoin_date(frm) {
    if (frm.doc.custom_leave_settlement && frm.doc.to_date) {
        let to_date = frappe.datetime.add_days(frm.doc.to_date, 1);
        frm.set_value("custom_rejoin_date", to_date);
    } else {
        frm.set_value("custom_rejoin_date", null);
    }
}


// =======================================================
// FINAL DATA LOADER (NO AUTO SAVE)
// =======================================================
function load_annual_leave(frm) {

    if (!frm.doc.employee) return;

    frappe.call({
        method: "hrmscustomization.events.leave_application.get_employee_annual_leave",
        args: {
            employee: frm.doc.employee
        },

        callback: function (r) {

            frm.clear_table("custom_employee_leave_balance");

            if (
                r.message &&
                Array.isArray(r.message) &&
                r.message.length > 0
            ) {

                r.message.forEach(function (lb) {

                    let row = frm.add_child(
                        "custom_employee_leave_balance"
                    );

                    // Existing fields
                    row.leave_type = lb.leave_type || "";
                    row.opening_balance = lb.opening_balance || 0;
                    row.new_allocated = lb.new_allocated || 0;
                    row.leaves_taken = lb.leaves_taken || 0;
                    row.leave_expired = lb.leave_expired || 0;
                    row.closing_balance = lb.closing_balance || 0;

                    // New fields
                    row.leave_without_pay =
                        lb.leave_without_pay || 0;

                    row.extended_leave =
                        lb.extended_leave || 0;
                });
            }

            frm.refresh_field("custom_employee_leave_balance");
            frm.annual_leave_loaded = true;
        }
    });
}