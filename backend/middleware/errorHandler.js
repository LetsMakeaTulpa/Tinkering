exports.notFound = (req, res) => res.status(404).json({ error: 'Not found' });

exports.errorHandler = (err, req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);

  // Never leak stack traces / internal messages on server errors.
  const message = status >= 500 ? 'Internal server error' : err.message;
  res.status(status).json({ error: message });
};
