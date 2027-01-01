const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { Recipe, Ingredient, Unit, RecipeIngredient, MealPlan, IngredientSection } = require('../models');
const { toExactAmount } = require('../../shared/recipe-parser/index.mjs');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
    try {
        const plans = await MealPlan.findAll({
            where: { user_id: req.user.id },
            include: [Recipe],
            order: [['created_at', 'DESC']]
        });
        res.json(plans);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Drops ids of recipes the user doesn't own, so a grocery list can't expose them
const findOwnRecipes = (ids, userId) => Recipe.findAll({ where: { id: ids, user_id: userId } });

// Create a new Meal Plan
router.post('/', requireAuth, async (req, res) => {
    try {
        const { name, recipe_ids } = req.body;
        const plan = await MealPlan.create({ name, user_id: req.user.id });
        
        // Sequelize makes it easy to bulk-insert junction table rows
        if (recipe_ids && recipe_ids.length > 0) {
            await plan.addRecipes(await findOwnRecipes(recipe_ids, req.user.id)); 
        }
        res.status(201).json(plan);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GENERATE GROCERY LIST API
router.get('/:id/grocery-list', requireAuth, async (req, res) => {
    try {
        const plan = await MealPlan.findOne({
            where: { id: req.params.id, user_id: req.user.id },
            include: [{
                model: Recipe,
                include: [{
                    model: RecipeIngredient,
                    include: [Ingredient, Unit]
                }]
            }]
        });

        if (!plan) return res.status(404).json({ error: "Meal plan not found" });

        const groceryList = {};

        // Loop through all recipes -> ingredients -> units to aggregate amounts
        plan.Recipes.forEach(recipe => {
            recipe.RecipeIngredients.forEach(ri => {
                const ingName = ri.Ingredient.name;
                const unitName = ri.Unit ? ri.Unit.name : '';
                const amount = toExactAmount(ri.amount); // 0.33 counts as 1/3
                
                // Group by ingredient AND unit so "cups" don't mix with "tablespoons"
                const key = `${ingName}_${unitName}`;
                
                if (!groceryList[key]) {
                    groceryList[key] = { ingredient_id: ri.ingredient_id, name: ingName, amount: 0, unit: unitName };
                }
                groceryList[key].amount += amount;
            });
        });

        const items = Object.values(groceryList);
        const choices = await IngredientSection.findAll({
            where: { user_id: req.user.id, ingredient_id: items.map(item => item.ingredient_id) }
        });
        const sections = new Map(choices.map(choice => [choice.ingredient_id, choice.section_id]));

        res.json(items.map(item => ({
            ...item,
            amount: Math.round(item.amount * 100) / 100,
            section_id: sections.get(item.ingredient_id) ?? null
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// UPDATE a Meal Plan
router.put('/:id', requireAuth, async (req, res) => {
    try {
        const plan = await MealPlan.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!plan) return res.status(404).json({ error: "Meal plan not found" });

        const { name, recipe_ids } = req.body;
        await plan.update({ name });

        // Sequelize's setRecipes automatically removes old links and adds the new ones!
        if (recipe_ids) {
            await plan.setRecipes(await findOwnRecipes(recipe_ids, req.user.id)); 
        }
        res.json(plan);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE a Meal Plan
router.delete('/:id', requireAuth, async (req, res) => {
    try {
        const plan = await MealPlan.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!plan) return res.status(404).json({ error: "Meal plan not found" });

        await plan.destroy(); 
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
