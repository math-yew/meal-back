const { GrocerySection } = require('./models');

// Where items with no saved section are listed. It is never a database row, so the name is reserved.
const MISCELLANEOUS = 'Miscellaneous';

// What a new account starts with. db/2027-01-01-grocery-sections.sql gave older accounts the same ones.
const STARTER_SECTIONS = [
    'Produce', 'Dairy', 'Meat & Seafood', 'Bakery', 'Canned Goods',
    'Pasta, Rice & Grains', 'Baking & Spices', 'Condiments & Oils', 'Frozen', 'Beverages'
];

const createStarterSections = (userId, transaction) => GrocerySection.bulkCreate(
    STARTER_SECTIONS.map((name, position) => ({ user_id: userId, name, position })),
    { transaction }
);

module.exports = { MISCELLANEOUS, STARTER_SECTIONS, createStarterSections };
