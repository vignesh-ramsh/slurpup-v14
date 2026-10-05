from __future__ import unicode_literals, absolute_import
import os
import json
import click
import frappe
from datetime import datetime
import traceback
from termcolor import colored


def get_doctype_module(doctype):
    """
    Summary:
    Retrieve Doctype Module

    Logic:
        Get the module name for a given DocType.

    Parameters:
    - doctype (any, required): Description for doctype.

    Response (any):
    None
    """
    try:
        module = frappe.get_list(
            "DocType",
            filters={"name": doctype},
            fields=["module"],
            limit=1
        )
        return module[0].get('module') if module else None
    except Exception as e:
        click.echo(colored(f"Error finding module for doctype {doctype}: {e}", 'black', 'on_red'))
        return None


def prepare_sql_insert(table_name, data):
    """
    Summary:
    Prepare Sql Insert

    Logic:
        Prepare SQL INSERT query and values for a given table.

    Parameters:
    - table_name (any, required): Description for table_name.
    - data (any, required): Description for data.

    Response (any):
    value
    """
    # Remove None values and child_tables
    data = {k: v for k, v in data.items() if v is not None and k != 'child_tables'}

    columns = ', '.join([f"`{col}`" for col in data.keys()])
    placeholders = ', '.join(['%s'] * len(data))
    values = tuple(data.values())

    query = f"INSERT INTO `{table_name}` ({columns}) VALUES ({placeholders})"
    return query, values


def restore_documents(docs, doctype, verbose=False):
    """
    Summary:
    Restore Documents

    Logic:
        Restore standard (non-single) documents into their respective tables.

    Parameters:
    - docs (any, required): Description for docs.
    - doctype (any, required): Description for doctype.
    - verbose (bool, optional): Description for verbose.

    Response (any):
    restored_count
    """
    restored_count = 0
    parent_table = f"tab{doctype}"

    for doc in docs:
        try:
            if not isinstance(doc, dict):
                click.echo(colored(f"Skipping malformed document for {doctype}: not a dict", 'yellow'))
                continue

            parent_doc = doc.copy()
            insert_query, insert_values = prepare_sql_insert(parent_table, parent_doc)

            try:
                frappe.db.sql(insert_query, insert_values)
                restored_count += 1
                if verbose:
                    click.echo(colored(f"Restored parent document: {doc.get('name')}", 'green'))
            except Exception as insert_error:
                if verbose:
                    click.echo(colored(f"Error inserting parent document for {doctype}: {insert_error}", 'black', 'on_red'))

        except Exception as e:
            if verbose:
                click.echo(colored(f"Error processing parent document for {doctype}: {e}", 'black', 'on_red'))

    return restored_count


@click.command('restore-app')
@click.option('--site', default=None, type=str, help='Specify the site name (optional). If not provided, uses the current site.')
@click.option('--verbose', is_flag=True, help='Enable verbose logging for detailed troubleshooting.')
@click.argument('appname', type=str)
@click.argument('backup_path', default=None, required=False, type=str)
def restore_app(site, verbose, appname, backup_path=None):
    """
    Summary:
    Restore App

    Logic:
        Restore documents for a specific app from a backup.

    Examples:
    - bench restore-app core
    - bench restore-app core --site mysite
    - bench restore-app core --verbose
    - bench restore-app core /path/to/specific/backup

    Parameters:
    - site (any, required): Description for site.
    - verbose (any, required): Description for verbose.
    - appname (any, required): Description for appname.
    - backup_path (any, optional): Description for backup_path.

    Response (None):
    None
    """
    # Determine the site
    if not site:
        try:
            with open('currentsite.txt', 'r') as f:
                site = f.read().strip()
        except FileNotFoundError:
            click.echo(colored("Error: currentsite.txt not found and no --site provided.", 'black', 'on_red'))
            return

    # Initialize Frappe and connect to the site
    try:
        frappe.init(site=site)
        frappe.connect()
    except Exception as e:
        click.echo(colored(f"Error initializing Frappe for site '{site}': {e}", 'black', 'on_red'))
        return

    # Find the backup path
    if not backup_path:
        backup_dir = os.path.join('backup', appname)
        if not os.path.exists(backup_dir):
            click.echo(colored(f"No backup directory found for app '{appname}'", 'black', 'on_red'))
            frappe.destroy()
            return

        backups = [d for d in os.listdir(backup_dir) if os.path.isdir(os.path.join(backup_dir, d))]
        if not backups:
            click.echo(colored(f"No backups found for app '{appname}'", 'black', 'on_red'))
            frappe.destroy()
            return

        backup_path = os.path.join(backup_dir, sorted(backups)[-1])

    if not os.path.exists(backup_path):
        click.echo(colored(f"Backup path does not exist: {backup_path}", 'black', 'on_red'))
        frappe.destroy()
        return

    # Get all backup JSON files
    backup_files = [f for f in os.listdir(backup_path) if f.endswith('.json')]

    # Restore each doctype
    for backup_file in backup_files:
        doctype = backup_file.replace('.json', '')

        try:
            with open(os.path.join(backup_path, backup_file), 'r') as f:
                parent_docs = json.load(f)

            # 🧩 Validate JSON structure
            if isinstance(parent_docs, dict):
                parent_docs = [parent_docs]
            elif not isinstance(parent_docs, list):
                click.echo(colored(f"Skipping {doctype}: Invalid JSON structure ({type(parent_docs).__name__})", 'yellow'))
                continue

            # 🧩 Validate doctype existence
            if not frappe.db.exists("DocType", doctype):
                click.echo(colored(f"Skipping invalid or unknown doctype: {doctype}", 'yellow'))
                continue

            module = get_doctype_module(doctype)
            if not module:
                click.echo(colored(f"Warning: Could not find module for doctype '{doctype}'. Skipping.", 'yellow'))
                continue

            # 🧩 Handle Single DocTypes properly
            meta = frappe.get_meta(doctype)
            if meta.issingle:
                single_doc = parent_docs[0] if parent_docs else {}
                if verbose:
                    click.echo(colored(f"Restoring single doctype '{doctype}' to tabSingles", 'cyan'))

                for field, value in single_doc.items():
                    if field not in ("doctype", "name", "modified", "owner"):
                        frappe.db.set_value(doctype, None, field, value)
                frappe.db.commit()
                click.echo(colored(f"Restored single doctype '{doctype}'", 'green'))
                continue

            # Delete existing data for this doctype
            # Determine correct table name (check if 'tab' prefix already exists)
            table_name = doctype if doctype.startswith('tab') else f"tab{doctype}"
            
            # Check if table exists before trying to delete
            try:
                if frappe.db.table_exists(table_name):
                    frappe.db.delete(table_name)
                    if verbose:
                        click.echo(colored(f"Deleted existing data from table '{table_name}'", 'cyan'))
                else:
                    if verbose:
                        click.echo(colored(f"Info: Table {table_name} doesn't exist yet, skipping deletion", 'yellow'))
            except Exception as e:
                if verbose:
                    click.echo(colored(f"Warning: Could not delete from {doctype}: {str(e)}", 'yellow'))

            # Restore documents
            restored_count = restore_documents(parent_docs, doctype, verbose)
            click.echo(colored(f"Restored {restored_count} documents for doctype '{doctype}'", 'green'))

            frappe.db.commit()

        except Exception as e:
            click.echo(colored(f"Error processing doctype '{doctype}': {e}", 'black', 'on_red'))
            if verbose:
                trace = traceback.format_exc(limit=3)
                click.echo(colored(trace, 'red'))

    frappe.destroy()
    click.echo(colored(f"Restore completed for app '{appname}' from {backup_path}", 'black', 'on_green'))


commands = [restore_app]
