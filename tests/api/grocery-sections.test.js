const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, resetDb, registerUser } = require('../helpers');

beforeEach(resetDb);

const STARTERS = [
    'Produce', 'Dairy', 'Meat & Seafood', 'Bakery', 'Canned Goods',
    'Pasta, Rice & Grains', 'Baking & Spices', 'Condiments & Oils', 'Frozen', 'Beverages'
];

const sectionsOf = async (agent) => (await agent.get('/grocery-sections').expect(200)).body;
const save = (agent, sections) => agent.put('/grocery-sections').send({ sections });
const move = (agent, ingredientId, section_id) => agent.put(`/grocery-sections/items/${ingredientId}`).send({ section_id });

// A recipe with one ingredient, in a meal list. Returns the ids and a reader for the list's only item.
async function makeList(agent, name = 'milk') {
    const recipe = (await agent.post('/recipes').send({ title: 'R', ingredients: [{ name, amount: '1' }] }).expect(201)).body.id;
    const plan = (await agent.post('/meal-plans').send({ name: 'P', recipe_ids: [recipe] }).expect(201)).body.id;
    const item = async () => (await agent.get(`/meal-plans/${plan}/grocery-list`).expect(200)).body[0];
    return { recipe, plan, item, ingredient: (await item()).ingredient_id };
}

test('every grocery section route requires login', async () => {
    const anon = request(app);
    await anon.get('/grocery-sections').expect(401);
    await save(anon, []).expect(401);
    await move(anon, 1, null).expect(401);
});

test('a new user has the starter sections in order', async () => {
    const sections = await sectionsOf(await registerUser());
    assert.deepEqual(sections.map(s => s.name), STARTERS);
    assert.deepEqual(sections.map(s => s.position), STARTERS.map((_, i) => i));
});

test('sections can be added, renamed, swapped, reordered and deleted', async () => {
    const agent = await registerUser();
    const [produce, dairy, meat] = await sectionsOf(agent);
    const { body } = await save(agent, [
        { id: meat.id, name: 'Meat' },
        { id: produce.id, name: 'Dairy' },
        { id: dairy.id, name: 'Produce' },
        { name: '  Snacks ' }
    ]).expect(200);
    assert.deepEqual(body.map(s => s.name), ['Meat', 'Dairy', 'Produce', 'Snacks']);
    assert.deepEqual(body.slice(0, 3).map(s => s.id), [meat.id, produce.id, dairy.id]);
    assert.deepEqual(await sectionsOf(agent), body);

    await save(agent, []).expect(200);
    assert.deepEqual(await sectionsOf(agent), []);
});

test('a bad list of sections changes nothing', async () => {
    const alice = await registerUser('alice');
    const bob = await registerUser('bob');
    const before = await sectionsOf(alice);
    const [theirs] = await sectionsOf(bob);
    const bad = [
        undefined, 'Produce', [null], [{}], [{ name: '  ' }], [{ name: 'x'.repeat(51) }], [{ name: 5 }],
        [{ name: 'Fish' }, { name: 'fish' }], [{ name: 'MISCELLANEOUS' }],
        [{ id: before[0].id, name: 'A' }, { id: before[0].id, name: 'B' }],
        [{ id: theirs.id, name: 'Mine now' }],
        Array.from({ length: 51 }, (_, i) => ({ name: `S${i}` }))
    ];
    for (const sections of bad) await save(alice, sections).expect(400);
    assert.deepEqual(await sectionsOf(alice), before);
});

test('a moved item stays moved in every meal list, and can be moved back', async () => {
    const agent = await registerUser();
    const first = await makeList(agent);
    const second = await makeList(agent);
    const [produce, dairy] = await sectionsOf(agent);
    assert.equal((await first.item()).section_id, null);

    await move(agent, first.ingredient, produce.id).expect(204);
    await move(agent, first.ingredient, dairy.id).expect(204);
    assert.equal((await first.item()).section_id, dairy.id);
    assert.equal((await second.item()).section_id, dairy.id);

    await move(agent, first.ingredient, null).expect(204);
    assert.equal((await second.item()).section_id, null);
});

test('deleting a section returns its items to Miscellaneous', async () => {
    const agent = await registerUser();
    const list = await makeList(agent);
    const [, dairy] = await sectionsOf(agent);
    await move(agent, list.ingredient, dairy.id).expect(204);
    await save(agent, []).expect(200);
    assert.equal((await list.item()).section_id, null);
});

test('editing a recipe keeps its ingredients in their sections', async () => {
    const agent = await registerUser();
    const list = await makeList(agent);
    const [, dairy] = await sectionsOf(agent);
    await move(agent, list.ingredient, dairy.id).expect(204);
    await agent.put(`/recipes/${list.recipe}`).send({ title: 'R2', ingredients: [{ name: 'milk', amount: '2' }] }).expect(200);
    assert.equal((await list.item()).section_id, dairy.id);
});

test("users' sections and choices are their own", async () => {
    const alice = await registerUser('alice');
    const bob = await registerUser('bob');
    const hers = await makeList(alice);
    const his = await makeList(bob);
    assert.equal(hers.ingredient, his.ingredient);
    const [, aliceDairy] = await sectionsOf(alice);
    const [bobProduce] = await sectionsOf(bob);

    await move(alice, hers.ingredient, aliceDairy.id).expect(204);
    assert.equal((await his.item()).section_id, null);
    await move(bob, his.ingredient, bobProduce.id).expect(204);
    assert.equal((await hers.item()).section_id, aliceDairy.id);

    await move(bob, his.ingredient, aliceDairy.id).expect(404);
    assert.equal((await his.item()).section_id, bobProduce.id);

    const secret = await makeList(alice, 'saffron');
    await move(bob, secret.ingredient, bobProduce.id).expect(404);
    await move(bob, 'abc', null).expect(404);
});

test('a move needs a section id or null', async () => {
    const agent = await registerUser();
    const { ingredient } = await makeList(agent);
    await move(agent, ingredient, undefined).expect(400);
    await move(agent, ingredient, '1').expect(400);
    await move(agent, ingredient, 1.5).expect(400);
});
