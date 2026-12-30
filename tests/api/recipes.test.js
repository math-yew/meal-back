const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, sequelize, resetDb, setCreatedAt, registerUser } = require('../helpers');

beforeEach(resetDb);

const pancakes = {
    title: 'Pancakes',
    instructions: 'Mix and fry.',
    prep_time_minutes: 5,
    cooking_time_minutes: 10,
    servings: 4,
    servings_unit: 'people',
    ingredients: [
        { name: 'butter', amount: '1.5', unit: 'tbsp', modifier: 'softened' },
        { name: 'salt', amount: null, unit: '', modifier: '' }
    ]
};

const create = async (agent, recipe = pancakes) =>
    (await agent.post('/recipes').send(recipe).expect(201)).body.id;

// Flattens the nested API response back to the shape that clients send.
const ingredientsOf = (recipe) => recipe.RecipeIngredients
    .map(ri => ({
        name: ri.Ingredient.name,
        amount: ri.amount === null ? null : Number(ri.amount),
        unit: ri.Unit?.name ?? null,
        modifier: ri.Modifier?.name ?? null
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

test('every recipe route requires login', async () => {
    const anon = request(app);
    await anon.get('/recipes').expect(401);
    await anon.get('/recipes/1').expect(401);
    await anon.post('/recipes').send(pancakes).expect(401);
    await anon.put('/recipes/1').send(pancakes).expect(401);
    await anon.delete('/recipes/1').expect(401);
});

test('a created recipe can be read back in full', async () => {
    const agent = await registerUser();
    const id = await create(agent);
    const { body } = await agent.get(`/recipes/${id}`).expect(200);

    const { ingredients, ...fields } = pancakes;
    for (const [key, value] of Object.entries(fields)) assert.equal(body[key], value, key);
    assert.deepEqual(ingredientsOf(body), [
        { name: 'butter', amount: 1.5, unit: 'tbsp', modifier: 'softened' },
        { name: 'salt', amount: null, unit: null, modifier: null }
    ]);
});

test('updating changes the fields and replaces the ingredients', async () => {
    const agent = await registerUser();
    const id = await create(agent);
    await agent.put(`/recipes/${id}`).send({
        ...pancakes,
        title: 'Waffles',
        ingredients: [{ name: 'flour', amount: '2', unit: 'cups', modifier: 'sifted' }]
    }).expect(200);

    const { body } = await agent.get(`/recipes/${id}`).expect(200);
    assert.equal(body.title, 'Waffles');
    assert.deepEqual(ingredientsOf(body), [{ name: 'flour', amount: 2, unit: 'cups', modifier: 'sifted' }]);
});

test('recipes share ingredient, unit and modifier rows', async () => {
    const agent = await registerUser();
    await create(agent);
    await create(agent, { ...pancakes, title: 'Crepes' });
    assert.equal(await sequelize.models.Ingredient.count(), 2);
    assert.equal(await sequelize.models.Unit.count(), 1);
    assert.equal(await sequelize.models.Modifier.count(), 1);
});

test('a recipe can list the same ingredient twice', async () => {
    const agent = await registerUser();
    const id = await create(agent, {
        ...pancakes,
        ingredients: [
            { name: 'butter', amount: '1', unit: 'tbsp', modifier: 'softened' },
            { name: 'butter', amount: '2', unit: 'tbsp', modifier: 'melted' }
        ]
    });
    const { body } = await agent.get(`/recipes/${id}`).expect(200);
    assert.deepEqual(ingredientsOf(body).sort((a, b) => a.amount - b.amount), [
        { name: 'butter', amount: 1, unit: 'tbsp', modifier: 'softened' },
        { name: 'butter', amount: 2, unit: 'tbsp', modifier: 'melted' }
    ]);
});

test('a failed create saves nothing', async () => {
    const agent = await registerUser();
    await agent.post('/recipes').send({ ...pancakes, ingredients: [{ name: null }] }).expect(500);
    assert.deepEqual((await agent.get('/recipes').expect(200)).body, []);
});

test('deleting removes the recipe and its ingredient rows', async () => {
    const agent = await registerUser();
    const id = await create(agent);
    await agent.delete(`/recipes/${id}`).expect(200);
    await agent.get(`/recipes/${id}`).expect(404);
    assert.equal(await sequelize.models.RecipeIngredient.count(), 0);
});

test('recipes are listed newest first', async () => {
    const agent = await registerUser();
    const dates = { Middle: '2026-01-02', Newest: '2026-01-03', Oldest: '2026-01-01' };
    for (const [title, date] of Object.entries(dates)) {
        await setCreatedAt('recipes', await create(agent, { ...pancakes, title }), date);
    }
    const { body } = await agent.get('/recipes').expect(200);
    assert.deepEqual(body.map(r => r.title), ['Newest', 'Middle', 'Oldest']);
});

test("users cannot see or change each other's recipes", async () => {
    const alice = await registerUser('alice');
    const bob = await registerUser('bob');
    const id = await create(alice);

    assert.deepEqual((await bob.get('/recipes').expect(200)).body, []);
    await bob.get(`/recipes/${id}`).expect(404);
    await bob.put(`/recipes/${id}`).send({ ...pancakes, title: 'Stolen' }).expect(404);
    await bob.delete(`/recipes/${id}`).expect(404);

    const { body } = await alice.get(`/recipes/${id}`).expect(200);
    assert.equal(body.title, 'Pancakes');
});

// SQLite has a single connection here, so a transaction left open breaks the next save.
for (const method of ['put', 'delete']) {
    test(`a 404 on ${method} does not leave a transaction open`, async () => {
        const agent = await registerUser();
        await agent[method]('/recipes/999').send(pancakes).expect(404);
        await create(agent);
    });
}
