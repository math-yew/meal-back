const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { sequelize, Recipe, Ingredient, Unit, Modifier, RecipeIngredient } = require('../models');

const router = express.Router();

const saveIngredients = async (recipeId, ingredients, transaction) => {
    for (const item of ingredients) {
        const [ingredient] = await Ingredient.findOrCreate({
            where: { name: item.name },
            transaction
        });

        let unitId = null;
        if (item.unit) {
            const [unit] = await Unit.findOrCreate({
                where: { name: item.unit },
                transaction
            });
            unitId = unit.id;
        }

        let modifierId = null;
        if (item.modifier) {
            const [modifier] = await Modifier.findOrCreate({
                where: { name: item.modifier },
                transaction
            });
            modifierId = modifier.id;
        }

        await RecipeIngredient.create({
            recipe_id: recipeId,
            ingredient_id: ingredient.id,
            amount: item.amount,
            unit_id: unitId,
            modifier_id: modifierId
        }, { transaction });
    }
};

router.get('/', requireAuth, async (req, res) => {
    try {
        const recipes = await Recipe.findAll({
            where: { user_id: req.user.id }, // <--- The magic filter
            order: [['created_at', 'DESC']]
        });
        res.json(recipes);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/:id', requireAuth, async (req, res) => {
    try {
        const recipe = await Recipe.findOne({
            where: {
                id: req.params.id,
                user_id: req.user.id
            },
            include: [{
                model: RecipeIngredient,
                include: [Ingredient, Unit, Modifier]
            }]
        });
        if (!recipe) return res.status(404).json({ error: "Recipe not found" });
        res.json(recipe);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// CREATE NEW RECIPE
router.post('/', requireAuth, async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { title, instructions, prep_time_minutes, cooking_time_minutes, servings, servings_unit, ingredients } = req.body;

        const recipe = await Recipe.create({
            title,
            instructions,
            prep_time_minutes,
            cooking_time_minutes,
            servings,
            servings_unit,
            user_id: req.user.id
        }, { transaction: t });

        if (ingredients && ingredients.length > 0) {
            await saveIngredients(recipe.id, ingredients, t);
        }

        await t.commit();
        res.status(201).json(recipe);
    } catch (err) {
        await t.rollback();
        res.status(500).json({ error: err.message });
    }
});

// UPDATE RECIPE
router.put('/:id', requireAuth, async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { title, instructions, prep_time_minutes, cooking_time_minutes, servings, servings_unit, ingredients } = req.body;

        const recipe = await Recipe.findOne({
            where: { id: req.params.id, user_id: req.user.id }
        });

        if (!recipe) {
            await t.rollback();
            return res.status(404).json({ error: "Recipe not found or unauthorized" });
        }

        await recipe.update({ title, instructions, prep_time_minutes, cooking_time_minutes, servings, servings_unit }, { transaction: t });

        if (ingredients) {
            await RecipeIngredient.destroy({ where: { recipe_id: recipe.id }, transaction: t });

            await saveIngredients(recipe.id, ingredients, t);
        }

        await t.commit();
        res.json({ message: "Updated successfully" });
    } catch (err) {
        await t.rollback();
        res.status(500).json({ error: err.message });
    }
});

// DELETE RECIPE
router.delete('/:id', requireAuth, async (req, res) => {
    const t = await sequelize.transaction();
    try {
        // Find recipe AND ensure it belongs to the user before deleting
        const recipe = await Recipe.findOne({ 
            where: { id: req.params.id, user_id: req.user.id } 
        });

        if (!recipe) {
            await t.rollback();
            return res.status(404).json({ error: "Recipe not found or unauthorized" });
        }

        await RecipeIngredient.destroy({ where: { recipe_id: recipe.id }, transaction: t });
        await recipe.destroy({ transaction: t });

        await t.commit();
        res.json({ message: "Recipe deleted" });
    } catch (err) {
        await t.rollback();
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
