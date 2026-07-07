import frappe

def execute():
    frappe.logger().info("=== Starting Recipe Type Update Patch ===")

    # Step 1: Fetch all items with category and recipe
    items = frappe.get_all(
        "Items",
        fields=["category", "recipe"]
    )

    updated_count = 0

    # Step 2: Iterate through all items
    for item in items:
        category = (item.get("category") or "").strip()
        recipe_name = item.get("recipe")

        if not recipe_name or not category:
            continue  # skip incomplete data

        # Step 3: Check if recipe exists
        if frappe.db.exists("Recipes", recipe_name):
            # Step 4: Update type field with category value
            frappe.db.set_value("Recipes", recipe_name, "type", category)
            updated_count += 1
            frappe.logger().info(f"Updated Recipe: {recipe_name} → Type: {category}")

    frappe.db.commit()
    frappe.logger().info(f"=== Patch Completed: {updated_count} Recipes Updated ===")