-- One-time cleanup of the meal_planner database (TiDB).
--
-- Before you start: export the database again if anything changed since the last
-- export, and don't edit recipes on the site while this runs.
--
-- Run ONE SECTION AT A TIME, in order, and stop if a statement fails or a check
-- does not match its comment. Table changes cannot be rolled back.

USE `meal_planner`;

-- MySQL Workbench blocks some of the deletes below unless this is off.
-- It only affects this connection.
SET SQL_SAFE_UPDATES = 0;


-- ---------------------------------------------------------------------------
-- Section 1: make recipes open again
-- The site reads modifiers.name, but the column was called "modifier".
-- ---------------------------------------------------------------------------

ALTER TABLE `modifiers` RENAME COLUMN `modifier` TO `name`;
ALTER TABLE `modifiers` RENAME INDEX `modifier_UNIQUE` TO `name`;

-- Check: runs without an error (no rows is fine).
SELECT `id`, `name` FROM `modifiers`;


-- ---------------------------------------------------------------------------
-- Section 2: delete recipes whose owner no longer exists
-- ---------------------------------------------------------------------------

-- Check: exactly 4 rows (60001, 90001, 120001, 120002), all with user_id 1.
SELECT r.`id`, r.`title`, r.`user_id`
FROM `recipes` r LEFT JOIN `users` u ON u.`id` = r.`user_id`
WHERE u.`id` IS NULL;

DELETE FROM `recipe_ingredients`
WHERE `recipe_id` IN (
  SELECT `id` FROM `recipes`
  WHERE `id` IN (60001, 90001, 120001, 120002)
    AND `user_id` = 1
    AND NOT EXISTS (SELECT 1 FROM `users` WHERE `users`.`id` = 1)
);

DELETE FROM `recipes`
WHERE `id` IN (60001, 90001, 120001, 120002)
  AND `user_id` = 1
  AND NOT EXISTS (SELECT 1 FROM `users` WHERE `users`.`id` = 1);

-- Check: 0.
SELECT COUNT(*) AS ownerless_recipes
FROM `recipes` r LEFT JOIN `users` u ON u.`id` = r.`user_id`
WHERE u.`id` IS NULL;


-- ---------------------------------------------------------------------------
-- Section 3: allow the same ingredient twice in one recipe
-- (for example butter, softened, and butter, melted)
-- The key was (recipe_id, ingredient_id). TiDB cannot replace that kind of key,
-- so this builds a new table, copies the rows and swaps the names.
-- ---------------------------------------------------------------------------

CREATE TABLE `recipe_ingredients_new` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` int NOT NULL,
  `ingredient_id` int NOT NULL,
  `amount` decimal(10,2) DEFAULT NULL,
  `unit_id` int DEFAULT NULL,
  `modifier_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_ri_recipe` (`recipe_id`),
  KEY `fk_ri_ingredient` (`ingredient_id`),
  KEY `fk_ri_unit` (`unit_id`),
  KEY `fk_ri_modifier` (`modifier_id`),
  CONSTRAINT `fk_ri_recipe` FOREIGN KEY (`recipe_id`) REFERENCES `recipes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ri_ingredient` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients` (`id`),
  CONSTRAINT `fk_ri_unit` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`),
  CONSTRAINT `fk_ri_modifier` FOREIGN KEY (`modifier_id`) REFERENCES `modifiers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

INSERT INTO `recipe_ingredients_new` (`recipe_id`, `ingredient_id`, `amount`, `unit_id`, `modifier_id`)
SELECT `recipe_id`, `ingredient_id`, `amount`, `unit_id`, `modifier_id`
FROM `recipe_ingredients`
ORDER BY `recipe_id`, `ingredient_id`;

-- Check: both numbers must be equal. Do not continue if they differ.
SELECT (SELECT COUNT(*) FROM `recipe_ingredients`)     AS old_rows,
       (SELECT COUNT(*) FROM `recipe_ingredients_new`) AS new_rows;

RENAME TABLE `recipe_ingredients` TO `recipe_ingredients_old`,
             `recipe_ingredients_new` TO `recipe_ingredients`;


-- ---------------------------------------------------------------------------
-- Section 4: delete ingredients and units that no recipe uses
-- ---------------------------------------------------------------------------

-- Check: these are the names that will be deleted.
SELECT 'ingredient' AS kind, `name` FROM `ingredients`
WHERE `id` NOT IN (SELECT `ingredient_id` FROM `recipe_ingredients`)
UNION ALL
SELECT 'unit', `name` FROM `units`
WHERE `id` NOT IN (SELECT `unit_id` FROM `recipe_ingredients` WHERE `unit_id` IS NOT NULL);

DELETE FROM `ingredients`
WHERE `id` NOT IN (SELECT `ingredient_id` FROM `recipe_ingredients`);

DELETE FROM `units`
WHERE `id` NOT IN (SELECT `unit_id` FROM `recipe_ingredients` WHERE `unit_id` IS NOT NULL);


-- ---------------------------------------------------------------------------
-- Section 5: CANNOT BE UNDONE. Delete the leftover tables.
-- First make sure every check above matched and you still have your export.
-- Don't skip the first line: until the old copy is gone, it stops recipes that
-- existed before this cleanup from being deleted on the site.
-- ---------------------------------------------------------------------------

DROP TABLE `recipe_ingredients_old`;

-- These two belong to the other website, which stops working if it still uses them.
DROP TABLE `MyForm`;
DROP TABLE `Users_hash_fancy`;

-- Check: exactly 8 tables: ingredients, meal_plan_recipes, meal_plans, modifiers,
-- recipe_ingredients, recipes, units, users.
SHOW TABLES;
