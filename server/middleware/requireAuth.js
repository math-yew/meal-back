const requireAuth = (req, res, next) => {
    if (req.isAuthenticated()) {
        return next(); // User is logged in, proceed to the route
    }
    res.status(401).json({ error: "You must be logged in to do that." });
};

module.exports = requireAuth;
