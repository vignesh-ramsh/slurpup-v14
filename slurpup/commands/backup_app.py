from __future__ import unicode_literals, absolute_import
import os
import json
import click
import frappe
from datetime import datetime, date,  timedelta
import sys
import traceback
import importlib.util
from termcolor import colored


def get_all_doctypes(appname):
    """
    Summary:
    Retrieve All Doctypes

    Logic:
    Utilizes internal helper calls including Exception, extend to complete execution flow.

    Parameters:
    - appname (any, required): Description for appname.

    Response (any):
    doctypes
    """
    try:
        app_modules = frappe.get_module_list(appname)
        doctypes = []
        for module in app_modules:
            module_doctypes = frappe.get_list("DocType", filters={"module": module}, pluck="name")
            doctypes.extend(module_doctypes)
        return doctypes
    except Exception as e:
        raise Exception(f"Failed to retrieve doctypes: {e}")



def json_datetime_handler(obj):
    """
    Summary:
    Json Datetime Handler

    Logic:
    Utilizes internal helper calls including TypeError, isoformat, total_seconds to complete execution flow.

    Parameters:
    - obj (any, required): Description for obj.

    Response (any):
    value
    """
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if isinstance(obj, timedelta):
        # Serialize timedelta as total seconds
        return obj.total_seconds()
    raise TypeError(f"Type {type(obj)} not serializable")



@click.command('backup-app')
@click.option('--site', default=None, type=str, help='Specify the site name (optional). If not provided, uses the current site.')
@click.argument('appname', type=str)
def backup_app(site, appname):
    """
    Summary:
    Backup App

    Logic:
        Create a comprehensive backup of all documents for a specific app.
    Handles both normal and Single doctypes.

    Parameters:
    - site (any, required): Description for site.
    - appname (any, required): Description for appname.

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

    timestamp = datetime.now().strftime('%Y%m%d-%H%M%S')
    backup_dir = os.path.join('backup', appname, timestamp)
    os.makedirs(backup_dir, exist_ok=True)

    # Fetch all doctypes for the app
    try:
        doctypes = get_all_doctypes(appname)
    except Exception as e:
        click.echo(colored(f"Error fetching doctypes for app '{appname}': {e}", 'black', 'on_red'))
        frappe.destroy()
        return

    # Backup documents for each doctype
    for doctype in doctypes:
        try:
            # Check if it's a Single doctype
            is_single = frappe.get_value("DocType", doctype, "issingle")

            if is_single:
                try:
                    single_doc = frappe.get_single(doctype).as_dict()
                    backup_file = os.path.join(backup_dir, f"{doctype}.json")
                    with open(backup_file, "w") as f:
                        json.dump(single_doc, f, indent=4, default=json_datetime_handler)
                    click.echo(colored(f"Backed up single doctype '{doctype}'", "green"))
                except Exception as e:
                    click.echo(colored(f"Error backing up single doctype '{doctype}': {e}", "red"))
                continue  # Move to next doctype

            # Normal (non-single) Doctype
            parent_docs = frappe.get_all(doctype, fields=["*"])

            for parent_doc in parent_docs:
                # Find child tables for this doctype
                child_tables = frappe.get_list(
                    "DocField",
                    filters={"parent": doctype, "fieldtype": "Table"},
                    pluck="options"
                )

                parent_doc['child_tables'] = {}
                for child_table in child_tables:
                    child_docs = frappe.get_all(
                        child_table,
                        filters={"parenttype": doctype, "parent": parent_doc['name']},
                        fields=["*"]
                    )
                    parent_doc['child_tables'][child_table] = child_docs

            # Save parent documents
            backup_file = os.path.join(backup_dir, f"{doctype}.json")
            with open(backup_file, 'w') as f:
                json.dump(parent_docs, f, indent=4, default=json_datetime_handler)
            click.echo(colored(f"Backed up doctype '{doctype}'", "green"))

        except Exception as e:
            click.echo(colored(f"Error backing up doctype '{doctype}': {e}", 'black', 'on_red'))
            traceback.print_exc()

    frappe.destroy()
    click.echo(colored(f"Backup completed for app '{appname}' at {backup_dir}", 'black', 'on_green'))


commands = [backup_app]
