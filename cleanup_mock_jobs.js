const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./server/database/jobs.sqlite');

console.log('\n🧹 Clearing old mock jobs from database...\n');

db.serialize(() => {
  // Delete mock jobs
  db.run(`DELETE FROM jobs WHERE job_id LIKE 'seed_job_%'`, function(err) {
    if (err) console.error(err);
    else console.log('✅ Deleted seed_job_* mock jobs: ' + this.changes + ' rows');
  });

  db.run(`DELETE FROM jobs WHERE company IN ('Velocity Works', 'Pulse Sales', 'GrowthGrid', 'RevenueRise', 'SummitScale', 'ApexLeads', 'LaunchPoint', 'OrbitLogic', 'NimbleFlow', 'BrightBridge')`, function(err) {
    if (err) console.error(err);
    else console.log('✅ Deleted test company jobs: ' + this.changes + ' rows');
  });

  // Verify final count
  setTimeout(() => {
    db.get('SELECT COUNT(*) as total FROM jobs', (err, row) => {
      if (err) console.error(err);
      else console.log('\n📊 Final database: ' + row.total + ' REAL jobs\n');
      db.close();
    });
  }, 500);
});
