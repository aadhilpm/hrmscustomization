frappe.ui.form.on("Leave Application", {

    refresh(frm) {
        // Ek custom button lagayein taake manually balance refresh ho sake
        if (frm.doc.docstatus === 0 && frm.doc.employee) {
            frm.add_custom_button(__('Refresh Leave Balance'), function() {
                load_annual_leave(frm);
            });
        }

        // Saved data ko kabhi clear nahi karna.
        // Sirf draft mein agar table khali ho to fresh data load karo.
        if (
            frm.doc.docstatus === 0 &&
            frm.doc.employee &&
            (!frm.doc.custom_employee_leave_balance ||
                frm.doc.custom_employee_leave_balance.length === 0)
        ) {
            load_annual_leave(frm);
        }
    },

    employee(frm) {

        // Employee remove kiya
        if (!frm.doc.employee) {
            frm.clear_table("custom_employee_leave_balance");
            frm.refresh_field("custom_employee_leave_balance");
            return;
        }

        // Employee select/change hone par pichli tamam
        // mukammal (fully approved) leaves se fresh calculate karo
        load_annual_leave(frm);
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

function load_annual_leave(frm) {

    if (!frm.doc.employee) {
        return;
    }

    frappe.call({

        method: "hrmscustomization.events.leave_application.get_employee_annual_leave",

        args: {
            employee: frm.doc.employee,
            current_doc: frm.is_new() ? "" : frm.doc.name
        },

        callback: function (r) {

            // 1. Pehle custom table ke existing rows clear karo
            frm.clear_table(
                "custom_employee_leave_balance"
            );

            if (
                r.message &&
                Array.isArray(r.message) &&
                r.message.length > 0
            ) {

                // 2. Custom Table mein data daalo
                r.message.forEach(function (lb) {

                    let row = frm.add_child(
                        "custom_employee_leave_balance"
                    );

                    row.leave_type =
                        lb.leave_type || "";

                    row.new_allocated =
                        lb.new_allocated || 0;

                    row.leaves_taken =
                        lb.leaves_taken || 0;

                    row.leave_expired =
                        lb.leave_expired || 0;

                    row.closing_balance =
                        lb.closing_balance || 0;

                    row.leave_without_pay =
                        lb.leave_without_pay || 0;

                    row.extended_leave =
                        lb.extended_leave || 0;

                });

                // =======================================================
                // 3. STANDARD TOP TABLE (Allocated Leaves) KO UPDATE KARO
                // =======================================================
                let custom_data = r.message[0];
                let standard_rows = frm.doc.leave_details || []; // Standard HRMS field name

                standard_rows.forEach(function (std_row) {
                    // Agar standard table mein "Leave for Encashment" ki row hai
                    if (std_row.leave_type === 'Leave for Encashment (Days)') {
                        
                        // Used Leaves aur Available Balance override karo
                        std_row.used_leaves = custom_data.leaves_taken; 
                        
                        // Note: Standard ERPNext mein field ka naam 'leave_balance' hota hai
                        // Agar aapke setup mein 'available_leaves' hai to usko bhi set kar rahe hain
                        std_row.leave_balance = custom_data.closing_balance;
                        
                        if ("available_leaves" in std_row) {
                             std_row.available_leaves = custom_data.closing_balance;
                        }
                    }
                });
                
                // Standard table ko refresh karein taake UI update ho jaye
                frm.refresh_field("leave_details"); 
                // =======================================================

            }

            // Custom table ko refresh karein
            frm.refresh_field(
                "custom_employee_leave_balance"
            );
        }

    });
}