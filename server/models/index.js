const { DataTypes } = require('sequelize');
const sequelize = require('../db');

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

// A user's grocery list sections, in display order
const GrocerySection = sequelize.define('GrocerySection', {
  name: { type: DataTypes.STRING(50), allowNull: false },
  position: { type: DataTypes.INTEGER, allowNull: false }
}, { tableName: 'grocery_sections', timestamps: false });

// The section a user chose for an ingredient. No row means Miscellaneous.
const IngredientSection = sequelize.define('IngredientSection', {
  user_id: { type: DataTypes.INTEGER, primaryKey: true },
  ingredient_id: { type: DataTypes.INTEGER, primaryKey: true },
  section_id: { type: DataTypes.INTEGER, allowNull: false }
}, { tableName: 'ingredient_sections', timestamps: false });

// --- NEW ASSOCIATIONS ---
User.hasMany(GrocerySection, { foreignKey: { name: 'user_id', allowNull: false }, onDelete: 'CASCADE' });
IngredientSection.belongsTo(User, { foreignKey: 'user_id', onDelete: 'CASCADE' });
IngredientSection.belongsTo(Ingredient, { foreignKey: 'ingredient_id', onDelete: 'CASCADE' });
IngredientSection.belongsTo(GrocerySection, { foreignKey: 'section_id', onDelete: 'CASCADE' });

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

module.exports = { sequelize, User, Recipe, Ingredient, Unit, Modifier, RecipeIngredient, MealPlan, MealPlanRecipe, GrocerySection, IngredientSection };
