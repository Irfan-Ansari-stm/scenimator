// With express-async-errors imported in app.js, thrown errors in async route
// handlers already propagate to Express's error middleware; this wrapper is
// kept for explicitness/readability at call sites and as a safety net.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
