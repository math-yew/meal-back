const express = require('express');
const bcrypt = require('bcrypt');
const passport = require('../passport');
const { sequelize, User } = require('../models');
const { createStarterSections } = require('../grocerySections');

const router = express.Router();

// 3. Register Route
router.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        
        // Hash password with a salt round of 10
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const newUser = await sequelize.transaction(async transaction => {
            const user = await User.create({ username, email, password: hashedPassword }, { transaction });
            await createStarterSections(user.id, transaction);
            return user;
        });

        // Automatically log them in after registering
        req.login(newUser, (err) => {
            if (err) throw err;
            res.json({ id: newUser.id, username: newUser.username });
        });
    } catch (err) {
        res.status(400).json({ error: "Email might already be in use." });
    }
});

// 4. Login Route
// Custom callback so failures return JSON instead of Passport's plain-text 401
router.post('/login', (req, res, next) => {
    passport.authenticate('local', (err, user) => {
        if (err) return res.status(500).json({ error: "Error logging in" });
        if (!user) return res.status(401).json({ error: "Incorrect email or password." });

        req.login(user, (err) => {
            if (err) return res.status(500).json({ error: "Error logging in" });
            res.json({ id: user.id, username: user.username });
        });
    })(req, res, next);
});

// 5. Logout Route
router.post('/logout', (req, res) => {
    req.logout((err) => {
        if (err) return res.status(500).json({ error: "Error logging out" });
        res.json({ message: "Logged out" });
    });
});

// 6. Check Session Route (Used by React to see if you are already logged in)
router.get('/me', (req, res) => {
    if (req.isAuthenticated()) {
        res.json(req.user);
    } else {
        res.status(401).json({ error: "Not authenticated" });
    }
});

module.exports = router;
