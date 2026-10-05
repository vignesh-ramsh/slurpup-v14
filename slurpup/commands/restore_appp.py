from __future__ import unicode_literals

import os

import click

from frappe.commands import pass_context
from frappe.exceptions import SiteNotSpecifiedError


def _resolve_backup_path(path):
    import frappe

    path = os.path.expanduser(path)

    # Absolute path: use as-is.
    if os.path.isabs(path):
        return os.path.abspath(path)

    # First try relative to the current working directory.
    cwd_path = os.path.abspath(path)

    if os.path.isfile(cwd_path):
        return cwd_path

    # Frappe's bench root.
    frappe_path = os.path.abspath(frappe.get_app_path("frappe"))

    # .../frappe-bench/apps/frappe/frappe
    bench_path = os.path.dirname(
        os.path.dirname(
            os.path.dirname(frappe_path)
        )
    )

    bench_relative_path = os.path.abspath(
        os.path.join(
            bench_path,
            path,
        )
    )

    if os.path.isfile(bench_relative_path):
        return bench_relative_path

    # Also support passing just a filename/path relative
    # to the current site's backup directory.
    site_backup_path = os.path.abspath(
        frappe.get_site_path(
            "private",
            "backups",
            path,
        )
    )

    if os.path.isfile(site_backup_path):
        return site_backup_path

    raise click.BadParameter(
        "Backup file does not exist: {}".format(path)
    )


@click.command("restore-appp")
@click.argument(
    "backup_file",
    type=click.STRING,
)
@click.option(
    "--replace",
    is_flag=True,
    default=False,
    help="Delete existing backed-up app data before restoring.",
)
@click.option(
    "--dry-run",
    is_flag=True,
    default=False,
    help="Validate the backup without changing the database.",
)
@click.option(
    "--verbose",
    "-v",
    is_flag=True,
    default=False,
    help="Show restore details.",
)
@click.option(
    "--allow-version-mismatch",
    is_flag=True,
    default=False,
    help=(
        "Allow restoring a backup taken on a different Frappe major "
        "version. Only use this once you've confirmed the app's schema "
        "is unchanged between the two versions."
    ),
)
@click.option(
    "--skip-missing-tables",
    is_flag=True,
    default=False,
    help=(
        "Skip DocTypes whose table no longer exists on the target site."
    ),
)
@click.option(
    "--skip-incompatible-tables",
    is_flag=True,
    default=False,
    help=(
        "Skip DocTypes whose backed-up columns don't all exist on the "
        "target site's table, instead of failing the whole restore."
    ),
)
@click.option(
    "--skip-missing-columns",
    is_flag=True,
    default=False,
    help=(
        "Skip columns that exist in the backup but are missing from the "
        "destination table. Other compatible columns are still restored."
    ),
)
@pass_context
def restore_appp(
    context,
    backup_file,
    replace=False,
    dry_run=False,
    verbose=False,
    allow_version_mismatch=False,
    skip_missing_tables=False,
    skip_incompatible_tables=False,
    skip_missing_columns=False,
):
    """Restore database data owned by a Frappe app from a SQL backup."""
    import frappe
    from ._app_backup_sql import restore_app

    if not context.sites:
        raise SiteNotSpecifiedError

    for site in context.sites:
        frappe.init(site)

        try:
            frappe.connect()

            if len(context.sites) > 1:
                click.echo(
                    "Site: {}".format(site)
                )

            resolved_path = _resolve_backup_path(
                backup_file
            )

            if verbose:
                click.echo(
                    "Using backup: {}".format(
                        resolved_path
                    )
                )

            result = restore_app(
                resolved_path,
                replace=replace,
                dry_run=dry_run,
                verbose=verbose,
                allow_version_mismatch=allow_version_mismatch,
                skip_missing_tables=skip_missing_tables,
                skip_incompatible_tables=skip_incompatible_tables,
                skip_missing_columns=skip_missing_columns,
            )

            if dry_run:
                click.echo(
                    "Backup validation successful."
                )

                click.echo(
                    "App: {}".format(
                        result.get("app")
                    )
                )

                continue

            click.echo(
                "App restore completed successfully."
            )

        finally:
            frappe.destroy()