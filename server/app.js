const path = require('path');
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const { sessionSecret } = require('./config');
const passport = require('./passport');

const app = express();

app.use(cors({
    origin: ['http://127.0.0.1:3000','http://localhost:3000'],
    credentials: true
}));
// The built frontend. Served before the session so static files don't trigger a user lookup
app.use(express.static(path.join(__dirname, '../dist')));
app.use(express.json()); // Essential for parsing POST/PUT bodies

app.use(session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, httpOnly: true, maxAge: 1000 * 60 * 60 * 24 }
}));

app.use(passport.initialize());
app.use(passport.session());
app.use('/auth', require('./routes/auth'));
app.use('/recipes', require('./routes/recipes'));
app.use('/meal-plans', require('./routes/meal-plans'));
app.use('/grocery-sections', require('./routes/grocery-sections'));

module.exports = app;
