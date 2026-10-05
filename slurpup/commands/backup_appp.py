from __future__ import unicode_literals

import click

from frappe.commands import pass_context
from frappe.exceptions import SiteNotSpecifiedError


@click.command("backup-appp")
@click.argument("app_name")
@click.option(
    "--output",
    "-o",
    default=None,
    type=click.Path(dir_okay=False, file_okay=True),
    help="Output .sql or .sql.gz path.",
)
@click.option(
    "--no-compress",
    is_flag=True,
    default=False,
    help="Write plain SQL instead of gzip-compressed SQL.",
)
@click.option(
    "--verbose",
    "-v",
    is_flag=True,
    default=False,
    help="Show backup scope while running.",
)
@pass_context
def backup_appp(context, app_name, output=None, no_compress=False, verbose=False):
    """Back up database data owned by a Frappe app as SQL."""
    import frappe
    from ._app_backup_sql import backup_app

    if not context.sites:
        raise SiteNotSpecifiedError

    for site in context.sites:
        frappe.init(site)
        try:
            frappe.connect()

            if len(context.sites) > 1:
                click.echo("Site: {}".format(site))

            result = backup_app(
                app_name,
                output_path=output,
                compress=not no_compress,
                verbose=verbose,
            )
            click.echo("Backup created: {}".format(result["path"]))
        finally:
            frappe.destroy()