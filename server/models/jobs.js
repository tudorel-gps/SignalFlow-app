const db = require('../config/db.js');

class JobModel {
  static async getJobs(filters = {}) {
    // Dacă filters e null, folosim un obiect gol
    const safeFilters = filters || {};
    const searchTerm = safeFilters.search
      ? String(safeFilters.search).trim()
      : safeFilters.query
      ? String(safeFilters.query).trim()
      : '';
    const locationTerm = safeFilters.location ? String(safeFilters.location).trim() : '';

    return new Promise((resolve, reject) => {
      let sql = 'SELECT * FROM jobs';
      const conditions = [];
      const params = [];

      if (searchTerm) {
        conditions.push('(title LIKE ? OR company LIKE ? OR description LIKE ?)');
        params.push(`%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`);
      }

      if (locationTerm) {
        conditions.push('location LIKE ?');
        params.push(`%${locationTerm}%`);
      }

      if (conditions.length > 0) {
        sql += ' WHERE ' + conditions.join(' AND ');
      }

      sql += ' ORDER BY detected_at DESC LIMIT 100';

      db.all(sql, params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  static async countJobs() {
    return new Promise((resolve, reject) => {
      db.get('SELECT COUNT(*) AS count FROM jobs', (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row?.count || 0);
        }
      });
    });
  }

  static async clearJobs() {
    return new Promise((resolve, reject) => {
      db.run('DELETE FROM jobs', function(err) {
        if (err) reject(err);
        else resolve({ deleted: this.changes });
      });
    });
  }

  static async createJob(jobData) {
    const { title, company, location, link, salary, type, remote_percentage } = jobData;
    return new Promise((resolve, reject) => {
      const sql = `INSERT INTO jobs (title, company, location, link, salary, type, remote_percentage, detected_at) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`;
      db.run(sql, [title, company, location, link, salary, type, remote_percentage], function(err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, ...jobData });
      });
    });
  }
}

module.exports = JobModel;