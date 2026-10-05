from __future__ import unicode_literals

import gzip
import json
import os
import re
import shutil
import tempfile
from contextlib import contextmanager
from collections import defaultdict, deque
from datetime import datetime

import frappe
from frappe.utils import get_table_name


FORMAT_VERSION = 2
INSERT_BATCH_SIZE = 500


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def _as_text(value):
    if isinstance(value, bytes):
        return value.decode("utf-8")
    return value


def sql_identifier(name):
    """Quote a MariaDB identifier."""
    return "`{}`".format(str(name).replace("`", "``"))


def sql_in(values):
    values = list(values)
    if not values:
        return "('')"
    return "({})".format(", ".join("%s" for _ in values))


_INSERT_HEADER_RE = re.compile(
    r"^INSERT\s+INTO\s+`((?:[^`]|``)+)`\s*\(([^)]*)\)\s*VALUES",
    re.IGNORECASE | re.DOTALL,
)


def _extract_insert_header(statement):
    """
    Return (table, [columns]) parsed from the start of a generated
    'INSERT INTO `table` (`c1`, `c2`) VALUES (...);' statement.
    Returns (None, None) if the statement doesn't match - this only
    happens for statements this module itself did not generate.
    """
    match = _INSERT_HEADER_RE.match(statement.strip())

    if not match:
        return None, None

    table = match.group(1).replace("``", "`")

    columns = [
        col.strip().strip("`").replace("``", "`")
        for col in match.group(2).split(",")
    ]

    return table, columns


# ---------------------------------------------------------------------------
# Backup scope discovery
# ---------------------------------------------------------------------------

def get_app_doctypes(app):
    """Return DocTypes owned by the app through Module Def.app_name."""
    modules = frappe.get_all(
        "Module Def",
        filters={"app_name": app},
        pluck="name",
    )

    if not modules:
        frappe.throw(
            "No Module Def records found for app '{}'. "
            "Make sure the app is installed on this site.".format(app)
        )

    return frappe.get_all(
        "DocType",
        filters={"module": ["in", modules]},
        fields=["name", "module", "istable", "issingle", "is_virtual"],
        order_by="name asc",
    )


def get_child_links(doctype):
    """Return child DocTypes referenced by Table/Table MultiSelect fields."""
    meta = frappe.get_meta(doctype, cached=False)
    children = []

    for field in meta.fields:
        if field.fieldtype in ("Table", "Table MultiSelect") and field.options:
            if field.options not in children:
                children.append(field.options)

    return children


def _is_app_owned_doctype(doctype, app):
    row = frappe.db.get_value(
        "DocType",
        doctype,
        ["module", "istable", "issingle", "is_virtual"],
    )

    if not row:
        return False

    module, istable, issingle, is_virtual = row

    if is_virtual:
        return False

    module_app = frappe.db.get_value("Module Def", module, "app_name")
    return module_app == app


def discover_backup_scope(app):
    """
    Build the recursive app -> child dependency scope.

    child_parenttypes maps a child DocType to the DocTypes whose rows own it.
    For an app-owned child without a discovered parent, None means dump all rows.
    """
    discovered = {}
    queue = deque()
    child_parenttypes = defaultdict(set)

    for row in get_app_doctypes(app):
        discovered[row.name] = row
        queue.append(row.name)

    processed = set()

    while queue:
        parent = queue.popleft()

        if parent in processed:
            continue

        processed.add(parent)

        parent_meta = frappe.get_meta(parent, cached=False)

        if getattr(parent_meta, "is_virtual", False):
            continue

        for child in get_child_links(parent):
            child_meta = frappe.get_meta(child, cached=False)

            if getattr(child_meta, "is_virtual", False):
                discovered.setdefault(
                    child,
                    frappe._dict(
                        name=child,
                        module=getattr(child_meta, "module", None),
                        istable=1 if getattr(child_meta, "istable", False) else 0,
                        issingle=1 if getattr(child_meta, "issingle", False) else 0,
                        is_virtual=1,
                        discovered_as_dependency=True,
                        app_owned=_is_app_owned_doctype(child, app),
                    ),
                )
                continue

            child_parenttypes[child].add(parent)

            if child not in discovered:
                discovered[child] = frappe._dict(
                    name=child,
                    module=getattr(child_meta, "module", None),
                    istable=1 if getattr(child_meta, "istable", False) else 0,
                    issingle=1 if getattr(child_meta, "issingle", False) else 0,
                    is_virtual=1 if getattr(child_meta, "is_virtual", False) else 0,
                    discovered_as_dependency=True,
                    app_owned=_is_app_owned_doctype(child, app),
                )

            if child not in processed:
                queue.append(child)

    normal = []
    child = []
    single = []
    virtual = []

    for row in sorted(discovered.values(), key=lambda value: value.name):
        meta = frappe.get_meta(row.name, cached=False)

        if getattr(meta, "is_virtual", False):
            virtual.append(row.name)
        elif getattr(meta, "issingle", False):
            single.append(row.name)
        elif getattr(meta, "istable", False):
            child.append(row.name)
        else:
            normal.append(row.name)

    child_parenttypes_json = {}

    for doctype in child:
        parents = sorted(child_parenttypes.get(doctype, set()))

        if parents:
            child_parenttypes_json[doctype] = parents
        elif _is_app_owned_doctype(doctype, app):
            child_parenttypes_json[doctype] = None
        else:
            child_parenttypes_json[doctype] = []

    return {
        "normal": normal,
        "child": child,
        "single": single,
        "virtual": virtual,
        "child_parenttypes": child_parenttypes_json,
    }


def make_manifest(app, site, scope):
    app_version = None

    try:
        hooks = frappe.get_module("{}.hooks".format(app))
        app_version = (
            getattr(hooks, "version", None)
            or getattr(hooks, "app_version", None)
            or getattr(hooks, "__version__", None)
        )
    except Exception:
        pass

    return {
        "format_version": FORMAT_VERSION,
        "app": app,
        "site": site,
        "generated_at": datetime.utcnow().replace(microsecond=0).isoformat() + "Z",
        "frappe_version": getattr(frappe, "__version__", None),
        "app_version": app_version,
        "database": getattr(frappe.conf, "db_type", None) or "mariadb",
        "normal_doctypes": scope["normal"],
        "child_doctypes": scope["child"],
        "single_doctypes": scope["single"],
        "virtual_doctypes": scope["virtual"],
        "child_parenttypes": scope["child_parenttypes"],
    }


# ---------------------------------------------------------------------------
# Streaming table dump
# ---------------------------------------------------------------------------

def _get_table_columns(table):
    columns = frappe.db.get_db_table_columns(table)

    if not columns:
        raise RuntimeError(
            "Table '{}' does not exist or has no columns.".format(table)
        )

    return list(columns)


def _mogrify(cursor, statement, values):
    """Use the exact active Frappe/PyMySQL connection to quote values."""
    result = cursor.mogrify(statement, tuple(values))
    return _as_text(result)


def _write_insert_batch(handle, table, columns, rows, cursor):
    if not rows:
        return 0

    column_sql = ", ".join(sql_identifier(column) for column in columns)
    placeholders = ", ".join("%s" for _ in columns)

    row_sql = [
        _mogrify(cursor, "({})".format(placeholders), row)
        for row in rows
    ]

    statement = "INSERT INTO {} ({}) VALUES {};\n".format(
        sql_identifier(table), column_sql, ", ".join(row_sql)
    )

    handle.write(statement.encode("utf-8"))

    return len(rows)


@contextmanager
def _frappe_unbuffered_cursor():
    """
    Use the existing Frappe DB connection with a PyMySQL SSCursor.

    Older Frappe v14 installations may not expose
    frappe.db.unbuffered_cursor(). In that case, use the already-open
    frappe.db._conn rather than creating a second database connection.
    """
    db = frappe.db
    helper = getattr(db, "unbuffered_cursor", None)

    if callable(helper):
        with helper():
            yield db._cursor
        return

    connection = getattr(db, "_conn", None)

    if connection is None:
        db.connect()
        connection = getattr(db, "_conn", None)

    if connection is None:
        raise RuntimeError("Frappe database connection is not available.")

    try:
        from pymysql.cursors import SSCursor
    except ImportError:
        raise RuntimeError("PyMySQL is required for streaming MariaDB app backups.")

    original_cursor = getattr(db, "_cursor", None)
    streaming_cursor = connection.cursor(SSCursor)
    db._cursor = streaming_cursor

    try:
        yield streaming_cursor
    finally:
        db._cursor = original_cursor
        try:
            streaming_cursor.close()
        except Exception:
            pass


def _stream_table(handle, table, where=None, values=None, verbose=False):
    columns = _get_table_columns(table)
    column_sql = ", ".join(sql_identifier(column) for column in columns)

    query = "SELECT {} FROM {}".format(column_sql, sql_identifier(table))

    if where:
        query += " WHERE " + where

    values = tuple(values or ())
    count = 0

    with _frappe_unbuffered_cursor() as cursor:
        cursor.execute(query, values)

        while True:
            rows = cursor.fetchmany(INSERT_BATCH_SIZE)

            if not rows:
                break

            count += _write_insert_batch(handle, table, columns, rows, cursor)

    if verbose:
        print("  + {} ({} rows)".format(table, count))

    return count


def _get_child_filter(manifest, doctype):
    mapping = manifest.get("child_parenttypes") or {}
    return mapping.get(doctype)


def _topological_doctypes(manifest):
    """Return parent DocTypes before child DocTypes."""
    normals = list(manifest.get("normal_doctypes", []))
    children = list(manifest.get("child_doctypes", []))

    nodes = normals + [x for x in children if x not in normals]
    edges = dict((node, set()) for node in nodes)
    indegree = dict((node, 0) for node in nodes)

    mapping = manifest.get("child_parenttypes") or {}

    for child, parents in mapping.items():
        if child not in edges or not parents:
            continue

        for parent in parents:
            if parent not in edges:
                continue

            if child not in edges[parent]:
                edges[parent].add(child)
                indegree[child] += 1

    queue = deque(node for node in nodes if indegree[node] == 0)
    ordered = []

    while queue:
        node = queue.popleft()
        ordered.append(node)

        for child in sorted(edges[node]):
            indegree[child] -= 1

            if indegree[child] == 0:
                queue.append(child)

    if len(ordered) != len(nodes):
        raise RuntimeError("Cyclic DocType dependency detected in backup manifest")

    return ordered


# ---------------------------------------------------------------------------
# Backup
# ---------------------------------------------------------------------------

def backup_app(app, output_path=None, compress=True, verbose=False):
    """
    Create a SQL backup for database data owned by a Frappe app.

    No mysql/mariadb CLI is used. All reads are performed using the
    existing Frappe DB connection.
    """
    if app not in frappe.get_installed_apps():
        frappe.throw(
            "App '{}' is not installed on site '{}'".format(app, frappe.local.site)
        )

    db_type = (getattr(frappe.conf, "db_type", None) or "mariadb").lower()

    if db_type not in ("mariadb", "mysql"):
        frappe.throw(
            "backup-appp currently supports MariaDB/MySQL only; "
            "site database is '{}'".format(getattr(frappe.conf, "db_type", None))
        )

    scope = discover_backup_scope(app)
    manifest = make_manifest(app, frappe.local.site, scope)

    backup_dir = frappe.get_site_path("private", "backups")

    if not output_path:
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        suffix = ".sql.gz" if compress else ".sql"
        output_path = os.path.join(backup_dir, "{}-{}{}".format(app, stamp, suffix))
    else:
        output_path = os.path.abspath(output_path)
        parent = os.path.dirname(output_path)

        if parent and not os.path.exists(parent):
            os.makedirs(parent)

    raw_sql_path = output_path
    temp_raw = None

    if compress:
        fd, temp_raw = tempfile.mkstemp(prefix="frappe-app-backup-", suffix=".sql")
        os.close(fd)
        raw_sql_path = temp_raw

    try:
        with open(raw_sql_path, "wb") as handle:
            header = "-- APP_BACKUP_MANIFEST {}\n".format(
                json.dumps({"manifest": manifest}, ensure_ascii=False, separators=(",", ":"))
            )

            handle.write(b"-- Frappe App Backup\n")
            handle.write(header.encode("utf-8"))
            handle.write("-- Format-Version: {}\n".format(FORMAT_VERSION).encode("utf-8"))
            handle.write(b"SET NAMES utf8mb4;\n")
            handle.write(b"SET FOREIGN_KEY_CHECKS=0;\n\n")

            for doctype in _topological_doctypes(manifest):
                table = get_table_name(doctype)

                if doctype in scope["normal"]:
                    _stream_table(handle, table, verbose=verbose)
                    continue

                if doctype in scope["child"]:
                    parenttypes = _get_child_filter(manifest, doctype)

                    if parenttypes == []:
                        continue

                    if parenttypes is None:
                        _stream_table(handle, table, verbose=verbose)
                    else:
                        placeholders = ", ".join("%s" for _ in parenttypes)
                        where = "{} IN ({})".format(sql_identifier("parenttype"), placeholders)
                        _stream_table(handle, table, where=where, values=parenttypes, verbose=verbose)

            if scope["single"]:
                placeholders = ", ".join("%s" for _ in scope["single"])
                where = "{} IN ({})".format(sql_identifier("doctype"), placeholders)
                _stream_table(handle, "tabSingles", where=where, values=scope["single"], verbose=verbose)

            if scope["virtual"]:
                handle.write(b"\n-- Virtual DocTypes were intentionally not dumped:\n")

                for doctype in scope["virtual"]:
                    handle.write("--   {}\n".format(doctype).encode("utf-8"))

            handle.write(b"\nSET FOREIGN_KEY_CHECKS=1;\n")

        if compress:
            with open(raw_sql_path, "rb") as source, gzip.open(output_path, "wb") as target:
                shutil.copyfileobj(source, target, length=1024 * 1024)

        return {"path": output_path, "manifest": manifest, "scope": scope}

    finally:
        if temp_raw and os.path.exists(temp_raw):
            os.unlink(temp_raw)


# ---------------------------------------------------------------------------
# Manifest reading / validation
# ---------------------------------------------------------------------------

def _open_backup(path, mode="rb"):
    if path.endswith(".gz"):
        return gzip.open(path, mode)
    return open(path, mode)


def read_manifest(path):
    with _open_backup(path, "rb") as handle:
        for _ in range(100):
            line = handle.readline()

            if not line:
                break

            line = line.decode("utf-8", "replace").strip()
            prefix = "-- APP_BACKUP_MANIFEST "

            if line.startswith(prefix):
                payload = line[len(prefix):]
                return json.loads(payload)["manifest"]

    raise RuntimeError("Not a valid Frappe App Backup: manifest not found")


def _version_major(version):
    if not version:
        return None

    try:
        return int(str(version).split(".", 1)[0])
    except Exception:
        return None


def validate_manifest(manifest, site, allow_version_mismatch=False, skip_missing_tables=False):
    if manifest.get("format_version") != FORMAT_VERSION:
        raise RuntimeError(
            "Unsupported backup format version: {}".format(manifest.get("format_version"))
        )

    app = manifest.get("app")

    if not app:
        raise RuntimeError("Backup manifest does not contain an app name")

    installed = frappe.get_installed_apps()

    if app not in installed:
        raise RuntimeError(
            "App '{}' is not installed on site '{}'. "
            "Install the app and run migrate first.".format(app, site)
        )

    backup_db = (manifest.get("database") or "mariadb").lower()
    current_db = (getattr(frappe.conf, "db_type", None) or "mariadb").lower()

    if backup_db not in ("mariadb", "mysql") or current_db not in ("mariadb", "mysql"):
        raise RuntimeError(
            "This backup format currently supports MariaDB/MySQL only. "
            "Backup DB='{}', target DB='{}'".format(backup_db, current_db)
        )

    backup_major = _version_major(manifest.get("frappe_version"))
    current_major = _version_major(getattr(frappe, "__version__", None))

    if backup_major and current_major and backup_major != current_major:
        message = "Frappe major version mismatch: backup={}, target={}.".format(
            backup_major, current_major
        )

        if not allow_version_mismatch:
            raise RuntimeError(
                message
                + " Restore into the same Frappe major version, or pass "
                "--allow-version-mismatch once you've verified the app's "
                "schema is unchanged across versions."
            )

        print("WARNING: {} Proceeding anyway (allow_version_mismatch=True).".format(message))

    existing_tables = set(frappe.db.get_tables(cached=False))
    missing = []

    for doctype in manifest.get("normal_doctypes", []):
        table = get_table_name(doctype)

        if table not in existing_tables:
            missing.append((doctype, table))

    for doctype in manifest.get("child_doctypes", []):
        table = get_table_name(doctype)

        if table not in existing_tables:
            missing.append((doctype, table))

    if manifest.get("single_doctypes") and "tabSingles" not in existing_tables:
        missing.append(("tabSingles", "tabSingles"))

    if missing:
        formatted = ", ".join("{} -> {}".format(doctype, table) for doctype, table in missing)

        if not skip_missing_tables:
            raise RuntimeError(
                "Target site is missing backup tables: {}. "
                "Run bench --site {} migrate first, or pass "
                "--skip-missing-tables to skip restoring these DocTypes.".format(formatted, site)
            )

        print(
            "WARNING: Target site is missing backup tables: {}. "
            "Skipping these DocTypes (skip_missing_tables=True).".format(formatted)
        )

    return set(table for _, table in missing)


# ---------------------------------------------------------------------------
# Column compatibility preflight
# ---------------------------------------------------------------------------

def _scan_dump_table_columns(path, wanted_tables):
    """
    Single pass over a generated app backup, returning
    {table: [columns]} for the first INSERT statement seen for
    each table in wanted_tables. Stops early once every wanted
    table has been found (a table with zero rows never appears
    and is simply absent from the result - that's fine, there's
    nothing to insert into it either way).
    """
    wanted_tables = set(wanted_tables)
    found = {}

    if not wanted_tables:
        return found

    with _open_backup(path, "rb") as handle:
        for statement in _iter_sql_statements(handle):
            if statement.startswith("--") or "APP_BACKUP_MANIFEST" in statement:
                continue

            if not statement.upper().startswith("INSERT INTO "):
                continue

            table, columns = _extract_insert_header(statement)

            if not table or table in found:
                continue

            if table in wanted_tables:
                found[table] = columns

                if len(found) == len(wanted_tables):
                    break

    return found

def _find_values_position(statement):
    """Find the VALUES keyword outside SQL quoted sections."""
    in_single = False
    in_double = False
    in_backtick = False
    escaped = False

    upper = statement.upper()

    for i, char in enumerate(statement):
        if escaped:
            escaped = False
            continue

        if char == "\\" and (in_single or in_double):
            escaped = True
            continue

        if char == "'" and not in_double and not in_backtick:
            in_single = not in_single
            continue

        if char == '"' and not in_single and not in_backtick:
            in_double = not in_double
            continue

        if char == "`" and not in_single and not in_double:
            in_backtick = not in_backtick
            continue

        if (
            not in_single
            and not in_double
            and not in_backtick
            and upper.startswith("VALUES", i)
        ):
            before = statement[i - 1] if i > 0 else " "
            after = (
                statement[i + 6]
                if i + 6 < len(statement)
                else " "
            )

            if not (
                before.isalnum()
                or before == "_"
            ) and not (
                after.isalnum()
                or after == "_"
            ):
                return i

    return -1


def _split_top_level(text):
    """Split comma-separated SQL expressions safely."""
    result = []
    current = []

    depth = 0
    in_single = False
    in_double = False
    in_backtick = False
    escaped = False

    for char in text:
        if escaped:
            current.append(char)
            escaped = False
            continue

        if char == "\\" and (in_single or in_double):
            current.append(char)
            escaped = True
            continue

        if char == "'" and not in_double and not in_backtick:
            in_single = not in_single
            current.append(char)
            continue

        if char == '"' and not in_single and not in_backtick:
            in_double = not in_double
            current.append(char)
            continue

        if char == "`" and not in_single and not in_double:
            in_backtick = not in_backtick
            current.append(char)
            continue

        if (
            not in_single
            and not in_double
            and not in_backtick
        ):
            if char == "(":
                depth += 1

            elif char == ")":
                depth -= 1

            elif char == "," and depth == 0:
                result.append(
                    "".join(current).strip()
                )
                current = []
                continue

        current.append(char)

    result.append(
        "".join(current).strip()
    )

    return result


def _extract_value_rows(statement):
    """Extract raw value expressions from a generated multi-row INSERT."""
    values_pos = _find_values_position(
        statement
    )

    if values_pos < 0:
        return []

    values = statement[
        values_pos + len("VALUES"):
    :].strip()

    if values.endswith(";"):
        values = values[:-1].rstrip()

    rows = []

    depth = 0
    row_start = None

    in_single = False
    in_double = False
    in_backtick = False
    escaped = False

    for i, char in enumerate(values):
        if escaped:
            escaped = False
            continue

        if char == "\\" and (
            in_single or in_double
        ):
            escaped = True
            continue

        if char == "'" and not in_double and not in_backtick:
            in_single = not in_single
            continue

        if char == '"' and not in_single and not in_backtick:
            in_double = not in_double
            continue

        if char == "`" and not in_single and not in_double:
            in_backtick = not in_backtick
            continue

        if (
            not in_single
            and not in_double
            and not in_backtick
        ):
            if char == "(":
                if depth == 0:
                    row_start = i + 1

                depth += 1

            elif char == ")":
                depth -= 1

                if (
                    depth == 0
                    and row_start is not None
                ):
                    rows.append(
                        _split_top_level(
                            values[row_start:i]
                        )
                    )

                    row_start = None

    return rows


def _rewrite_insert_statement(
    statement,
    missing_columns,
):
    """
    Remove only columns missing from the destination table.

    Example:

        INSERT INTO `tabInvoice`
        (`name`, `old_field`, `amount`)
        VALUES ('INV-1', 'old', 100);

    becomes:

        INSERT INTO `tabInvoice`
        (`name`, `amount`)
        VALUES ('INV-1', 100);
    """
    table, columns = _extract_insert_header(
        statement
    )

    if (
        not table
        or not columns
        or not missing_columns
    ):
        return statement

    missing_columns = set(
        missing_columns
    )

    keep_indexes = [
        index
        for index, column in enumerate(columns)
        if column not in missing_columns
    ]

    if len(keep_indexes) == len(columns):
        return statement

    if not keep_indexes:
        return None

    rows = _extract_value_rows(
        statement
    )

    if not rows:
        raise RuntimeError(
            "Unable to parse INSERT values "
            "for table '{}'.".format(table)
        )

    expected = len(columns)
    rewritten_rows = []

    for row in rows:
        if len(row) != expected:
            raise RuntimeError(
                "Column/value count mismatch while "
                "restoring '{}': backup has {} columns "
                "but INSERT row has {} values.".format(
                    table,
                    expected,
                    len(row),
                )
            )

        rewritten_rows.append(
            "({})".format(
                ", ".join(
                    row[index]
                    for index in keep_indexes
                )
            )
        )

    new_columns = ", ".join(
        sql_identifier(
            columns[index]
        )
        for index in keep_indexes
    )

    return (
        "INSERT INTO {} ({}) VALUES {};".format(
            sql_identifier(table),
            new_columns,
            ", ".join(rewritten_rows),
        )
    )


def check_column_compatibility(path, manifest, missing_tables=None):
    """
    Compare the columns embedded in the dump against the live
    destination table columns, for every table this restore would
    actually touch. Returns {table: [missing_columns]} for tables
    where the dump has a column the destination table lacks.

    Columns the destination has gained since the backup are never
    flagged - only columns the restore needs that the target can't
    accept block the restore.
    """
    missing_tables = missing_tables or set()
    candidate_tables = []

    for doctype in manifest.get("normal_doctypes", []) + manifest.get("child_doctypes", []):
        table = get_table_name(doctype)

        if table not in missing_tables:
            candidate_tables.append(table)

    dump_columns = _scan_dump_table_columns(path, candidate_tables)
    problems = {}

    for table, columns in dump_columns.items():
        try:
            target_columns = set(_get_table_columns(table))
        except RuntimeError:
            continue

        missing_on_target = [c for c in columns if c not in target_columns]

        if missing_on_target:
            problems[table] = missing_on_target

    return problems


# ---------------------------------------------------------------------------
# Restore
# ---------------------------------------------------------------------------

def _build_replace_statements(manifest, missing_tables=None):
    missing_tables = missing_tables or set()
    statements = []

    for doctype in reversed(_topological_doctypes(manifest)):
        if doctype not in manifest.get("child_doctypes", []):
            continue

        table = get_table_name(doctype)

        if table in missing_tables:
            continue

        parenttypes = _get_child_filter(manifest, doctype)

        if parenttypes is None:
            statements.append("DELETE FROM {};".format(sql_identifier(table)))
        elif parenttypes:
            placeholders = ", ".join("%s" for _ in parenttypes)
            query = "DELETE FROM {} WHERE {} IN ({});".format(
                sql_identifier(table), sql_identifier("parenttype"), placeholders
            )
            statements.append((query, tuple(parenttypes)))

    for doctype in manifest.get("normal_doctypes", []):
        table = get_table_name(doctype)

        if table in missing_tables:
            continue

        statements.append("DELETE FROM {};".format(sql_identifier(table)))

    singles = manifest.get("single_doctypes", [])

    if singles and "tabSingles" not in missing_tables:
        placeholders = ", ".join("%s" for _ in singles)
        statements.append(
            (
                "DELETE FROM {} WHERE {} IN ({});".format(
                    sql_identifier("tabSingles"), sql_identifier("doctype"), placeholders
                ),
                tuple(singles),
            )
        )

    return statements


def _iter_sql_statements(handle):
    """Stream semicolon-terminated SQL statements safely from our generated SQL format."""
    buffer = []
    in_single = False
    in_double = False
    in_backtick = False
    escaped = False
    line_comment = False

    while True:
        chunk = handle.read(64 * 1024)

        if not chunk:
            break

        if isinstance(chunk, bytes):
            chunk = chunk.decode("utf-8", "replace")

        for char in chunk:
            if line_comment:
                if char == "\n":
                    line_comment = False
                continue

            if not in_single and not in_double and not in_backtick:
                if char == "#":
                    line_comment = True
                    continue

                if char == "-" and buffer and buffer[-1] == "-":
                    buffer.pop()
                    line_comment = True
                    continue

            buffer.append(char)

            if escaped:
                escaped = False
                continue

            if char == "\\" and (in_single or in_double):
                escaped = True
                continue

            if char == "'" and not in_double and not in_backtick:
                in_single = not in_single
            elif char == '"' and not in_single and not in_backtick:
                in_double = not in_double
            elif char == "`" and not in_single and not in_double:
                in_backtick = not in_backtick
            elif char == ";" and not in_single and not in_double and not in_backtick:
                statement = "".join(buffer).strip()
                buffer = []

                if statement:
                    yield statement

    statement = "".join(buffer).strip()

    if statement:
        yield statement


def restore_app(
    path,
    replace=False,
    dry_run=False,
    verbose=False,
    allow_version_mismatch=False,
    skip_missing_tables=False,
    skip_incompatible_tables=False,
    skip_missing_columns=False,
):
    """Restore a Frappe App SQL backup using the active Frappe DB connection."""
    path = os.path.abspath(path)

    if not os.path.isfile(path):
        raise RuntimeError(
            "Backup file does not exist: {}".format(
                path
            )
        )

    manifest = read_manifest(path)

    missing_tables = validate_manifest(
        manifest,
        getattr(
            frappe.local,
            "site",
            None,
        ),
        allow_version_mismatch=allow_version_mismatch,
        skip_missing_tables=skip_missing_tables,
    )

    column_problems = check_column_compatibility(
        path,
        manifest,
        missing_tables=missing_tables,
    )

    skipped_columns = {}

    if column_problems:
        formatted = "; ".join(
            "{} (missing columns: {})".format(
                table,
                ", ".join(columns),
            )
            for table, columns
            in sorted(
                column_problems.items()
            )
        )

        if skip_missing_columns:
            skipped_columns = column_problems

            print(
                "WARNING: Skipping columns missing "
                "on destination:"
            )

            for table, columns in sorted(
                skipped_columns.items()
            ):
                print(
                    "  {}: {}".format(
                        table,
                        ", ".join(columns),
                    )
                )

        elif skip_incompatible_tables:
            print(
                "WARNING: Skipping tables with "
                "incompatible columns: {}".format(
                    formatted
                )
            )

            missing_tables = (
                missing_tables
                | set(
                    column_problems.keys()
                )
            )

        else:
            raise RuntimeError(
                "Destination tables are missing columns "
                "present in the backup and the restore "
                "would fail mid-way: {}. Add the missing "
                "columns (e.g. via bench migrate), pass "
                "--skip-missing-columns to skip only "
                "those columns, or pass "
                "--skip-incompatible-tables to skip "
                "the entire DocTypes.".format(
                    formatted
                )
            )

    if verbose:
        print(
            "App: {}".format(
                manifest.get("app")
            )
        )

        print(
            "Normal DocTypes: {}".format(
                len(
                    manifest.get(
                        "normal_doctypes",
                        [],
                    )
                )
            )
        )

        print(
            "Child DocTypes: {}".format(
                len(
                    manifest.get(
                        "child_doctypes",
                        [],
                    )
                )
            )
        )

        print(
            "Single DocTypes: {}".format(
                len(
                    manifest.get(
                        "single_doctypes",
                        [],
                    )
                )
            )
        )

        print(
            "Virtual DocTypes: {}".format(
                len(
                    manifest.get(
                        "virtual_doctypes",
                        [],
                    )
                )
            )
        )

        if missing_tables:
            print(
                "Skipping tables: {}".format(
                    ", ".join(
                        sorted(
                            missing_tables
                        )
                    )
                ))

    if dry_run:
        return manifest

    previous_foreign_key_checks = (
        frappe.db.sql(
            "SELECT @@FOREIGN_KEY_CHECKS",
            as_list=True,
        )[0][0]
    )

    try:
        if replace:
            replacements = (
                _build_replace_statements(
                    manifest,
                    missing_tables=missing_tables,
                )
            )

            for statement in replacements:
                if isinstance(
                    statement,
                    tuple,
                ):
                    frappe.db.sql(
                        statement[0],
                        statement[1],
                    )
                else:
                    frappe.db.sql(
                        statement
                    )

        frappe.db.sql(
            "SET FOREIGN_KEY_CHECKS=0"
        )

        with _open_backup(
            path,
            "rb",
        ) as handle:

            for statement in _iter_sql_statements(
                handle
            ):
                upper = statement.upper()

                if statement.startswith(
                    "--"
                ):
                    continue

                if (
                    "APP_BACKUP_MANIFEST"
                    in statement
                ):
                    continue

                if upper.startswith(
                    "SET NAMES "
                ):
                    frappe.db.sql(
                        statement
                    )
                    continue

                if upper.startswith(
                    "SET FOREIGN_KEY_CHECKS="
                ):
                    continue

                if not upper.startswith(
                    "INSERT INTO "
                ):
                    raise RuntimeError(
                        "Unsupported SQL statement "
                        "in app backup: {}".format(
                            statement[:120]
                        )
                    )

                table, columns = (
                    _extract_insert_header(
                        statement
                    )
                )

                # Skip completely missing tables.
                if (
                    missing_tables
                    and table
                    and table in missing_tables
                ):
                    continue

                # Remove only missing columns.
                if (
                    table
                    and table in skipped_columns
                ):
                    statement = (
                        _rewrite_insert_statement(
                            statement,
                            skipped_columns[
                                table
                            ],
                        )
                    )

                    # All columns were missing.
                    if statement is None:
                        continue

                try:
                    frappe.db.sql(
                        statement
                    )

                except Exception as exc:
                    raise RuntimeError(
                        "Restore failed while inserting "
                        "into '{}' (columns: {}): {}".format(
                            table or "<unknown table>",
                            (
                                ", ".join(columns)
                                if columns
                                else "<unknown>"
                            ),
                            exc,
                        )
                    )

        frappe.db.commit()

    except Exception:
        frappe.db.rollback()
        raise

    finally:
        try:
            frappe.db.sql(
                "SET FOREIGN_KEY_CHECKS=%s"
                % int(
                    bool(
                        previous_foreign_key_checks
                    )
                )
            )
        except Exception:
            pass

    return manifest