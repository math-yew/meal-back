const { Sequelize } = require('sequelize');
const { isTest, database } = require('./config');

// 1. Setup Sequelize Connection to TiDB (tests use a throwaway in-memory database instead)
const sequelize = isTest
  ? new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false })
  : new Sequelize(
  database.name,
  database.user,
  database.password,
  {
    host: database.host,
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

module.exports = sequelize;
