frappe.ui.form.on("Stock Entry", {

    refresh(frm) {
        toggle_material_issue_fields(frm);
        set_expense_accounts(frm);
    },

    stock_entry_type(frm) {
        toggle_material_issue_fields(frm);
    },

    items_add(frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        // Set custom_account -> expense_account
        if (frm.doc.custom_account) {
            frappe.model.set_value(
                cdt,
                cdn,
                "expense_account",
                frm.doc.custom_account
            );
        }

        // Set project
        if (frm.doc.project && !row.project) {
            frappe.model.set_value(
                cdt,
                cdn,
                "project",
                frm.doc.project
            );
        }

        toggle_material_issue_fields(frm);
    },

    custom_account(frm) {
        set_expense_accounts(frm);
    },

    project(frm) {
        (frm.doc.items || []).forEach(row => {

            if (!row.project) {
                frappe.model.set_value(
                    row.doctype,
                    row.name,
                    "project",
                    frm.doc.project
                );
            }

        });

        frm.refresh_field("items");
    }

});


/*
 * Set custom_account into expense_account
 * for all existing child table rows
 */
function set_expense_accounts(frm) {

    if (!frm.doc.custom_account) {
        return;
    }

    (frm.doc.items || []).forEach(row => {

        frappe.model.set_value(
            row.doctype,
            row.name,
            "expense_account",
            frm.doc.custom_account
        );

    });

    frm.refresh_field("items");
}


/*
 * Material Issue validations / mandatory fields
 */
function toggle_material_issue_fields(frm) {

    const is_material_issue =
        frm.doc.stock_entry_type === "Material Issue";


    // custom_reason_code
    // Mandatory only for Material Issue
    frm.set_df_property(
        "custom_reason_code",
        "reqd",
        is_material_issue ? 1 : 0
    );


    // Child table field: custom_issue_reference
    // Mandatory only for Material Issue
    if (frm.fields_dict.items && frm.fields_dict.items.grid) {

        frm.fields_dict.items.grid.update_docfield_property(
            "custom_issue_reference",
            "reqd",
            is_material_issue ? 1 : 0
        );

    }


    frm.refresh_field("items");
}


/*
 * Stock Entry Detail events
 */
frappe.ui.form.on("Stock Entry Detail", {

    item_code(frm, cdt, cdn) {

        const row = locals[cdt][cdn];


        // Set custom_account -> expense_account
        if (frm.doc.custom_account) {

            frappe.model.set_value(
                cdt,
                cdn,
                "expense_account",
                frm.doc.custom_account
            );

        }


        // Set project
        if (frm.doc.project && !row.project) {

            frappe.model.set_value(
                cdt,
                cdn,
                "project",
                frm.doc.project
            );

        }

    }

});