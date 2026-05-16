const sqlite3 = require('sqlite3');
const path = require('path');
const fs = require('fs');

// SQLite database configuration
const configuredDbFile = process.env.DB_FILE || 'server/database/jobs.sqlite';
const dbPath = path.isAbsolute(configuredDbFile)
  ? configuredDbFile
  : path.resolve(__dirname, '..', configuredDbFile);

const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Create database connection
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('--- DB CONNECTION FAILED ---', err.message);
  } else {
    console.log('--- DB SUCCESS --- SQLite database connected at:', dbPath);
    
    // Create jobs table if it doesn't exist
    db.exec(`
      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        company TEXT NOT NULL,
        location TEXT,
        description TEXT,
        job_type TEXT,
        salary_min INTEGER,
        salary_max INTEGER,
        salary_interval TEXT,
        posted_date TEXT,
        application_url TEXT,
        source_url TEXT,
        source TEXT NOT NULL,
        is_remote BOOLEAN DEFAULT FALSE,
        detected_at TEXT DEFAULT CURRENT_TIMESTAMP,
        confidence_score REAL,
        signal_type TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE INDEX IF NOT EXISTS idx_jobs_source ON jobs(source);
      CREATE INDEX IF NOT EXISTS idx_jobs_company ON jobs(company);
      CREATE INDEX IF NOT EXISTS idx_jobs_detected_at ON jobs(detected_at);
      CREATE INDEX IF NOT EXISTS idx_jobs_salary_min ON jobs(salary_min);
      CREATE INDEX IF NOT EXISTS idx_jobs_job_id ON jobs(job_id);
    `, (err) => {
      if (err) {
        console.error('--- ERROR creating table ---', err.message);
      } else {
        console.log('--- SUCCESS --- Jobs table created/verified');
        db.exec(`ALTER TABLE jobs ADD COLUMN source_url TEXT;`, (alterErr) => {
          if (alterErr && !alterErr.message.includes('duplicate column name')) {
            console.error('--- ERROR adding source_url column ---', alterErr.message);
          }

          db.run(`DELETE FROM jobs WHERE source_url LIKE 'https://example.com/%' OR application_url LIKE 'https://example.com/%' OR job_id LIKE 'seed_job_%';`, (cleanupErr) => {
            if (cleanupErr) {
              console.error('--- ERROR removing legacy seed jobs ---', cleanupErr.message);
            } else {
              console.log('--- INFO --- Legacy mock seed jobs removed from database');
            }
          });
        });
      }
    });
  }
});

module.exports = db;