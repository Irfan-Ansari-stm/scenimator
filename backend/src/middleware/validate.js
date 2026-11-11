/** Validates req.body/query/params against a Zod schema map and replaces
 *  each with its parsed (coerced, defaulted) value. */
const validate = (schemas) => (req, res, next) => {
  if (schemas.body) req.body = schemas.body.parse(req.body);
  if (schemas.query) req.query = schemas.query.parse(req.query);
  if (schemas.params) req.params = schemas.params.parse(req.params);
  next();
};

validate.validate = validate;
module.exports = validate;
