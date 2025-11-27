frappe.ui.form.on("Employee", {
    onload(frm) {
        // Initialize flags
        if (frm.salary_loaded === undefined) frm.salary_loaded = false;
        if (frm.annual_leave_loaded === undefined) frm.annual_leave_loaded = false;
        if (frm.auto_saved === undefined) frm.auto_saved = false;

        load_and_save_salary(frm);
        load_annual_leave(frm);
    }
});

function try_auto_save(frm) {
    // Save only once when both datasets are loaded
    if (frm.salary_loaded && frm.annual_leave_loaded && !frm.auto_saved) {
        frm.auto_saved = true;
        frm.save(); // auto-save the document
    }
}

function load_and_save_salary(frm) {
    if (!frm.doc.name) return;

    frappe.call({
        method: "frappe.client.get_list",
        args: {
            doctype: "Salary Structure Assignment",
            filters: { employee: frm.doc.name },
            fields: ["name"],
            limit_page_length: 1
        },
        callback: function(r) {
            frm.clear_table("custom_base_and_variable");

            if (!r.message || r.message.length === 0) {
                frm.refresh_field("custom_base_and_variable");
                frm.salary_loaded = true;
                try_auto_save(frm);
                return;
            }

            let ssa_name = r.message[0].name;

            frappe.call({
                method: "frappe.client.get",
                args: { doctype: "Salary Structure Assignment", name: ssa_name },
                callback: function(res) {
                    let s = res.message;
                    if (!s) {
                        frm.salary_loaded = true;
                        try_auto_save(frm);
                        return;
                    }

                    let mapping = {
                        "basic": s.base,
                        "hra": s.custom_hra,
                        "transport_allowance": s.custom_living_allowance,
                        "food_allowance": s.custom_food_allowance,
                        "telephone_allowance": s.custom_telephone_allowance,
                        "special_allowance": s.custom_special_allowance,
                        "other_allowance": s.custom_other_allowance,
                        "total_salary": s.custom_total_salary,
                        "variable": s.variable,
                        "project_allowance": s.custom_project_allowance,
                        "fuel_allowance": s.custom_fuel_allowance,
                        "performance_allowance": s.custom_performance_allowance
                    };

                    let row = frm.add_child("custom_base_and_variable");

                    for (let field in mapping) {
                        let value = mapping[field];
                        if (value && value !== 0 && value !== "0") {
                            row[field] = value;
                        }
                    }

                    frm.refresh_field("custom_base_and_variable");
                    frm.salary_loaded = true;
                    try_auto_save(frm);
                }
            });
        }
    });
}

function load_annual_leave(frm) {
    if (!frm.doc.name) return;

    frappe.call({
        method: "hrmscustomization.events.employee.get_employee_annual_leave",
        args: { employee: frm.doc.name },
        callback: function(r) {
            frm.clear_table("custom_employee_leave");

            if (r.message && r.message.length > 0) {
                r.message.forEach(function(lb){
                    let row = frm.add_child("custom_employee_leave");
                    row.leave_type = lb.leave_type;
                    row.opening_balance = lb.opening_balance;
                    row.new_allocated = lb.new_allocated;
                    row.leaves_taken = lb.leaves_taken;
                    row.leave_expired = lb.leave_expired;
                    row.closing_balance = lb.closing_balance;
                });
            }

            frm.refresh_field("custom_employee_leave");
            frm.annual_leave_loaded = true;
            try_auto_save(frm);
        }
    });
}
