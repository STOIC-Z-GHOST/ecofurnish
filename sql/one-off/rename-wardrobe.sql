-- ONE-OFF (not part of neon-setup.sql): changes data, not structure.
-- Rename "Wooden Harmony Wardrobe" to a normal, practical name.
-- Run this in the Neon SQL editor. Safe to run more than once.
--
-- 1. Look at the product first so you can check the new name is true for it
--    (how many doors, what wood, sliding or hinged):
SELECT id, name, category, price, description
FROM products
WHERE name = 'Wooden Harmony Wardrobe';

-- 2. Change the name on the next line if you prefer another one, for example
--    'Bole Sliding Wardrobe' (only if its doors really slide).
UPDATE products
SET name = '3-Door Reclaimed Pine Wardrobe',
    description = REPLACE(description, 'Wooden Harmony Wardrobe', '3-Door Reclaimed Pine Wardrobe'),
    updated_at = now()
WHERE name = 'Wooden Harmony Wardrobe';

-- 3. Check it worked (should show the new name). Past orders keep the name they
--    were placed under on purpose, so order history is not rewritten.
SELECT id, name FROM products WHERE name ILIKE '%wardrobe%';

-- 4. Optional: list any product descriptions that still contain a long dash
--    (an em dash or en dash) so you can reword them in Admin, Products.
--    The old seed text for the Recycled Coffee Table had one.
SELECT name FROM products WHERE description ~ E'[\u2013\u2014]';
