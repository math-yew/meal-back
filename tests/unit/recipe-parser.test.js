// Rules for reading pasted recipe text. No server or database involved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRecipeText, parseIngredientLine, parseTimeToMinutes, toFormValues, parseAmount, toExactAmount, formatAmount } = require('../../shared/recipe-parser/index.mjs');

// [line, quantity, unit, name, modifier]
const INGREDIENTS = [
    ['1½ cups flour', '1 1/2', 'cups', 'flour', null],
    ['1 ½ cups flour', '1 1/2', 'cups', 'flour', null],
    ['½cup milk', '1/2', 'cup', 'milk', null],
    ['1 1/2 cups flour, sifted', '1 1/2', 'cups', 'flour', 'sifted'],
    ['1-1/2 cups flour', '1 1/2', 'cups', 'flour', null],
    ['1 1⁄2 cups flour', '1 1/2', 'cups', 'flour', null],
    ['0.5 oz yeast', '0.5', 'oz', 'yeast', null],
    ['1,000 g flour', '1000', 'g', 'flour', null],
    ['2-3 cloves garlic, minced', '2-3', 'cloves', 'garlic', 'minced'],
    ['2 – 3 cloves garlic', '2-3', 'cloves', 'garlic', null],
    ['2 to 3 tablespoons olive oil', '2-3', 'tablespoons', 'olive oil', null],
    ['1 to 1 1/2 cups water', '1-1 1/2', 'cups', 'water', null],
    ['1 (14 oz) can tomatoes', '1', 'can', 'tomatoes', '14 oz'],
    ['1 14-oz can diced tomatoes, drained', '1', 'can', 'diced tomatoes', '14-oz, drained'],
    ['2 x 400g tins chopped tomatoes', '2', 'tins', 'chopped tomatoes', '400g'],
    ['8 oz package cream cheese, softened', '1', 'package', 'cream cheese', '8 oz, softened'],
    ['2 (6-ounce) salmon fillets', '2', null, 'salmon fillets', '6-ounce'],
    ['1-inch piece ginger, grated', '1', 'piece', 'ginger', '1-inch, grated'],
    ['2 tbsp. sugar', '2', 'tbsp', 'sugar', null],
    ['1 T butter', '1', 'T', 'butter', null],
    ['1 t salt', '1', 't', 'salt', null],
    ['200g butter', '200', 'g', 'butter', null],
    ['200g/7oz butter', '200', 'g', 'butter', '7oz'],
    ['250 ml double cream', '250', 'ml', 'double cream', null],
    ['8 fl oz milk', '8', 'fl oz', 'milk', null],
    ['1 cup (240 ml) milk', '1', 'cup', 'milk', '240 ml'],
    ['1 cup (2 sticks) unsalted butter, softened', '1', 'cup', 'unsalted butter', '2 sticks, softened'],
    ['1 cup plus 2 tablespoons sugar', '1', 'cup', 'sugar', 'plus 2 tablespoons'],
    ['1 heaping cup spinach', '1', 'cup', 'spinach', 'heaping'],
    ['2 large eggs', '2', null, 'large eggs', null],
    ['3 cloves', '3', null, 'cloves', null],
    ['1 can of black beans', '1', 'can', 'black beans', null],
    ['a pinch of salt', '1', 'pinch', 'salt', null],
    ['Pinch of nutmeg', null, 'Pinch', 'nutmeg', null],
    ['half a lemon', '1/2', null, 'lemon', null],
    ['One 15-ounce can chickpeas', '1', 'can', 'chickpeas', '15-ounce'],
    ['Five spice powder', null, null, 'Five spice powder', null],
    ['Half-and-half', null, null, 'Half-and-half', null],
    ['2% milk', null, null, '2% milk', null],
    ['Juice of 1 lemon', null, null, 'Juice of 1 lemon', null],
    ['Salt to taste', null, null, 'Salt', 'to taste'],
    ['Salt and pepper, to taste', null, null, 'Salt and pepper', 'to taste'],
    ['Fresh parsley for garnish', null, null, 'Fresh parsley', 'for garnish'],
    ['1 cup sugar divided', '1', 'cup', 'sugar', 'divided'],
    ['2 lbs boneless, skinless chicken breasts, cubed', '2', 'lbs', 'boneless, skinless chicken breasts', 'cubed'],
    ['2 onion(s)', '2', null, 'onion(s)', null],
    ['▢ 1 tsp vanilla', '1', 'tsp', 'vanilla', null],
    ['1. 2 cups flour', '2', 'cups', 'flour', null],
    ['Sugar, 1 cup', '1', 'cup', 'Sugar', null],
    ['Flour: 200g', '200', 'g', 'Flour', null],
    ['1 T-bone steak', '1', null, 'T-bone steak', null]
];
for (const [line, quantity, unit, name, modifier] of INGREDIENTS) {
    test(`ingredient: ${line}`, () => {
        const { raw, ...rest } = parseIngredientLine(line);
        assert.deepEqual(rest, { quantity, unit, name, modifier });
    });
}

for (const [text, minutes] of [
    ['15 mins', 15], ['1 hr 30 min', 90], ['1½ hours', 90], ['1:30', 90], ['20-25 minutes', 25],
    ['1h30m', 90], ['2 days', 2880], ['1 hour hr 5 minutes mins', 65], ['soon', null]
]) test(`time: ${text}`, () => assert.equal(parseTimeToMinutes(text), minutes));

for (const [text, quantity, unit] of [
    ['Serves 4-6', 4, null], ['Yield: 24 cookies', 24, 'cookies'], ['Servings: 4 servings', 4, null],
    ['Makes 2 loaves', 2, 'loaves'], ['Makes 2 dozen cookies', 24, 'cookies'], ['4 servings', 4, null], ['Serves 4 as a main', 4, null]
]) test(`servings: ${text}`, () => {
    const { recipe } = parseRecipeText(`Soup\n${text}\nIngredients\n1 cup water\nMethod\nBoil the water.`);
    assert.deepEqual(recipe.metadata.servings, { quantity, unit });
});

const RECIPES = {
    tidy: `Classic Chocolate Chip Cookies
Prep Time: 15 mins
Cook Time: 10 mins
Serves 24 cookies

Ingredients
1 cup unsalted butter, softened
2 large eggs

Instructions
1. Preheat oven to 375°F.
2. Mix the wet ingredients and the dry ingredients.`,

    splitLabels: `Weeknight Chili Recipe
Prep Time
15 minutes minutes
Cook Time
1 hour hr
Total Time
1 hour hr 15 minutes mins
Servings
6 servings
Ingredients 1x 2x 3x
▢ 1 lb ground beef
▢ 1 (15 oz) can kidney beans, drained
▢ Salt
Directions
Step 1
Brown the beef.
Step 2
Add the beans and simmer.`,

    clutter: `Home > Dinner > Pasta
Jump to Recipe
Print Recipe
Creamy Garlic Pasta
By Jane Example
March 3, 2024
4.8 from 1,204 votes
My mom used to cook this for total comfort on cold days.
Prep: 10 min | Cook: 20 min
Yield: 4 servings
What You'll Need
Copy ingredients list
8 oz spaghetti
200 g sugar snap peas
4 cloves garlic
Advertisement
How to Make It
Boil the pasta.
Save
Toss with the garlic.
Tip: Save the pasta water.
Recipe Notes
Keeps for 3 days.
Nutrition Facts
Calories: 320
12g protein
5 Comments
Loved it! I added 2 cups spinach.`,

    groups: `Lemon Cake
Ingredients (serves 8)
For the cake:
2 cups flour
1 tsp baking powder
For the glaze
1 cup powdered sugar
Topping
2 tbsp lemon zest
Method
For the cake:
Mix the flour and baking powder.
For the glaze:
Whisk the sugar with lemon juice.`,

    noHeaders: `Simple Pancakes
These are my favorite.
1 cup flour
1 cup milk
2 eggs
Salt
Whisk everything together until smooth.
Cook on a hot griddle for 2 minutes per side.`,

    duplicated: `Best Banana Bread
You will love this loaf.
Ingredients
Bananas: the riper the better
Flour: all-purpose works well
How to make banana bread
Start with bananas in a bowl, mash the bananas and stir in the flour, then bake the loaf.
Best Banana Bread
Prep Time: 10 minutes
Ingredients
3 ripe bananas
2 cups flour
1 tsp baking soda
Instructions
Mash the bananas in a bowl.
Stir in the flour and baking soda.
Bake the loaf for 60 minutes.`,

    metric: `Yorkshire Puddings
Prep: less than 30 mins
Cook: 10 to 30 mins
Serves 6
Ingredients
140g/5oz plain flour
200ml milk
4 free-range eggs
sunflower oil, for greasing
Method
Heat the oven to 220C.
Beat the eggs into the flour.`,

    stepLines: `Rice
Ingredients
1
cup
rice
2 cups water
Preparation
1
Rinse the rice and drain
it well.
2
Simmer for
15 minutes.`,

    messyLabels: `Prep Time
Cook Time
Total Time
5 mins
25 mins
30 mins
Tomato Soup
**Ingredients**
- 2 lbs tomatoes (about 6),
  chopped
- 1 onion
## Directions
Roast the tomatoes.`
};

const parse = (name) => parseRecipeText(RECIPES[name]);
const names = (recipe) => recipe.ingredients.map(i => i.name);

test('recipe: tidy', () => {
    const { recipe, skipped } = parse('tidy');
    assert.equal(recipe.title, 'Classic Chocolate Chip Cookies');
    assert.deepEqual(recipe.metadata, { prepTimeMin: 15, cookTimeMin: 10, totalTimeMin: 25, servings: { quantity: 24, unit: 'cookies' } });
    assert.equal(recipe.ingredients.length, 2);
    assert.equal(recipe.instructions, '1. Preheat oven to 375°F.\n2. Mix the wet ingredients and the dry ingredients.');
    assert.deepEqual(skipped, []);
});

test('recipe: labels and values on separate lines', () => {
    const { recipe } = parse('splitLabels');
    assert.equal(recipe.title, 'Weeknight Chili');
    assert.deepEqual(recipe.metadata, { prepTimeMin: 15, cookTimeMin: 60, totalTimeMin: 75, servings: { quantity: 6, unit: null } });
    assert.deepEqual(names(recipe), ['ground beef', 'kidney beans', 'Salt']);
    assert.equal(recipe.instructions, 'Step 1: Brown the beef.\nStep 2: Add the beans and simmer.');
});

test('recipe: clutter is skipped, not mixed in', () => {
    const { recipe, skipped } = parse('clutter');
    assert.equal(recipe.title, 'Creamy Garlic Pasta');
    assert.deepEqual(recipe.metadata, { prepTimeMin: 10, cookTimeMin: 20, totalTimeMin: 30, servings: { quantity: 4, unit: null } });
    assert.deepEqual(names(recipe), ['spaghetti', 'sugar snap peas', 'garlic']);
    assert.equal(recipe.instructions, 'Boil the pasta.\nToss with the garlic.');
    assert.deepEqual(recipe.notes, ['Save the pasta water.', 'Keeps for 3 days.']);
    assert.ok(skipped.includes('Save') && skipped.includes('12g protein') && skipped.includes('Loved it! I added 2 cups spinach.'));
});

test('recipe: ingredient groups', () => {
    const { recipe, skipped } = parse('groups');
    assert.deepEqual(names(recipe), ['flour', 'baking powder', 'powdered sugar', 'lemon zest']);
    assert.deepEqual(skipped, ['For the cake:', 'For the glaze', 'Topping']);
    assert.equal(recipe.metadata.servings.quantity, 8);
    assert.match(recipe.instructions, /^For the cake:\nMix.*\nFor the glaze:\nWhisk/);
});

test('recipe: no headers', () => {
    const { recipe, skipped } = parse('noHeaders');
    assert.deepEqual(names(recipe), ['flour', 'milk', 'eggs', 'Salt']);
    assert.equal(recipe.instructions.split('\n').length, 2);
    assert.deepEqual(skipped, ['These are my favorite.']);
});

test('recipe: article plus recipe card uses the card', () => {
    const { recipe } = parse('duplicated');
    assert.equal(recipe.title, 'Best Banana Bread');
    assert.deepEqual(names(recipe), ['ripe bananas', 'flour', 'baking soda']);
    assert.equal(recipe.instructions, 'Mash the bananas in a bowl.\nStir in the flour and baking soda.\nBake the loaf for 60 minutes.');
});

test('recipe: metric', () => {
    const { recipe } = parse('metric');
    assert.equal(recipe.metadata.prepTimeMin, 30);
    assert.equal(recipe.metadata.cookTimeMin, 30);
    assert.deepEqual(names(recipe), ['plain flour', 'milk', 'free-range eggs', 'sunflower oil']);
});

test('recipe: numbers, amounts and sentences broken across lines', () => {
    const { recipe } = parse('stepLines');
    assert.deepEqual(recipe.ingredients.map(i => i.raw), ['1 cup rice', '2 cups water']);
    assert.equal(recipe.instructions, '1. Rinse the rice and drain it well.\n2. Simmer for 15 minutes.');
});

test('recipe: grouped labels, Markdown and wrapped ingredient', () => {
    const { recipe } = parse('messyLabels');
    assert.equal(recipe.title, 'Tomato Soup');
    assert.equal(recipe.metadata.totalTimeMin, 30);
    assert.equal(recipe.ingredients[0].modifier, 'about 6, chopped');
    assert.equal(recipe.instructions, 'Roast the tomatoes.');
});

test('missing Directions header', () => {
    const { recipe } = parseRecipeText('Toast\nIngredients\n2 slices bread\nButter\nToast the bread until golden.\nSpread the butter over the toast.');
    assert.deepEqual(names(recipe), ['bread', 'Butter']);
    assert.equal(recipe.instructions.split('\n').length, 2);
});

test('bare subheadings and site clutter', () => {
    const { recipe, skipped } = parseRecipeText('Vanilla Cupcakes\nIngredients\nUS Customary Metric\nCupcakes\n1 cup flour\nVanilla Buttercream\n1 cup butter\nBarbecue sauce\n1 egg\nDirections\nBeat the butter.\nI Made It');
    assert.deepEqual(names(recipe), ['flour', 'butter', 'Barbecue sauce', 'egg']);
    assert.equal(recipe.instructions, 'Beat the butter.');
    assert.deepEqual(skipped, ['US Customary Metric', 'Cupcakes', 'Vanilla Buttercream', 'I Made It']);
});

test('empty input', () => {
    for (const input of ['', '  \n ', null]) {
        const { recipe, skipped } = parseRecipeText(input);
        assert.equal(recipe.title, 'Untitled Recipe');
        assert.deepEqual(skipped, []);
    }
});

for (const name of Object.keys(RECIPES)) {
    test(`JSON shape is unchanged: ${name}`, () => {
        const { recipe } = parse(name);
        assert.deepEqual(Object.keys(recipe), ['title', 'metadata', 'ingredients', 'instructions', 'notes']);
        assert.deepEqual(Object.keys(recipe.metadata), ['prepTimeMin', 'cookTimeMin', 'totalTimeMin', 'servings']);
        assert.deepEqual(Object.keys(recipe.metadata.servings), ['quantity', 'unit']);
        assert.equal(typeof recipe.instructions, 'string');
        const stringOrNull = (v) => v === null || typeof v === 'string';
        for (const item of recipe.ingredients) {
            assert.deepEqual(Object.keys(item), ['raw', 'quantity', 'unit', 'name', 'modifier']);
            assert.ok([item.quantity, item.unit, item.modifier].every(stringOrNull) && typeof item.name === 'string');
        }
        assert.ok(recipe.notes.every(n => typeof n === 'string'));
    });

    test(`no line is lost: ${name}`, () => {
        const { recipe, skipped } = parse(name);
        const squash = (s) => s.toLowerCase().replace(/[^a-z\d]/g, '');
        const output = squash([recipe.title, ...recipe.ingredients.map(i => i.raw), recipe.instructions, ...recipe.notes, ...skipped].join(' '));
        // Headers and metadata are consumed by design
        const consumed = /^(?:ingredients|instructions|directions|method|preparation|what you'll need|how to make|recipe notes|prep|cook|total|serv|yield|\d+ (?:serv|min|hour))/i;
        for (const line of RECIPES[name].split('\n')) {
            const text = line.replace(/^[\s*#▢-]+/, '');
            if (!text || consumed.test(text) || /^\d+ mins$/.test(text)) continue;
            assert.ok(output.includes(squash(text.replace(/^tip:/i, '').replace(/\s+recipe$/i, ''))), `lost: ${line}`);
        }
    });
}

const formIngredients = (...lines) => toFormValues(`Soup\nIngredients\n${lines.join('\n')}\nMethod\nBoil the water.`);

test('form: amounts become decimals and ranges use the larger number', () => {
    const { ingredients } = formIngredients('1 1/2 cups flour, sifted', '⅓ cup milk', '2-3 cloves garlic, minced', '1 to 1 1/2 cups water', 'Salt');
    assert.deepEqual(ingredients, [
        { name: 'flour', amount: '1.5', unit: 'cups', modifier: 'sifted' },
        { name: 'milk', amount: '0.33', unit: 'cup', modifier: '' },
        { name: 'garlic', amount: '3', unit: 'cloves', modifier: '2-3, minced' },
        { name: 'water', amount: '1.5', unit: 'cups', modifier: '1-1 1/2' },
        { name: 'Salt', amount: '', unit: '', modifier: '' }
    ]);
});

test('form: text too long for its column is reported as unused', () => {
    const long = 'cut into very small even pieces and then rinsed under cold water';
    const { ingredients, unused } = formIngredients(`2 cups potatoes, peeled, ${long}`, `1 cup ${'very '.repeat(25)}ripe tomato`);
    assert.equal(ingredients[0].modifier, 'peeled');
    assert.ok(unused.includes(`potatoes: ${long}`));
    assert.ok(ingredients[1].name.length <= 100);
    assert.ok(unused.some(line => line.endsWith('ripe tomato')));
});

test('form: notes follow the instructions, and other details fill the form', () => {
    const { formData, unused } = toFormValues(RECIPES.clutter);
    assert.deepEqual(formData, {
        title: 'Creamy Garlic Pasta',
        instructions: 'Boil the pasta.\nToss with the garlic.\n\nNotes:\nSave the pasta water.\nKeeps for 3 days.',
        prep_time_minutes: 10, cooking_time_minutes: 20, servings: 4, servings_unit: ''
    });
    assert.ok(unused.includes('12g protein'));
});

test('form: a total time that prep and cook do not explain is reported as unused', () => {
    const card = (times) => toFormValues(`Soup\n${times}\nIngredients\n1 cup water\nMethod\nBoil the water.`).unused;
    assert.deepEqual(card('Total Time: 45 minutes'), ['Total time: 45 minutes']);
    assert.deepEqual(card('Prep Time: 5 minutes\nCook Time: 10 minutes\nTotal Time: 15 minutes'), []);
});

test('form: missing title is left blank, and unusable text is not "found"', () => {
    assert.equal(toFormValues('Ingredients\n1 cup water\nMethod\nBoil the water.').formData.title, '');
    assert.equal(toFormValues('hello there').found, false);
});

test('amounts: typed text becomes the number to store', () => {
    for (const [text, stored] of [
        ['1/2', 0.5], ['1 1/2', 1.5], ['1½', 1.5], ['1 ½', 1.5], ['¼', 0.25], ['1/3', 0.33], ['1/8', 0.13],
        ['0.5', 0.5], ['.25', 0.25], ['2', 2], [2, 2], [' 3 ', 3], ['1,000', 1000], ['', null], ['  ', null], [null, null]
    ]) assert.equal(parseAmount(text), stored, `"${text}"`);
    for (const text of ['some', '2-3', '1/0', '-1', '1/2/3', '2 cups', '999999999', '0.001']) {
        assert.ok(Number.isNaN(parseAmount(text)), `"${text}"`);
    }
});

test('amounts: stored numbers are shown as fractions', () => {
    for (const [value, symbols, typed] of [
        ['1.00', '1', '1'], ['0.25', '¼', '1/4'], ['1.50', '1½', '1 1/2'], [2.33, '2⅓', '2 1/3'], ['0.67', '⅔', '2/3'],
        ['0.75', '¾', '3/4'], ['0.13', '⅛', '1/8'], ['0.38', '⅜', '3/8'], ['0.63', '⅝', '5/8'], ['0.88', '⅞', '7/8'],
        ['0.35', '0.35', '0.35'], ['1.10', '1.1', '1.1'], ['250.00', '250', '250'], [0.1 + 0.2, '0.3', '0.3'],
        [0, '', ''], [null, '', ''], ['', '', '']
    ]) {
        assert.equal(formatAmount(value, { symbols: true }), symbols);
        assert.equal(formatAmount(value), typed);
    }
});

test('amounts: opening and saving a recipe never changes a stored amount', () => {
    for (let hundredths = 1; hundredths <= 300; hundredths++) {
        const stored = hundredths / 100;
        assert.equal(parseAmount(formatAmount(stored)), stored);
        assert.equal(parseAmount(formatAmount(stored, { symbols: true })), stored);
    }
});

test('amounts: stored thirds add up to a whole', () => {
    assert.equal(toExactAmount('0.33') * 3, 1);
    assert.equal(toExactAmount('0.35'), 0.35);
});
