const app = require('./app');

const PORT = Number(process.env.PORT || 4000);

app.listen(PORT, () => {
  console.log(`Cheesy Bites Payroll API running on http://localhost:${PORT}`);
});
