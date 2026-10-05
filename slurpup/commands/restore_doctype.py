from __future__ import unicode_literals, absolute_import

import os
import json
import click
import frappe

from termcolor import colored


@click.command("restore-doctype")
@click.option(
    "--site",
    default=None,
    type=str,
    help="Specify the site name (optional). If not provided, uses the current site.",
)
@click.argument("doctype", type=str)
@click.argument("backup_file", required=False, type=str)
def restore_doctype(site, doctype, backup_file):
    """
    Restore documents of a specific Doctype from a JSON backup.

    Usage:
        bench restore-doctype Invoice
        bench restore-doctype Invoice backup.json
        bench restore-doctype Invoice --site sitename
    """

    # ---------------------------------------------------------
    # Determine Site
    # ---------------------------------------------------------
    if not site:
        try:
            with open("currentsite.txt", "r") as f:
                site = f.read().strip()
        except FileNotFoundError:
            click.echo(
                colored(
                    "Error: currentsite.txt not found and no --site provided.",
                    "black",
                    "on_red",
                )
            )
            return

    # ---------------------------------------------------------
    # Initialize Frappe
    # ---------------------------------------------------------
    try:
        frappe.init(site=site)
        frappe.connect()
    except Exception as e:
        click.echo(
            colored(
                f"Error initializing Frappe for site '{site}': {e}",
                "black",
                "on_red",
            )
        )
        return

    try:
        # -----------------------------------------------------
        # Validate Doctype
        # -----------------------------------------------------
        if not frappe.db.exists("DocType", doctype):
            raise frappe.ValidationError(
                f"Doctype '{doctype}' does not exist."
            )

        # -----------------------------------------------------
        # Locate Backup Directory
        # -----------------------------------------------------
        backup_dir = os.path.join(
            "..",
            "sites",
            "backup",
            "doctype",
            doctype,
        )

        if not os.path.isdir(backup_dir):
            raise FileNotFoundError(
                f"Backup directory for Doctype '{doctype}' does not exist."
            )

        # -----------------------------------------------------
        # Find Backup File
        # -----------------------------------------------------
        backup_files = [
            filename
            for filename in os.listdir(backup_dir)
            if filename.endswith(".json")
        ]

        if not backup_files:
            raise FileNotFoundError(
                f"No backup files found for Doctype '{doctype}'."
            )

        if backup_file:
            backup_path = os.path.join(
                backup_dir,
                backup_file,
            )

            if not os.path.isfile(backup_path):
                raise FileNotFoundError(
                    f"Specified backup file '{backup_file}' does not exist."
                )
        else:
            latest_backup = max(
                backup_files,
                key=lambda filename: os.path.getmtime(
                    os.path.join(backup_dir, filename)
                ),
            )

            backup_path = os.path.join(
                backup_dir,
                latest_backup,
            )

        # -----------------------------------------------------
        # Load JSON
        # -----------------------------------------------------
        with open(backup_path, "r") as f:
            documents = json.load(f)

        if not isinstance(documents, list):
            raise ValueError(
                "Backup JSON must contain a list of documents."
            )

        # -----------------------------------------------------
        # Detect Child Table Fields
        #
        # Your backup uses keys such as:
        #
        # InvoiceItems
        # Payments
        # InvoiceDeliveryItems
        #
        # These are mapped automatically to the actual child
        # table fieldnames from the DocType metadata.
        # -----------------------------------------------------
        meta = frappe.get_meta(doctype)

        child_table_fields = {}

        for df in meta.fields:
            if df.fieldtype == "Table":
                child_table_fields[df.options] = df.fieldname

        # Example:
        #
        # child_table_fields might become:
        #
        # {
        #     "Invoice Item": "items",
        #     "Payments": "paymentsmade",
        #     "Invoice Delivery Item": "deliverytable"
        # }

        inserted = 0
        updated = 0
        failed = 0

        # -----------------------------------------------------
        # Restore Documents
        # -----------------------------------------------------
        for backup_doc in documents:

            try:
                if not isinstance(backup_doc, dict):
                    raise ValueError(
                        "Each backup document must be a JSON object."
                    )

                # Never modify the object loaded from JSON.
                data = dict(backup_doc)

                name = data.get("name")

                if not name:
                    raise ValueError(
                        f"Backup document for '{doctype}' "
                        "does not contain a name."
                    )

                # -------------------------------------------------
                # Add missing doctype
                # -------------------------------------------------
                data["doctype"] = doctype

                # -------------------------------------------------
                # Extract child tables
                # -------------------------------------------------
                child_tables = {}

                for key in list(data.keys()):

                    value = data[key]

                    if not isinstance(value, list):
                        continue

                    # Try to determine whether this is a child table.
                    #
                    # We inspect the first row's parentfield.
                    if value and isinstance(value[0], dict):
                        parentfield = value[0].get("parentfield")

                        if parentfield:
                            child_tables[parentfield] = value

                            # Remove backup's custom key.
                            data.pop(key, None)

                # -------------------------------------------------
                # Existing Document
                # -------------------------------------------------
                if frappe.db.exists(doctype, name):

                    doc = frappe.get_doc(doctype, name)

                    # ---------------------------------------------
                    # Update normal parent fields
                    # ---------------------------------------------
                    for fieldname, value in data.items():

                        if fieldname in (
                            "doctype",
                            "name",
                            "parent",
                            "parentfield",
                            "parenttype",
                        ):
                            continue

                        # Only update fields that actually exist
                        # in the DocType.
                        if doc.meta.has_field(fieldname):
                            doc.set(fieldname, value)

                    # ---------------------------------------------
                    # Restore Child Tables
                    # ---------------------------------------------
                    for parentfield, rows in child_tables.items():

                        if not doc.meta.has_field(parentfield):
                            continue

                        df = doc.meta.get_field(parentfield)

                        if df.fieldtype != "Table":
                            continue

                        # Remove existing child rows.
                        doc.set(parentfield, [])

                        # Add backup child rows.
                        for row in rows:

                            child_data = dict(row)

                            # These are controlled by Frappe.
                            child_data.pop("name", None)
                            child_data.pop("parent", None)
                            child_data.pop("parentfield", None)
                            child_data.pop("parenttype", None)

                            doc.append(
                                parentfield,
                                child_data,
                            )

                    doc.save(
                        ignore_permissions=True
                    )

                    updated += 1

                # -------------------------------------------------
                # New Document
                # -------------------------------------------------
                else:

                    doc = frappe.get_doc(data)

                    # Add child tables manually.
                    for parentfield, rows in child_tables.items():

                        if not doc.meta.has_field(parentfield):
                            continue

                        df = doc.meta.get_field(parentfield)

                        if df.fieldtype != "Table":
                            continue

                        for row in rows:

                            child_data = dict(row)

                            child_data.pop("name", None)
                            child_data.pop("parent", None)
                            child_data.pop("parentfield", None)
                            child_data.pop("parenttype", None)

                            doc.append(
                                parentfield,
                                child_data,
                            )

                    doc.insert(
                        ignore_permissions=True
                    )

                    inserted += 1

            except Exception as e:

                failed += 1

                click.echo(
                    colored(
                        f"Failed to restore '{doctype}::{backup_doc.get('name')}': {e}",
                        "black",
                        "on_red",
                    )
                )

        # ---------------------------------------------------------
        # Commit only after processing all documents
        # ---------------------------------------------------------
        if failed:
            frappe.db.rollback()

            raise RuntimeError(
                f"Restore aborted. "
                f"Inserted: {inserted}, "
                f"Updated: {updated}, "
                f"Failed: {failed}."
            )

        frappe.db.commit()

        # ---------------------------------------------------------
        # Success
        # ---------------------------------------------------------
        click.echo(
            colored(
                f"Restore completed successfully for '{doctype}'. "
                f"Inserted: {inserted}, "
                f"Updated: {updated}, "
                f"Failed: {failed}.",
                "black",
                "on_green",
            )
        )

        click.echo(
            f"Backup: {os.path.basename(backup_path)}"
        )

    except Exception as e:

        frappe.db.rollback()

        click.echo(
            colored(
                f"Error restoring Doctype '{doctype}': {e}",
                "black",
                "on_red",
            )
        )

    finally:
        frappe.destroy()


commands = [restore_doctype]