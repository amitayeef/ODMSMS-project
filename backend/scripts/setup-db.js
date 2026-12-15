// Creates the tables and loads sample data from ../database/*.sql
// Usage (from the backend folder):  npm run db:setup
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: [path.join(__dirname, '..', '.env.local'), path.join(__dirname, '..', '.env')] });

(async () => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL not found. Create backend/.env (copy .env.example) and set your password.');
    process.exit(1);
  }
  const c = new Client({ connectionString: url });
  await c.connect();
  for (const f of ['schema.sql', 'seed.sql']) {
    console.log('Running', f);
    await c.query(fs.readFileSync(path.join(__dirname, '..', '..', 'database', f), 'utf8'));
  }
  await c.end();
  console.log('Done. Login: admin@odmsms.com / admin123  |  rafiq@example.com / client123');
})().catch((e) => { console.error(e.message); process.exit(1); });
