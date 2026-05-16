const path = require('path');
const db = require(path.resolve(__dirname, '../config/db'));
const { scrapeJobs } = require(path.resolve(__dirname, '../scrapers/puppeteerStealthScraper'));
const JobModel = require(path.resolve(__dirname, '../models/jobs'));

const insertScrapedJobs = async (jobs) => {
  if (!Array.isArray(jobs) || jobs.length === 0) return;

  const stmt = db.prepare(`INSERT OR IGNORE INTO jobs (
    job_id, title, company, location, description, job_type,
    salary_min, salary_max, salary_interval, posted_date,
    application_url, source_url, source, is_remote,
    detected_at, confidence_score, signal_type, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`);

  for (const job of jobs) {
    stmt.run([
      job.job_id || `${job.source || 'scrape'}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      job.title || '',
      job.company || '',
      job.location || '',
      job.description || '',
      job.job_type || '',
      job.salary_min || null,
      job.salary_max || null,
      job.salary_interval || null,
      job.posted_date || null,
      job.application_url || job.source_url || '',
      job.source_url || job.application_url || '',
      job.source || 'unknown',
      job.is_remote ? 1 : 0,
      job.detected_at || new Date().toISOString(),
      job.confidence_score || null,
      job.signal_type || null
    ]);
  }

  stmt.finalize();
};

const startHunt = async (req, res) => {
  const logs = [];
  try {
    const searchTerm = req.body.query || '';
    const location = req.body.location || '';
    logs.push({ timestamp: new Date().toISOString(), message: `Scraper pornit cu termeni: "${searchTerm}" in "${location}"`, type: 'info' });
    console.log('--- SCRAPE START ---', searchTerm, location);

    let jobs = [];

    try {
      logs.push({ timestamp: new Date().toISOString(), message: 'Connecting to LinkedIn/Indeed...', type: 'info' });
      // Scrape up to 5 pages for comprehensive results
      jobs = await scrapeJobs(searchTerm, location, 5);
      logs.push({ timestamp: new Date().toISOString(), message: `Scraping completed - Found ${jobs.length} jobs across multiple pages`, type: 'success' });
      console.log(`--- SCRAPE RESULT --- found ${jobs.length} jobs`);
    } catch (scrapeError) {
      logs.push({ timestamp: new Date().toISOString(), message: `Scraping error: ${scrapeError.message || 'Unknown error'}`, type: 'error' });
      console.error('--- SCRAPE FAILED ---', scrapeError);
    }

    if (jobs.length > 0) {
      logs.push({ timestamp: new Date().toISOString(), message: `Salvare in baza de date: ${jobs.length} joburi...`, type: 'info' });
      await insertScrapedJobs(jobs);
      logs.push({ timestamp: new Date().toISOString(), message: `Salvare completa: ${jobs.length} joburi stocate`, type: 'success' });
      console.log(`--- DB INSERT --- saved ${jobs.length} scraped jobs`);
    }

    return res.status(200).json({ 
      success: true,
      message: 'Vanătoarea a pornit!', 
      term: searchTerm,
      location: location,
      jobsFound: jobs.length,
      logs: logs
    });

  } catch (error) {
    logs.push({ timestamp: new Date().toISOString(), message: `Eroare critica: ${error.message || 'Unknown error'}`, type: 'error' });
    console.error('--- ERROR ---', error.message || error);
    return res.status(500).json({
      success: false,
      error: 'Failed to process request. Please try again.',
      logs: logs
    });
  }
};

const getJobs = async (req, res) => {
  try {
    const queryFilter = req.query.query || req.query.search || '';
    const jobs = await JobModel.getJobs({ query: queryFilter });
    
    res.json({
      success: true,
      data: {
        jobs: jobs || [],
        total: (jobs || []).length,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching jobs:', error.message || error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch jobs',
      data: {
        jobs: [],
        total: 0,
        timestamp: new Date().toISOString()
      }
    });
  }
};

const getStatus = async (req, res) => {
  try {
    const count = await JobModel.countJobs();
    return res.json({
      success: true,
      data: {
        isRunning: false,
        resultsCount: count
      }
    });
  } catch (error) {
    console.error('Error fetching hunt status:', error.message || error);
    return res.status(500).json({
      success: false,
      error: 'Could not retrieve hunt status'
    });
  }
};

const clearJobs = async (req, res) => {
  try {
    await JobModel.clearJobs();
    return res.json({
      success: true,
      message: 'Jobs cleared'
    });
  } catch (error) {
    console.error('Error clearing jobs:', error.message || error);
    return res.status(500).json({
      success: false,
      error: 'Could not clear jobs'
    });
  }
};

// Alias endpoint for frontend compatibility
const getResults = async (req, res) => {
  return getJobs(req, res);
};

module.exports = { startHunt, getJobs, getResults, getStatus, clearJobs };
