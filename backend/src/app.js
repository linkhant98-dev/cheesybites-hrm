require('dotenv').config();
const express = require('express');
const cors = require('cors');
const apiRouter = require('./routes/api');

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '5mb' }));

app.use('/api', apiRouter);

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err.message);
  const status = err.code === '23505' ? 409 : 400;
  res.status(status).json({
    error: err.message || 'Internal server error',
    code: err.code || undefined,
  });
});

module.exports = app;
