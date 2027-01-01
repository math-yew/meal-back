-- Adds grocery list sections. Only adds tables, so the current site keeps working.
-- Run sections 1 and 2 BEFORE deploying the new code.

USE `meal_planner`;

-- ---------------------------------------------------------------------------
-- Section 1: new tables
-- ---------------------------------------------------------------------------

-- Each user's own sections, in display order.
CREATE TABLE `grocery_sections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `name` varchar(50) NOT NULL,
  `position` int NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_gs_user` (`user_id`),
  CONSTRAINT `fk_gs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- The section each user chose for an ingredient. No row means Miscellaneous.
CREATE TABLE `ingredient_sections` (
  `user_id` int NOT NULL,
  `ingredient_id` int NOT NULL,
  `section_id` int NOT NULL,
  PRIMARY KEY (`user_id`,`ingredient_id`),
  KEY `fk_is_ingredient` (`ingredient_id`),
  KEY `fk_is_section` (`section_id`),
  CONSTRAINT `fk_is_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_is_ingredient` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_is_section` FOREIGN KEY (`section_id`) REFERENCES `grocery_sections` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- ---------------------------------------------------------------------------
-- Section 2: give existing users the starter sections
-- Skips users who already have any. Run it once more right after deploying, to
-- cover anyone who signed up in between. Don't run it later than that: it would
-- bring the starters back for a user who deleted all of their sections.
-- ---------------------------------------------------------------------------

INSERT INTO `grocery_sections` (`user_id`, `name`, `position`)
SELECT u.`id`, s.`name`, s.`position`
FROM `users` u
CROSS JOIN (
  SELECT 'Produce' AS `name`, 0 AS `position`
  UNION ALL SELECT 'Dairy', 1
  UNION ALL SELECT 'Meat & Seafood', 2
  UNION ALL SELECT 'Bakery', 3
  UNION ALL SELECT 'Canned Goods', 4
  UNION ALL SELECT 'Pasta, Rice & Grains', 5
  UNION ALL SELECT 'Baking & Spices', 6
  UNION ALL SELECT 'Condiments & Oils', 7
  UNION ALL SELECT 'Frozen', 8
  UNION ALL SELECT 'Beverages', 9
) s
WHERE NOT EXISTS (SELECT 1 FROM `grocery_sections` g WHERE g.`user_id` = u.`id`);

-- Check: no rows (every user has sections).
SELECT u.`id`, u.`username`
FROM `users` u LEFT JOIN `grocery_sections` g ON g.`user_id` = u.`id`
WHERE g.`id` IS NULL;

-- ---------------------------------------------------------------------------
-- To undo (deletes every saved section choice; put the old code back first):
--   DROP TABLE `ingredient_sections`;
--   DROP TABLE `grocery_sections`;
-- ---------------------------------------------------------------------------
