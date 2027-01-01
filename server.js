require('dotenv').config();
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const { Sequelize, DataTypes } = require('sequelize');

const setupAuth = require('./auth'); 
const { toExactAmount } = require('./recipe-parser');
const port = process.env.PORT || 8080;
const app = express();
const path = require('path');

app.use(cors({
    origin: ['http://127.0.0.1:3000','http://localhost:3000'],
    credentials: true
}));
app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET || 'fallback-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, httpOnly: true, maxAge: 1000 * 60 * 60 * 24 }
}));

// 1. Setup Sequelize Connection to TiDB (tests use a throwaway in-memory database instead)
const sequelize = process.env.NODE_ENV === 'test'
  ? new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false })
  : new Sequelize(
  process.env.TIDB_DB_NAME || 'test',
  process.env.TIDB_USER,
  process.env.TIDB_PASSWORD,
  {
    host: process.env.TIDB_HOST,
    port: 4000,
    dialect: 'mysql',
    dialectOptions: {
      ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true 
      }
    }
  }
);

const User = sequelize.define('User', {
    username: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, unique: true, allowNull: false },
    password: { type: DataTypes.STRING, allowNull: false }
}, { tableName: 'users', timestamps: false });

// Recipe Model
const Recipe = sequelize.define('Recipe', {
  title: { type: DataTypes.STRING, allowNull: false },
  instructions: DataTypes.TEXT,
  prep_time_minutes: DataTypes.INTEGER,
  cooking_time_minutes: DataTypes.INTEGER,
  servings: DataTypes.INTEGER,
  servings_unit: DataTypes.STRING
}, { tableName: 'recipes', underscored: true, timestamps: false });

// Ingredient Model
const Ingredient = sequelize.define('Ingredient', {
  name: { type: DataTypes.STRING, unique: true, allowNull: false }
}, { tableName: 'ingredients', timestamps: false });

// Unit Model (NEW)
const Unit = sequelize.define('Unit', {
  name: { type: DataTypes.STRING, unique: true, allowNull: false }
}, { tableName: 'units', timestamps: false });

// Modifier Model (NEW)
const Modifier = sequelize.define('Modifier', {
  name: { type: DataTypes.STRING, unique: true, allowNull: false }
}, { tableName: 'modifiers', timestamps: false });

// Junction Table (UPDATED: removed string 'unit', foreign keys are handled below)
const RecipeIngredient = sequelize.define('RecipeIngredient', {
  amount: DataTypes.DECIMAL(10, 2)
}, { tableName: 'recipe_ingredients', timestamps: false });

const MealPlan = sequelize.define('MealPlan', {
    name: { type: DataTypes.STRING, allowNull: false }
}, { tableName: 'meal_plans', timestamps: false });

const MealPlanRecipe = sequelize.define('MealPlanRecipe', {
}, { tableName: 'meal_plan_recipes', timestamps: false });

// --- NEW ASSOCIATIONS ---
User.hasMany(MealPlan, { foreignKey: 'user_id' });
MealPlan.belongsTo(User, { foreignKey: 'user_id' });

MealPlan.belongsToMany(Recipe, { through: MealPlanRecipe, foreignKey: 'meal_plan_id' });
Recipe.belongsToMany(MealPlan, { through: MealPlanRecipe, foreignKey: 'recipe_id' });

Recipe.hasMany(RecipeIngredient, { foreignKey: 'recipe_id' });
RecipeIngredient.belongsTo(Recipe, { foreignKey: 'recipe_id' });

Ingredient.hasMany(RecipeIngredient, { foreignKey: 'ingredient_id' });
RecipeIngredient.belongsTo(Ingredient, { foreignKey: 'ingredient_id' });

Unit.hasMany(RecipeIngredient, { foreignKey: 'unit_id' });
RecipeIngredient.belongsTo(Unit, { foreignKey: 'unit_id' });

Modifier.hasMany(RecipeIngredient, { foreignKey: 'modifier_id' });
RecipeIngredient.belongsTo(Modifier, { foreignKey: 'modifier_id' });

User.hasMany(Recipe, { foreignKey: 'user_id' });
Recipe.belongsTo(User, { foreignKey: 'user_id' });

// Don't add Recipe.belongsToMany(Ingredient): it would replace RecipeIngredient's id with a
// (recipe, ingredient) key, so a recipe could not list the same ingredient twice.

// Initialize Auth
const { router: authRouter, passport } = setupAuth(User);
app.use(passport.initialize());
app.use(passport.session());
app.use('/auth', authRouter); // Mount auth routes

const requireAuth = (req, res, next) => {
    if (req.isAuthenticated()) {
        return next(); // User is logged in, proceed to the route
    }
    res.status(401).json({ error: "You must be logged in to do that." });
};

app.use(express.json()); // Essential for parsing POST/PUT bodies

app.get('/recipes', requireAuth, async (req, res) => {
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

app.get('/recipes/:id', requireAuth, async (req, res) => {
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
app.post('/recipes', requireAuth, async (req, res) => {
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
            for (const item of ingredients) {
                const [ingredient] = await Ingredient.findOrCreate({
                    where: { name: item.name },
                    transaction: t
                });

                let unitId = null;
                if (item.unit) {
                    const [unit] = await Unit.findOrCreate({
                        where: { name: item.unit },
                        transaction: t
                    });
                    unitId = unit.id;
                }

                let modifierId = null;
                if (item.modifier) {
                    const [modifier] = await Modifier.findOrCreate({
                        where: { name: item.modifier },
                        transaction: t
                    });
                    modifierId = modifier.id;
                }

                await RecipeIngredient.create({
                    recipe_id: recipe.id,
                    ingredient_id: ingredient.id,
                    amount: item.amount,
                    unit_id: unitId,
                    modifier_id: modifierId
                }, { transaction: t });
            }
        }

        await t.commit();
        res.status(201).json(recipe);
    } catch (err) {
        await t.rollback();
        res.status(500).json({ error: err.message });
    }
});

// UPDATE RECIPE
app.put('/recipes/:id', requireAuth, async (req, res) => {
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

            for (const item of ingredients) {
                const [ingredient] = await Ingredient.findOrCreate({
                    where: { name: item.name },
                    transaction: t
                });

                let unitId = null;
                if (item.unit) {
                    const [unit] = await Unit.findOrCreate({
                        where: { name: item.unit },
                        transaction: t
                    });
                    unitId = unit.id;
                }

                let modifierId = null;
                if (item.modifier) {
                    const [modifier] = await Modifier.findOrCreate({
                        where: { name: item.modifier },
                        transaction: t
                    });
                    modifierId = modifier.id;
                }

                await RecipeIngredient.create({
                    recipe_id: recipe.id,
                    ingredient_id: ingredient.id,
                    amount: item.amount,
                    unit_id: unitId,
                    modifier_id: modifierId
                }, { transaction: t });
            }
        }

        await t.commit();
        res.json({ message: "Updated successfully" });
    } catch (err) {
        await t.rollback();
        res.status(500).json({ error: err.message });
    }
});

// DELETE RECIPE
app.delete('/recipes/:id', requireAuth, async (req, res) => {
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

app.get('/meal-plans', requireAuth, async (req, res) => {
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
app.post('/meal-plans', requireAuth, async (req, res) => {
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
app.get('/meal-plans/:id/grocery-list', requireAuth, async (req, res) => {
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
                    groceryList[key] = { name: ingName, amount: 0, unit: unitName };
                }
                groceryList[key].amount += amount;
            });
        });

        // Convert the object back into an array to send to the frontend
        res.json(Object.values(groceryList).map(item => ({ ...item, amount: Math.round(item.amount * 100) / 100 })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// UPDATE a Meal Plan
app.put('/meal-plans/:id', requireAuth, async (req, res) => {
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
app.delete('/meal-plans/:id', requireAuth, async (req, res) => {
    try {
        const plan = await MealPlan.findOne({ where: { id: req.params.id, user_id: req.user.id } });
        if (!plan) return res.status(404).json({ error: "Meal plan not found" });

        await plan.destroy(); 
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/recipe-parser.js', (req, res) => {
    res.sendFile(path.join(__dirname, 'recipe-parser.js'));
});

// Only listen when run directly, so tests can load the app without starting it
if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

module.exports = { app, sequelize };
