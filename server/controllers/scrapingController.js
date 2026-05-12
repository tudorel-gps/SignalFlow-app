const express = require('express');
const router = express.Router();
const ScrapingService = require('../services/scrapingService');

const scrapingService = new ScrapingService();

// Get scraping status
router.get('/status', async (req, res) => {
  try {
    const { pool } = require('../index');
    
    // Get recent scraping logs
    const query = `
      SELECT * FROM scraping_logs 
      ORDER BY scraped_at DESC 
      LIMIT 10
    `;
    
    const result = await pool.query(query);
    
    res.json({
      status: 'active',
      activeScrapes: scrapingService.activeScrapes.size,
      recentLogs: result.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Trigger manual scrape
router.post('/trigger', async (req, res) => {
  try {
    const { domain, companies } = req.body;
    
    if (!domain) {
      return res.status(400).json({ error: 'Domain is required' });
    }
    
    // Start scraping for specific domain
    await scrapingService.scrapeDomain(domain, companies || []);
    
    res.json({ message: 'Scraping triggered successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get scraping statistics
router.get('/stats', async (req, res) => {
  try {
    const { pool } = require('../index');
    
    // Get scraping statistics
    const query = `
      SELECT 
        source,
        COUNT(*) as total_scrapes,
        COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_scrapes,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_scrapes,
        SUM(jobs_found) as total_jobs_found,
        SUM(jobs_processed) as total_jobs_processed,
        AVG(duration_ms) as avg_duration_ms
      FROM scraping_logs
      WHERE scraped_at >= NOW() - INTERVAL '7 days'
      GROUP BY source
      ORDER BY total_scrapes DESC
    `;
    
    const result = await pool.query(query);
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
