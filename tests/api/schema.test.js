const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sequelize } = require('../helpers');

const sql = fs.readFileSync(path.join(__dirname, '../../db/schema.sql'), 'utf8');

// { tableName: Set of column names }
const tables = Object.fromEntries(
    [...sql.matchAll(/CREATE TABLE `(\w+)` \(([\s\S]*?)\n\)/g)].map(([, table, body]) =>
        [table, new Set([...body.matchAll(/^\s*`(\w+)`/gm)].map(match => match[1]))])
);

for (const model of Object.values(sequelize.models)) {
    const table = model.getTableName();
    test(`db/schema.sql has every column that ${model.name} uses`, () => {
        assert.ok(tables[table], `no table ${table}`);
        const missing = Object.values(model.getAttributes())
            .map(attribute => attribute.field)
            .filter(column => !tables[table].has(column));
        assert.deepEqual(missing, []);
    });
}

test('db/schema.sql has the created_at columns that the list routes sort by', () => {
    assert.ok(tables.recipes.has('created_at'));
    assert.ok(tables.meal_plans.has('created_at'));
});
