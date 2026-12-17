/** zod helper – throws a 422 error the central handler understands. */
function validate(schema, data) {
  const r = schema.safeParse(data || {});
  if (r.success) return r.data;
  const errors = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join('.') || 'body';
    (errors[key] = errors[key] || []).push(issue.message);
  }
  throw Object.assign(new Error('Validation error'), { status: 422, errors });
}
module.exports = { validate };
