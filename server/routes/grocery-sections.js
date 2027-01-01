const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { sequelize, Recipe, RecipeIngredient, GrocerySection, IngredientSection } = require('../models');
const { MISCELLANEOUS } = require('../grocerySections');

const router = express.Router();
const MAX_SECTIONS = 50;
const MAX_NAME = 50; // the size of the column

const listSections = (userId) => GrocerySection.findAll({
    where: { user_id: userId },
    attributes: ['id', 'name', 'position'],
    order: [['position', 'ASC'], ['id', 'ASC']]
});

// Returns what is wrong with a new list of sections, or null
const findProblem = (sections, ownIds) => {
    if (!Array.isArray(sections) || sections.length > MAX_SECTIONS) return `Send up to ${MAX_SECTIONS} sections`;
    const names = new Set();
    const ids = new Set();
    for (const section of sections) {
        const name = typeof section?.name === 'string' ? section.name.trim() : '';
        if (!name || name.length > MAX_NAME) return `Section names need 1 to ${MAX_NAME} characters`;
        const key = name.toLowerCase();
        if (key === MISCELLANEOUS.toLowerCase()) return `"${MISCELLANEOUS}" is reserved`;
        if (names.has(key)) return 'Section names must be different';
        names.add(key);
        if (section.id !== undefined) {
            if (!ownIds.has(section.id) || ids.has(section.id)) return 'Unknown or repeated section';
            ids.add(section.id);
        }
    }
    return null;
};

router.get('/', requireAuth, async (req, res) => {
    try {
        res.json(await listSections(req.user.id));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Replaces the whole list. Array order becomes the display order.
router.put('/', requireAuth, async (req, res) => {
    try {
        const sections = req.body?.sections;
        const ownIds = new Set((await listSections(req.user.id)).map(s => s.id));
        const problem = findProblem(sections, ownIds);
        if (problem) return res.status(400).json({ error: problem });

        const kept = new Set(sections.map(s => s.id));
        const removed = [...ownIds].filter(id => !kept.has(id));
        await sequelize.transaction(async transaction => {
            await IngredientSection.destroy({ where: { user_id: req.user.id, section_id: removed }, transaction });
            await GrocerySection.destroy({ where: { user_id: req.user.id, id: removed }, transaction });
            for (const [position, { id, name }] of sections.entries()) {
                const values = { name: name.trim(), position };
                if (id === undefined) await GrocerySection.create({ ...values, user_id: req.user.id }, { transaction });
                else await GrocerySection.update(values, { where: { id, user_id: req.user.id }, transaction });
            }
        });
        res.json(await listSections(req.user.id));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Puts an ingredient in a section, for this user only. null means Miscellaneous.
router.put('/items/:ingredientId', requireAuth, async (req, res) => {
    try {
        const sectionId = req.body?.section_id;
        if (sectionId !== null && !Number.isInteger(sectionId)) {
            return res.status(400).json({ error: "section_id must be a number or null" });
        }

        const ingredientId = Number(req.params.ingredientId);
        const used = Number.isInteger(ingredientId) && await RecipeIngredient.findOne({
            where: { ingredient_id: ingredientId },
            include: [{ model: Recipe, where: { user_id: req.user.id } }]
        });
        if (!used) return res.status(404).json({ error: "Ingredient not found" });

        const choice = { user_id: req.user.id, ingredient_id: ingredientId };
        if (sectionId === null) {
            await IngredientSection.destroy({ where: choice });
        } else {
            const section = await GrocerySection.findOne({ where: { id: sectionId, user_id: req.user.id } });
            if (!section) return res.status(404).json({ error: "Section not found" });
            await IngredientSection.upsert({ ...choice, section_id: sectionId });
        }
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
