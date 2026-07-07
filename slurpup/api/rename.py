import frappe

def rename_invoices():
    doctype = "Invoice"   # change this
    start_from = "INV008551"
    prefix = "INV"
    fy = "26-27"   # change if needed
    digits = 4

    base_prefix = f"{prefix}/{fy}/"

    # -----------------------------
    # 1. Fetch records >= start_from
    # -----------------------------
    records = frappe.db.sql(f"""
        SELECT name
        FROM `tab{doctype}`
        WHERE name >= %s
        ORDER BY name ASC
    """, (start_from,), as_dict=True)

    counter = 1

    for row in records:
        old_name = row["name"]
        new_name = f"{base_prefix}{str(counter).zfill(digits)}"

        try:
            frappe.rename_doc(
                doctype,
                old_name,
                new_name,
                force=True,
                merge=False
            )
            print(f"{old_name} → {new_name}")
            counter += 1

        except Exception as e:
            print(f"❌ Failed: {old_name} → {str(e)}")

    frappe.db.commit()
    print("✅ Renaming Completed")


def remap_invoice_numbers():
    doctype = "CustomerOrders"
    fieldname = "invoiceno"

    mapping = {
        "INV008551": "INV/26-27/0001",
        "INV008552": "INV/26-27/0002",
        "INV008553": "INV/26-27/0003",
        "INV008554": "INV/26-27/0004",
        "INV008555": "INV/26-27/0005",
        "INV008556": "INV/26-27/0006",
        "INV008557": "INV/26-27/0007",
        "INV008558": "INV/26-27/0008",
        "INV008559": "INV/26-27/0009",
        "INV008560": "INV/26-27/0010",
        "INV008561": "INV/26-27/0011",
        "INV008562": "INV/26-27/0012",
        "INV008563": "INV/26-27/0013",
        "INV008564": "INV/26-27/0014",
        "INV008565": "INV/26-27/0015",
        "INV008566": "INV/26-27/0016",
        "INV008567": "INV/26-27/0017",
        "INV008568": "INV/26-27/0018",
        "INV008569": "INV/26-27/0019",
        "INV008570": "INV/26-27/0020",
        "INV008571": "INV/26-27/0021",
        "INV008572": "INV/26-27/0022",
        "INV008573": "INV/26-27/0023",
        "INV008574": "INV/26-27/0024",
        "INV008575": "INV/26-27/0025",
        "INV008576": "INV/26-27/0026",
        "INV008577": "INV/26-27/0027",
        "INV008578": "INV/26-27/0028",
        "INV008579": "INV/26-27/0029",
        "INV008580": "INV/26-27/0030",
        "INV008581": "INV/26-27/0031",
        "INV008582": "INV/26-27/0032",
        "INV008583": "INV/26-27/0033",
        "INV008584": "INV/26-27/0034",
        "INV008585": "INV/26-27/0035",
        "INV008586": "INV/26-27/0036",
        "INV008587": "INV/26-27/0037",
        "INV008588": "INV/26-27/0038",
        "INV008589": "INV/26-27/0039",
        "INV008590": "INV/26-27/0040",
        "INV008591": "INV/26-27/0041",
        "INV008592": "INV/26-27/0042",
        "INV008593": "INV/26-27/0043",
        "INV008594": "INV/26-27/0044",
        "INV008595": "INV/26-27/0045",
        "INV008596": "INV/26-27/0046",
        "INV008597": "INV/26-27/0047",
        "INV008598": "INV/26-27/0048",
        "INV008599": "INV/26-27/0049",
        "INV008600": "INV/26-27/0050",
        "INV008601": "INV/26-27/0051",
        "INV008602": "INV/26-27/0052",
        "INV008603": "INV/26-27/0053",
        "INV008604": "INV/26-27/0054",
        "INV008605": "INV/26-27/0055",
        "INV008606": "INV/26-27/0056",
        "INV008607": "INV/26-27/0057",
        "INV008608": "INV/26-27/0058",
        "INV008609": "INV/26-27/0059",
        "INV008610": "INV/26-27/0060",
        "INV008611": "INV/26-27/0061",
        "INV008612": "INV/26-27/0062",
        "INV008613": "INV/26-27/0063",
        "INV008614": "INV/26-27/0064",
        "INV008615": "INV/26-27/0065",
        "INV008616": "INV/26-27/0066",
        "INV008617": "INV/26-27/0067",
        "INV008618": "INV/26-27/0068",
        "INV008619": "INV/26-27/0069",
        "INV008620": "INV/26-27/0070",
        "INV008621": "INV/26-27/0071",
        "INV008622": "INV/26-27/0072",
        "INV008623": "INV/26-27/0073",
        "INV008624": "INV/26-27/0074",
        "INV008625": "INV/26-27/0075",
        "INV008626": "INV/26-27/0076",
        "INV008627": "INV/26-27/0077",
        "INV008628": "INV/26-27/0078",
        "INV008629": "INV/26-27/0079",
        "INV008630": "INV/26-27/0080",
        "INV008631": "INV/26-27/0081",
        "INV008632": "INV/26-27/0082",
        "INV008633": "INV/26-27/0083",
        "INV008634": "INV/26-27/0084",
        "INV008635": "INV/26-27/0085",
        "INV008636": "INV/26-27/0086",
        "INV008637": "INV/26-27/0087",
        "INV008638": "INV/26-27/0088",
        "INV008639": "INV/26-27/0089",
        "INV008640": "INV/26-27/0090",
        "INV008641": "INV/26-27/0091",
        "INV008642": "INV/26-27/0092",
    }

    total_updated = 0

    for old_inv, new_inv in mapping.items():

        records = frappe.get_all(
            doctype,
            filters={fieldname: old_inv},
            pluck="name"
        )

        if not records:
            print(f"⏭️ Skipped: {old_inv} (no records)")
            continue

        for docname in records:
            try:
                doc = frappe.get_doc(doctype, docname)
                doc.set(fieldname, new_inv)
                doc.save(ignore_permissions=True, ignore_version=True)

                print(f"✅ {docname}: {old_inv} → {new_inv}")
                total_updated += 1

            except Exception as e:
                print(f"❌ Failed {docname}: {str(e)}")

    frappe.db.commit()

    print(f"\n🎯 Total Records Updated: {total_updated}")