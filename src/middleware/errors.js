/** 404 + central error handler. Controllers just `next(err)`. */
const notFound = (_req, res) => res.status(404).json({ success: false, message: 'Route not found' });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  if (err.status === 422 || err.errors) return res.status(422).json({ success: false, message: err.message || 'Validation error', errors: err.errors });
  if (err.name === 'MulterError') return res.status(422).json({ success: false, message: err.message, errors: { [err.field || 'file']: [err.message] } });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ success: false, message: 'Malformed JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ success: false, message: 'Request body too large' });
  if (/credentials not configured/i.test(err.message || '')) {
    return res.status(503).json({ success: false, message: 'Firebase is not configured on the server (set FIREBASE_SERVICE_ACCOUNT_JSON).' });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, message: 'Internal server error' });
};

module.exports = { notFound, errorHandler };
