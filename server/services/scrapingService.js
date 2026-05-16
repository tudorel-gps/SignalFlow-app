const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const { pool } = require('../index');

let stealthScraper = null;
try {
  stealthScraper = require('../scrapers/puppeteerStealthScraper');
} catch (err) {
  console.warn('Stealth scraper module not available:', err.message);
}

class ScrapingService {
  constructor() {
    this.scrapingInterval = process.env.SCRAPING_INTERVAL_MINUTES || 30;
    this.maxConcurrentScrapes = process.env.MAX_CONCURRENT_SCRAPE || 5;
    this.activeScrapes = new Map();
  }

  // Main scraping orchestrator
  async startScraping() {
    console.log('Starting SignalFlow job scraping service...');
    
    // Get all monitored companies
    const monitoredCompanies = await this.getMonitoredCompanies();
    
    // Group by domain to avoid duplicate scraping
    const domainGroups = this.groupCompaniesByDomain(monitoredCompanies);
    
    // Scrape each domain group
    for (const [domain, companies] of domainGroups) {
      if (this.activeScrapes.size >= this.maxConcurrentScrapes) {
        await this.waitForScrapeSlot();
      }
      
      this.scrapeDomain(domain, companies);
    }
  }

  // Get all active monitored companies
  async getMonitoredCompanies() {
    const query = `
      SELECT mc.*, c.name as customer_name, u.email as user_email
      FROM monitored_companies mc
      JOIN companies c ON mc.company_id = c.id
      JOIN users u ON mc.user_id = u.id
      WHERE mc.is_active = true AND c.is_active = true AND u.is_active = true
    `;
    
    const result = await pool.query(query);
    return result.rows;
  }

  // Group companies by domain for efficient scraping
  groupCompaniesByDomain(companies) {
    const domainGroups = new Map();
    
    companies.forEach(company => {
      const domain = company.target_domain || this.extractDomainFromName(company.target_company_name);
      if (!domainGroups.has(domain)) {
        domainGroups.set(domain, []);
      }
      domainGroups.get(domain).push(company);
    });
    
    return domainGroups;
  }

  // Extract domain from company name (fallback)
  extractDomainFromName(companyName) {
    return companyName.toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[^a-z0-9]/g, '')
      + '.com';
  }

  // Scrape jobs for a specific domain
  async scrapeDomain(domain, companies) {
    const scrapeId = `${domain}_${Date.now()}`;
    this.activeScrapes.set(scrapeId, { domain, companies, startTime: Date.now() });
    
    try {
      console.log(`Starting scrape for domain: ${domain}`);
      const startTime = Date.now();
      
      const jobs = stealthScraper
        ? await this.scrapeWithStealthPuppeteer(domain, companies)
        : await this.scrapeWithJobSpy(domain, companies);
      
      // Process and store jobs
      await this.processJobs(jobs, companies);
      
      // Log success
      await this.logScrapingResult(domain, 'success', jobs.length, jobs.length, Date.now() - startTime);
      
      console.log(`Successfully scraped ${jobs.length} jobs for ${domain}`);
      
    } catch (error) {
      console.error(`Error scraping ${domain}:`, error);
      await this.logScrapingResult(domain, 'failed', 0, 0, Date.now() - Date.now(), error.message);
    } finally {
      this.activeScrapes.delete(scrapeId);
    }
  }

  // Use JobSpy Python library for scraping
  async scrapeWithJobSpy(domain, companies) {
    return new Promise((resolve, reject) => {
      // Create Python script
      const pythonScript = this.createPythonScript(domain, companies);
      
      // Write script to temporary file
      const scriptPath = path.join(__dirname, '../temp', `scrape_${domain.replace(/\./g, '_')}.py`);
      
      fs.writeFile(scriptPath, pythonScript)
        .then(() => {
          // Execute Python script
          const pythonCommand = process.env.PYTHON_COMMAND || 'python';
          const python = spawn(pythonCommand, [scriptPath], {
            env: { ...process.env, PYTHONUNBUFFERED: '1' }
          });
          let data = '';
          let error = '';
          
          python.stdout.on('data', (chunk) => {
            data += chunk.toString();
          });
          
          python.stderr.on('data', (chunk) => {
            error += chunk.toString();
          });
          
          python.on('close', (code) => {
            // Clean up temp file
            fs.unlink(scriptPath).catch(() => {});
            
            if (code !== 0) {
              reject(new Error(`Python script failed: ${error}`));
              return;
            }
            
            try {
              const jobs = JSON.parse(data);
              resolve(jobs);
            } catch (parseError) {
              reject(new Error(`Failed to parse Python output: ${parseError.message}`));
            }
          });
          
          python.on('error', (err) => {
            fs.unlink(scriptPath).catch(() => {});
            reject(new Error(`Failed to execute Python: ${err.message}`));
          });
        })
        .catch(reject);
    });
  }

  async scrapeWithStealthPuppeteer(domain, companies) {
    if (!stealthScraper || !stealthScraper.scrapeJobs) {
      return this.scrapeWithJobSpy(domain, companies);
    }

    const keywords = companies.flatMap((c) => c.monitoring_keywords || []);
    const uniqueKeywords = [...new Set(keywords)].slice(0, 3);
    const searchTerm = uniqueKeywords.length > 0 ? uniqueKeywords.join(' OR ') : 'Junior Developer';
    const location = process.env.SCRAPER_LOCATION || 'London';

    try {
      const jobs = await stealthScraper.scrapeJobs(searchTerm, location);
      return Array.isArray(jobs) ? jobs : [];
    } catch (err) {
      console.warn('Stealth scraper failed, falling back to JobSpy:', err.message || err);
      return this.scrapeWithJobSpy(domain, companies);
    }
  }

  // Create Python script for JobSpy
  createPythonScript(domain, companies) {
    const keywords = companies.flatMap(c => c.monitoring_keywords || []);
    const uniqueKeywords = [...new Set(keywords)];
    
    return `
import json
import sys
import random
import inspect
import asyncio
from jobspy import scrape_jobs

try:
    from jobspy import close_browser
except ImportError:
    close_browser = None

USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.6045.117 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.5993.90 Safari/537.36'
]

def get_user_agent():
    return random.choice(USER_AGENTS)

def sleep_random():
    delay_ms = random.randint(2000, 5000)
    time.sleep(delay_ms / 1000)

try:
    def scrape_domain_jobs():
        try:
            user_agent = get_user_agent()
            print(f"Using user agent: {user_agent}", file=sys.stderr)
            sleep_random()
            jobs = scrape_jobs(
                site_name=["linkedin", "indeed", "glassdoor", "zip_recruiter"],
                search_term="${uniqueKeywords.join(' OR ')}",
                location="",  # Search all locations
                results_wanted=50,
                hours_old=72,
                country_indeed='USA',
                user_agent=user_agent,
                webdriver=False
            )

            filtered_jobs = []
            for _, job in jobs.iterrows():
                job_title = str(job.get('title', '')).lower()
                company_name = str(job.get('company', '')).lower()
                description = str(job.get('description', '')).lower()

                if any(keyword.lower() in job_title or \
                       keyword.lower() in company_name or \
                       keyword.lower() in description \
                       for keyword in ${JSON.stringify(uniqueKeywords)}):
                    filtered_jobs.append({
                        'title': job.get('title'),
                        'company': job.get('company'),
                        'location': job.get('location'),
                        'job_type': job.get('job_type'),
                        'description': job.get('description'),
                        'posted_date': str(job.get('posted_date')),
                        'application_url': job.get('job_url'),
                        'salary_min': job.get('min_amount'),
                        'salary_max': job.get('max_amount'),
                        'source': job.get('site')
                    })

            print(json.dumps(filtered_jobs))
        except Exception as inner_error:
            print(json.dumps({'error': str(inner_error)}))
            sys.exit(1)
        finally:
            if close_browser:
                try:
                    cleanup_result = close_browser()
                    if inspect.isawaitable(cleanup_result):
                        asyncio.run(cleanup_result)
                except Exception as cleanup_error:
                    print(f"Warning: close_browser failed: {cleanup_error}", file=sys.stderr)

    if __name__ == "__main__":
        scrape_domain_jobs()
except Exception as e:
    print(json.dumps({'error': str(e)}))
    sys.exit(1)
`;
  }

  // Process and store scraped jobs
  async processJobs(jobs, companies) {
    for (const job of jobs) {
      try {
        // Determine department and seniority from job title
        const { department, seniority } = this.analyzeJobTitle(job.title);
        
        // Check if job already exists
        const existingJob = await this.findExistingJob(job);
        
        if (existingJob) {
          // Update existing job
          await this.updateJob(existingJob.id, job);
        } else {
          // Insert new job
          await this.insertJob(job, department, seniority);
        }
        
        // Check for signals
        await this.checkForSignals(job, companies);
        
      } catch (error) {
        console.error(`Error processing job ${job.title}:`, error);
      }
    }
  }

  // Analyze job title to extract department and seniority
  analyzeJobTitle(title) {
    const titleLower = title.toLowerCase();
    
    // Department detection
    const departments = {
      'sales': ['sales', 'account executive', 'business development', 'revenue'],
      'marketing': ['marketing', 'growth', 'content', 'seo', 'ppc', 'social media'],
      'engineering': ['engineer', 'developer', 'programmer', 'software', 'full stack'],
      'product': ['product', 'product manager', 'product owner'],
      'operations': ['operations', 'ops', 'support', 'customer success'],
      'hr': ['hr', 'human resources', 'recruiter', 'talent'],
      'finance': ['finance', 'accounting', 'controller', 'cfo']
    };
    
    let department = 'other';
    for (const [dept, keywords] of Object.entries(departments)) {
      if (keywords.some(keyword => titleLower.includes(keyword))) {
        department = dept;
        break;
      }
    }
    
    // Seniority detection
    const seniorityLevels = {
      'executive': ['ceo', 'cto', 'cfo', 'chief', 'president', 'vp', 'vice president'],
      'senior': ['senior', 'sr', 'lead', 'principal', 'head', 'director'],
      'mid': ['mid', 'associate', 'regular'],
      'entry': ['junior', 'jr', 'entry', 'intern', 'trainee']
    };
    
    let seniority = 'mid';
    for (const [level, keywords] of Object.entries(seniorityLevels)) {
      if (keywords.some(keyword => titleLower.includes(keyword))) {
        seniority = level;
        break;
      }
    }
    
    return { department, seniority };
  }

  // Find existing job by external ID and source
  async findExistingJob(job) {
    const externalId = this.generateExternalId(job);
    const query = `
      SELECT id FROM job_listings 
      WHERE external_id = $1 AND source = $2
    `;
    
    const result = await pool.query(query, [externalId, job.source]);
    return result.rows[0] || null;
  }

  // Generate external ID for job
  generateExternalId(job) {
    const base = `${job.company}_${job.title}_${job.location}`;
    return Buffer.from(base).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, 50);
  }

  // Insert new job
  async insertJob(job, department, seniority) {
    const externalId = this.generateExternalId(job);
    const query = `
      INSERT INTO job_listings (
        external_id, source, title, company_name, company_domain,
        location, job_type, department, seniority_level,
        salary_min, salary_max, description, posted_date, application_url
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (external_id, source) DO NOTHING
      RETURNING id
    `;
    
    const values = [
      externalId,
      job.source,
      job.title,
      job.company,
      this.extractDomainFromName(job.company),
      job.location,
      job.job_type,
      department,
      seniority,
      job.salary_min || null,
      job.salary_max || null,
      job.description || '',
      job.posted_date || new Date().toISOString(),
      job.application_url || ''
    ];
    
    await pool.query(query, values);
  }

  // Update existing job
  async updateJob(jobId, job) {
    const query = `
      UPDATE job_listings 
      SET title = $1, location = $2, salary_min = $3, salary_max = $4,
          description = $5, application_url = $6, updated_at = CURRENT_TIMESTAMP
      WHERE id = $7
    `;
    
    await pool.query(query, [
      job.title,
      job.location,
      job.salary_min,
      job.salary_max,
      job.description,
      job.application_url,
      jobId
    ]);
  }

  // Check for signals based on new jobs
  async checkForSignals(job, companies) {
    // Get signal types
    const signalTypes = await this.getSignalTypes();
    
    for (const company of companies) {
      for (const signalType of signalTypes) {
        const signal = await this.detectSignal(job, company, signalType);
        if (signal) {
          await this.createSignal(signal, company, signalType);
        }
      }
    }
  }

  // Get all active signal types
  async getSignalTypes() {
    const query = 'SELECT * FROM signal_types WHERE is_active = true';
    const result = await pool.query(query);
    return result.rows;
  }

  // Detect if job matches signal type
  async detectSignal(job, company, signalType) {
    const rules = signalType.detection_rules;
    const { department, seniority } = this.analyzeJobTitle(job.title);
    
    // Check various signal detection rules
    switch (signalType.name) {
      case 'Executive Hire':
        return seniority === 'executive' && this.matchesKeywords(job.title, rules.keywords);
        
      case 'Sales Team Expansion':
        return department === 'sales' && await this.checkHiringVelocity(company.target_domain, 'sales', rules.min_hires, rules.timeframe_days);
        
      case 'Marketing Team Expansion':
        return department === 'marketing' && await this.checkHiringVelocity(company.target_domain, 'marketing', rules.min_hires, rules.timeframe_days);
        
      case 'Engineering Team Expansion':
        return department === 'engineering' && await this.checkHiringVelocity(company.target_domain, 'engineering', rules.min_hires, rules.timeframe_days);
        
      case 'Technology Adoption':
        return this.matchesKeywords(job.description, rules.keywords);
        
      default:
        return false;
    }
  }

  // Check if text matches keywords
  matchesKeywords(text, keywords) {
    if (!keywords || !Array.isArray(keywords)) return false;
    const textLower = (text || '').toLowerCase();
    return keywords.some(keyword => textLower.includes(keyword.toLowerCase()));
  }

  // Check hiring velocity for a department
  async checkHiringVelocity(domain, department, minHires, timeframeDays) {
    const query = `
      SELECT COUNT(*) as job_count
      FROM job_listings
      WHERE company_domain = $1
        AND department = $2
        AND posted_date >= NOW() - INTERVAL '${timeframeDays} days'
    `;
    
    const result = await pool.query(query, [domain, department]);
    return parseInt(result.rows[0].job_count) >= minHires;
  }

  // Create signal in database
  async createSignal(signalData, company, signalType) {
    const query = `
      INSERT INTO signals (
        monitored_company_id, signal_type_id, title, description,
        confidence_score, priority_level, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `;
    
    const values = [
      company.id,
      signalType.id,
      signalData.title || signalType.name,
      signalData.description || '',
      signalData.confidence || 0.8,
      signalType.priority_level,
      signalData.metadata || {}
    ];
    
    const result = await pool.query(query, values);
    const signalId = result.rows[0].id;
    
    // Trigger notifications
    await this.triggerNotifications(signalId, company.user_id);
  }

  // Trigger notifications for new signal
  async triggerNotifications(signalId, userId) {
    // This would integrate with the notification service
    console.log(`Triggering notifications for signal ${signalId} to user ${userId}`);
  }

  // Log scraping results
  async logScrapingResult(source, status, jobsFound, jobsProcessed, durationMs, error = null) {
    const query = `
      INSERT INTO scraping_logs (source, status, jobs_found, jobs_processed, duration_ms, errors)
      VALUES ($1, $2, $3, $4, $5, $6)
    `;
    
    const errors = error ? { message: error } : null;
    await pool.query(query, [source, status, jobsFound, jobsProcessed, durationMs, errors]);
  }

  // Wait for available scrape slot
  async waitForScrapeSlot() {
    return new Promise(resolve => {
      const checkSlot = () => {
        if (this.activeScrapes.size < this.maxConcurrentScrapes) {
          resolve();
        } else {
          setTimeout(checkSlot, 1000);
        }
      };
      checkSlot();
    });
  }

  // Start scheduled scraping
  startScheduledScraping() {
    // Run immediately on start
    this.startScraping();
    
    // Then run on schedule
    setInterval(() => {
      this.startScraping();
    }, this.scrapingInterval * 60 * 1000);
  }
}

module.exports = ScrapingService;
