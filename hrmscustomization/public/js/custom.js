frappe.ui.form.on("Stock Entry", {

    refresh(frm) {
        toggle_material_issue_fields(frm);
        set_expense_accounts(frm);
    },
    custom_tank: function(frm) {
        // Agar tank clear ho jaye to cube field bhi reset ho jaye
        if (!frm.doc.custom_tank) {
            frm.set_df_property('custom_cube', 'options', []);
            frm.set_value('custom_cube', '');
            return;
        }

        // Tank document se no_of_cubes fetch kar rahe hain
        frappe.db.get_value('Tank', frm.doc.custom_tank, 'no_of_cubes')
            .then(r => {
                let no_of_cubes = r.message ? (r.message.no_of_cubes || 0) : 0;
                let options = [''];

                // 1 se le kar no_of_cubes tak list generate ho rahi hai
                for (let i = 1; i <= no_of_cubes; i++) {
                    options.push(`Cube ${i}`);
                }

                // Dropdown options update karna
                frm.set_df_property('custom_cube', 'options', options);
                
                // Existing value reset karna agar naya tank select hua hai
                frm.set_value('custom_cube', '');
            });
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
frappe.ui.form.on("Stock Entry Detail", {
    custom_tank: function(frm, cdt, cdn) {
        let row = locals[cdt][cdn];
        let grid = frm.fields_dict.items && frm.fields_dict.items.grid;
        if (!grid) return;

        // Agar tank clear ho jaye to cube reset
        if (!row.custom_tank) {
            grid.update_docfield_property('custom_cube', 'options', '');
            frappe.model.set_value(cdt, cdn, 'custom_cube', '');
            return;
        }

        frappe.db.get_value('Tank', row.custom_tank, 'no_of_cubes')
            .then(r => {
                let no_of_cubes = r.message ? (r.message.no_of_cubes || 0) : 0;

                let options = [''];
                for (let i = 1; i <= no_of_cubes; i++) {
                    options.push(`Cube ${i}`);
                }

                // Child table ke field ka options update
                grid.update_docfield_property('custom_cube', 'options', options.join('\n'));

                // Current row ka field refresh
                let grid_row = grid.grid_rows_by_docname[cdn];
                if (grid_row) {
                    grid_row.refresh_field('custom_cube');
                }

                // Value reset
                frappe.model.set_value(cdt, cdn, 'custom_cube', '');
            });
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
    // Guard: field child table mein maujood ho tabhi update karo
    if (
        frm.fields_dict.items &&
        frm.fields_dict.items.grid &&
        frappe.meta.get_docfield("Stock Entry Detail", "custom_issue_reference")
    ) {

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