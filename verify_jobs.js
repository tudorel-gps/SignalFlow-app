const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./server/database/jobs.sqlite');

console.log('\n🔍 Real Sales Development Jobs in Database:\n');

db.all('SELECT id, title, company, source, application_url FROM jobs WHERE title LIKE "%Sales Development%" OR title LIKE "%Sales Account%" ORDER BY detected_at DESC', (err, rows) => {
  if (err) {
    console.error(err);
  } else {
    console.log('✅ Found ' + rows.length + ' real sales jobs:\n');
    rows.forEach((job, idx) => {
      console.log((idx + 1) + '. ' + job.title + ' @ ' + job.company);
      console.log('   🔗 ' + job.application_url);
      console.log('   Source: ' + job.source + '\n');
    });
  }
  db.close();
});
