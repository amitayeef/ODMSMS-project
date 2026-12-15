require('dotenv').config({ path: ['.env.local', '.env'] });

const express = require('express');
const cookieParser = require('cookie-parser');
const { errorHandler } = require('./src/auth');

const app = express();
app.use(express.json());
app.use(cookieParser());

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api', require('./src/routes/catalog'));
app.use('/api/orders', require('./src/routes/orders'));
app.use('/api', require('./src/routes/client'));
app.use('/api/payments', require('./src/routes/payments'));
app.use('/api/admin', require('./src/routes/admin'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`ODMSMS backend running on http://localhost:${port}`));
