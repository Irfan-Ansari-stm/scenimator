const router = require('express').Router();
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { authLimiter } = require('../../middleware/rateLimit');
const schema = require('./auth.schema');
const ctrl = require('./auth.controller');

router.post('/signup', authLimiter, validate({ body: schema.signup }), ctrl.signup);
router.post('/register', authLimiter, validate({ body: schema.signup }), ctrl.signup);
router.post('/login', authLimiter, validate({ body: schema.login }), ctrl.login);
router.post('/refresh', authLimiter, validate({ body: schema.refresh }), ctrl.refresh);
router.post('/logout', validate({ body: schema.refresh }), ctrl.logout);
router.post('/forgot-password', authLimiter, validate({ body: schema.forgotPassword }), ctrl.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: schema.resetPassword }), ctrl.resetPassword);
router.post('/change-password', requireAuth, ctrl.changePassword);
router.post('/verify-email', validate({ body: schema.verifyEmail }), ctrl.verifyEmail);

router.get('/me', requireAuth, ctrl.me);
router.post('/mfa/enroll/start', requireAuth, ctrl.mfaEnrollStart);
router.post('/mfa/enroll/verify', requireAuth, validate({ body: schema.mfaVerify }), ctrl.mfaEnrollVerify);
router.post('/mfa/disable', requireAuth, ctrl.mfaDisable);

module.exports = router;
