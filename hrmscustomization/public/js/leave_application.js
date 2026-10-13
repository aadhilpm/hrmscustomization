frappe.ui.form.on("Leave Application", {

    refresh(frm) {
        // Workflow ki wajah se approvers (Line Manager, HR Manager, COO etc.)
        // ko saved snapshot dikhe, is liye recalculate sirf naye document
        // ya Draft state mein hoga (Return to Leave Applicant ke baad bhi).
        if (
            frm.doc.docstatus === 0 &&
            frm.doc.employee &&
            (frm.is_new() || !frm.doc.workflow_state || frm.doc.workflow_state === "Draft")
        ) {
            schedule_leave_balance_reload(frm);
        }
    },

    employee(frm) {

        // Employee remove kiya
        if (!frm.doc.employee) {
            frm.clear_table("custom_employee_leave_balance");
            frm.refresh_field("custom_employee_leave_balance");
            return;
        }

        schedule_leave_balance_reload(frm);
    },

    leave_type(frm) {
        schedule_leave_balance_reload(frm);
    },

    total_leave_days(frm) {
        schedule_leave_balance_reload(frm);
    },

    to_date(frm) {
        set_rejoin_date(frm);
    },

    custom_leave_settlement(frm) {
        set_rejoin_date(frm);
    },

    // Airfare: Company ya Personal, sirf ek select ho sakta hai
    custom_airfare_company(frm) {
        if (frm.doc.custom_airfare_company) frm.set_value("custom_airfare_personal", 0);
    },

    custom_airfare_personal(frm) {
        if (frm.doc.custom_airfare_personal) frm.set_value("custom_airfare_company", 0);
    }

});


function set_rejoin_date(frm) {

    if (frm.doc.custom_leave_settlement && frm.doc.to_date) {

        let to_date = frappe.datetime.add_days(
            frm.doc.to_date,
            1
        );

        frm.set_value("custom_rejoin_date", to_date);

    } else {

        frm.set_value("custom_rejoin_date", null);

    }
}


// =======================================================
// LEAVE BALANCE DATA LOADER
// =======================================================

// Kai events (leave_type, total_leave_days, employee) aik saath fire
// ho sakte hain, is liye short debounce taake aik hi call jaye.
function schedule_leave_balance_reload(frm) {
    if (frm.__leave_balance_timer) {
        clearTimeout(frm.__leave_balance_timer);
    }
    frm.__leave_balance_timer = setTimeout(function () {
        load_annual_leave(frm);
    }, 300);
}


function load_annual_leave(frm) {

    if (!frm.doc.employee) {
        return;
    }

    frappe.call({

        method: "hrmscustomization.events.leave_application.get_employee_annual_leave",

        args: {
            employee: frm.doc.employee,
            leave_type: frm.doc.leave_type || "",
            total_leave_days: frm.doc.total_leave_days || 0,
            current_doc: frm.is_new() ? "" : frm.doc.name
        },

        callback: function (r) {

            if (
                !r.message ||
                !Array.isArray(r.message) ||
                r.message.length === 0
            ) {
                return;
            }

            let lb = r.message[0];
            let fields = [
                "new_allocated",
                "leaves_taken",
                "leave_expired",
                "closing_balance",
                "leave_without_pay",
                "extended_leave"
            ];

            // Agar table mein pehle se wahi values hain to dobara mat likho
            // (warna form bina wajah "Not Saved" ho jata hai)
            let rows = frm.doc.custom_employee_leave_balance || [];
            let existing = rows[0];

            let changed =
                rows.length !== 1 ||
                (existing.leave_type || "") !== (lb.leave_type || "") ||
                fields.some(function (f) {
                    return flt(existing[f]) !== flt(lb[f]);
                });

            if (!changed) {
                return;
            }

            frm.clear_table("custom_employee_leave_balance");

            let row = frm.add_child("custom_employee_leave_balance");
            row.leave_type = lb.leave_type || "";
            fields.forEach(function (f) {
                row[f] = lb[f] || 0;
            });

            frm.refresh_field("custom_employee_leave_balance");
        }

    });
}
