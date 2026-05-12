const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const ProxyManager = require('../services/proxyManager');

puppeteer.use(StealthPlugin());

const WINDOWS_CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36';
const DEFAULT_ARGS = ['--no-sandbox', '--disable-setuid-sandbox'];
const proxyManager = new ProxyManager();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randomSleep = async (minMs = 2000, maxMs = 5000) => {
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  await sleep(delay);
};

const preparePage = async (page, acceptLanguage = 'en-US,en;q=0.9') => {
  await page.setUserAgent(WINDOWS_CHROME_UA);
  await page.setViewport({ width: 1366, height: 768 });
  await page.setExtraHTTPHeaders({ 'Accept-Language': acceptLanguage });
  await page.evaluateOnNewDocument((language) => {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
    });
    window.chrome = {
      runtime: {},
    };
    Object.defineProperty(navigator, 'languages', {
      get: () => [language.split(',')[0], 'en'],
    });
    Object.defineProperty(navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });
  }, acceptLanguage);
};

const scrapeLinkedIn = async (searchTerm, location, maxPages = 5) => {
  const proxy = proxyManager.getProxyForPuppeteer();
  let launchArgs = [...DEFAULT_ARGS];
  
  if (proxy) {
    const proxyArgs = proxyManager.getProxyArgs(proxy);
    launchArgs = [...launchArgs, ...proxyArgs];
    console.log(`--- LINKEDIN SCRAPER --- Using proxy: ${proxy.host}:${proxy.port}`);
  }

  const browser = await puppeteer.launch({ headless: false, args: launchArgs });
  const page = await browser.newPage();
  
  // Set proxy authentication if needed
  if (proxy && proxy.username && proxy.password) {
    await page.authenticate({ username: proxy.username, password: proxy.password });
  }
  
  await preparePage(page);

  const query = encodeURIComponent(searchTerm);
  const loc = encodeURIComponent(location || '');
  const url = `https://www.linkedin.com/jobs/search?keywords=${query}&location=${loc}&f_TP=1`;

  console.log(`--- LINKEDIN SCRAPER --- Starting: ${url} (max pages: ${maxPages})`);

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (err) {
    console.error(`--- LINKEDIN ERROR --- Navigation failed: ${err.message}`);
    await browser.close();
    return [];
  }

  const jobs = [];
  let currentPage = 0;
  let consecutiveEmptyPages = 0;

  while (currentPage < maxPages && consecutiveEmptyPages < 2) {
    try {
      await page.waitForSelector('ul.jobs-search__results-list li, .job-card-container, .jobs-search-results__list-item', { timeout: 15000 });
      console.log(`--- LINKEDIN PAGE ${currentPage} --- Jobs loaded, waiting for content...`);

      // Randomized delay between 2-5 seconds
      await randomSleep(2000, 5000);

      // Scroll to load more jobs
      await autoScroll(page, 8000);

      // Another randomized delay after scroll
      await randomSleep(1500, 3500);

      const pageJobs = await page.evaluate(() => {
        const results = [];
        try {
          document.querySelectorAll('ul.jobs-search__results-list li, .job-card-container').forEach((el) => {
            try {
              const titleEl = el.querySelector('h3.base-search-card__title, span.job-card-list__title, h3');
              const companyEl = el.querySelector('h4.base-search-card__subtitle, span.job-card-container__company-name, .job-card-container__company-name, .base-search-card__subtitle');
              const locationEl = el.querySelector('.job-card-container__metadata-item, .job-search-card__location, .job-card-list__location');
              const linkEl = el.querySelector('a.base-card__full-link, a.job-card-list__title, a[href]');
              
              if (titleEl && companyEl && linkEl) {
                results.push({
                  title: titleEl.innerText.trim(),
                  company: companyEl.innerText.trim(),
                  location: locationEl ? locationEl.innerText.trim() : '',
                  salary_min: null,
                  salary_max: null,
                  salary_interval: null,
                  application_url: linkEl.href,
                  source: 'linkedin',
                });
              }
            } catch (jobErr) {
              console.warn(`Job extraction error: ${jobErr.message}`);
            }
          });
        } catch (evalErr) {
          console.error(`Evaluation error: ${evalErr.message}`);
        }
        return results;
      });

      console.log(`--- LINKEDIN PAGE ${currentPage} --- Extracted ${pageJobs.length} jobs`);
      jobs.push(...pageJobs);

      if (pageJobs.length === 0) {
        consecutiveEmptyPages++;
        console.warn(`--- LINKEDIN PAGE ${currentPage} --- No jobs found (${consecutiveEmptyPages}/2 consecutive empty pages)`);
        if (consecutiveEmptyPages >= 2) {
          console.log(`--- LINKEDIN PAGINATION --- Stopping due to ${consecutiveEmptyPages} consecutive empty pages`);
          break;
        }
      } else {
        consecutiveEmptyPages = 0; // Reset counter when we find jobs
      }

      const nextButton = await page.$('button[aria-label="Next"], button[aria-label="Next page"], a[aria-label="Next"], a[aria-label="Next page"], .artdeco-pagination__button--next');
      if (!nextButton) {
        console.log(`--- LINKEDIN PAGINATION --- No next button found, stopping at page ${currentPage}`);
        break;
      }

      const isDisabled = await page.evaluate((button) => {
        return button.disabled || button.getAttribute('aria-disabled') === 'true' || button.classList.contains('disabled');
      }, nextButton).catch(() => false);

      if (isDisabled) {
        console.log(`--- LINKEDIN PAGINATION --- Next button is disabled, stopping at page ${currentPage}`);
        break;
      }

      try {
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {
            console.warn('Navigation timeout, continuing anyway');
          }),
          nextButton.click()
        ]);
        currentPage += 1;

        // Randomized delay after pagination click
        await randomSleep(2500, 4500);
      } catch (clickErr) {
        console.error(`--- LINKEDIN ERROR --- Failed to click next button: ${clickErr.message}`);
        break;
      }

    } catch (pageErr) {
      console.error(`--- LINKEDIN ERROR --- Page ${currentPage} processing failed: ${pageErr.message}`);
      break;
    }
  }

  console.log(`--- LINKEDIN SCRAPER --- Completed. Total jobs found: ${jobs.length}`);
  await browser.close();
  return jobs;
};

const getIndeedSettings = (location) => {
  const normalized = String(location || '').toLowerCase();
  const mappings = [
    { keys: ['berlin', 'germany'], baseUrl: 'https://de.indeed.com', language: 'de-DE' },
    { keys: ['london', 'uk', 'united kingdom', 'gb'], baseUrl: 'https://uk.indeed.com', language: 'en-GB' },
    { keys: ['paris', 'france'], baseUrl: 'https://fr.indeed.com', language: 'fr-FR' },
  ];

  for (const mapping of mappings) {
    if (mapping.keys.some((key) => normalized.includes(key))) {
      return mapping;
    }
  }

  return { baseUrl: 'https://www.indeed.com', language: 'en-US' };
};

const autoScroll = async (page, duration = 10000) => {
  const startTime = Date.now();
  let lastJobCount = 0;
  let noChangeCount = 0;

  while (Date.now() - startTime < duration) {
    const currentJobCount = await page.evaluate(() => {
      return document.querySelectorAll('.job_seen_beacon, .jobsearch-SerpJobCard').length;
    });

    if (currentJobCount === lastJobCount) {
      noChangeCount++;
      if (noChangeCount >= 3) break; // Stop if no new jobs loaded after 3 attempts
    } else {
      noChangeCount = 0;
      lastJobCount = currentJobCount;
    }

    await page.evaluate(() => {
      window.scrollBy(0, window.innerHeight);
    });
    await randomSleep(800, 1500);
  }

  console.log(`--- AUTO SCROLL --- Final job count: ${lastJobCount}`);
};

const scrapeIndeed = async (searchTerm, location, maxPages = 5) => {
  const proxy = proxyManager.getProxyForPuppeteer();
  let launchArgs = [...DEFAULT_ARGS];
  
  if (proxy) {
    const proxyArgs = proxyManager.getProxyArgs(proxy);
    launchArgs = [...launchArgs, ...proxyArgs];
    console.log(`--- INDEED SCRAPER --- Using proxy: ${proxy.host}:${proxy.port}`);
  }

  const browser = await puppeteer.launch({ headless: false, args: launchArgs });
  const page = await browser.newPage();
  
  // Set proxy authentication if needed
  if (proxy && proxy.username && proxy.password) {
    await page.authenticate({ username: proxy.username, password: proxy.password });
  }
  
  const { baseUrl, language } = getIndeedSettings(location);
  await preparePage(page, `${language},en;q=0.9`);

  const query = encodeURIComponent(searchTerm);
  const loc = encodeURIComponent(location || '');
  const url = `${baseUrl}/jobs?q=${query}&l=${loc}`;

  console.log(`--- INDEED SCRAPER --- Starting: ${url} (max pages: ${maxPages})`);
  
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (err) {
    console.error(`--- INDEED ERROR --- Navigation failed: ${err.message}`);
    await browser.close();
    return [];
  }

  const jobs = [];
  let currentPage = 0;
  let consecutiveEmptyPages = 0;

  while (currentPage < maxPages && consecutiveEmptyPages < 2) {
    try {
      // Wait for job listings to appear
      await page.waitForSelector('.job_seen_beacon, .jobsearch-SerpJobCard', { timeout: 15000 });
      console.log(`--- INDEED PAGE ${currentPage} --- Jobs loaded, waiting for content...`);
      
      // Add randomized delay between 2-5 seconds
      await randomSleep(2000, 5000);

      // Auto-scroll to load more jobs via infinite scroll
      await autoScroll(page, 8000);

      // Another randomized delay after scroll
      await randomSleep(1500, 3500);

      // Extract jobs from current page
      const pageJobs = await page.evaluate(() => {
        const results = [];
        try {
          document.querySelectorAll('.job_seen_beacon, .jobsearch-SerpJobCard').forEach((el) => {
            try {
              const titleEl = el.querySelector('h2.jobTitle span, .jobTitle span, h2');
              const companyEl = el.querySelector('.companyName, .company, span[data-testid="company-name"]');
              const locationEl = el.querySelector('.companyLocation, .location, span[data-testid="text-location"]');
              const salaryEl = el.querySelector('.salary-snippet-container, .salarySnippet, .salaryText');
              const linkEl = el.querySelector('a.jcs-JobTitle, a[href*="indeed.com/jobs"], a[data-jk]');
              
              if (titleEl && companyEl && linkEl) {
                const salaryText = salaryEl ? salaryEl.innerText.trim() : '';
                let salaryMin = null;
                let salaryMax = null;
                
                if (salaryText) {
                  const numbers = salaryText.match(/\d+[\d,]*/g);
                  if (numbers && numbers.length > 0) {
                    salaryMin = parseInt(numbers[0].replace(/,/g, ''), 10);
                    salaryMax = numbers.length > 1 ? parseInt(numbers[1].replace(/,/g, ''), 10) : salaryMin;
                  }
                }

                results.push({
                  title: titleEl.innerText.trim(),
                  company: companyEl.innerText.trim(),
                  location: locationEl ? locationEl.innerText.trim() : '',
                  salary_min: salaryMin,
                  salary_max: salaryMax,
                  salary_interval: 'yearly',
                  application_url: linkEl.href,
                  source: 'indeed',
                });
              }
            } catch (jobErr) {
              console.warn(`Job extraction error for element: ${jobErr.message}`);
            }
          });
        } catch (evalErr) {
          console.error(`Evaluation error during job extraction: ${evalErr.message}`);
        }
        return results;
      });

      console.log(`--- INDEED PAGE ${currentPage} --- Extracted ${pageJobs.length} jobs`);
      jobs.push(...pageJobs);

      if (pageJobs.length === 0) {
        consecutiveEmptyPages++;
        console.warn(`--- INDEED PAGE ${currentPage} --- No jobs found (${consecutiveEmptyPages}/2 consecutive empty pages)`);
        if (consecutiveEmptyPages >= 2) {
          console.log(`--- INDEED PAGINATION --- Stopping due to ${consecutiveEmptyPages} consecutive empty pages`);
          break;
        }
      } else {
        consecutiveEmptyPages = 0; // Reset counter when we find jobs
      }

      // Look for next button
      const nextButton = await page.$('a[aria-label="Next"], a[aria-label="Next page"], a[rel="next"], .np');
      
      if (!nextButton) {
        console.log(`--- INDEED PAGINATION --- No next button found, stopping at page ${currentPage}`);
        break;
      }

      // Check if next button is disabled
      const isDisabled = await page.evaluate((button) => {
        return button.disabled || button.getAttribute('aria-disabled') === 'true' || button.classList.contains('disabled');
      }, nextButton).catch(() => false);

      if (isDisabled) {
        console.log(`--- INDEED PAGINATION --- Next button is disabled, stopping at page ${currentPage}`);
        break;
      }

      // Click next button with error handling
      try {
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {
            console.warn('Navigation timeout, continuing anyway');
          }),
          nextButton.click()
        ]);
        currentPage += 1;
        
        // Randomized delay after pagination click
        await randomSleep(2500, 4500);
      } catch (clickErr) {
        console.error(`--- INDEED ERROR --- Failed to click next button: ${clickErr.message}`);
        break;
      }

    } catch (pageErr) {
      console.error(`--- INDEED ERROR --- Page ${currentPage} processing failed: ${pageErr.message}`);
      break;
    }
  }

  console.log(`--- INDEED SCRAPER --- Completed. Total jobs found: ${jobs.length}`);
  await browser.close();
  return jobs;
};

const scrapeJobs = async (searchTerm = '', location = '', maxPages = 5) => {
  console.log('--- SCRAPE JOBS --- Starting Puppeteer scraping:', searchTerm, location, `(max pages: ${maxPages})`);
  if (!searchTerm) {
    console.warn('--- SCRAPE JOBS --- No search term provided; aborting scraper');
    return [];
  }
  const jobs = [];
  
  // Scrape LinkedIn
  try {
    console.log('--- SCRAPE JOBS --- Starting LinkedIn scraper...');
    const linkedInJobs = await scrapeLinkedIn(searchTerm, location, maxPages);
    console.log(`--- SCRAPE JOBS --- LinkedIn returned ${linkedInJobs.length} jobs`);
    jobs.push(...linkedInJobs);
  } catch (err) {
    console.error(`--- SCRAPE JOBS --- LinkedIn scraper error: ${err.message || err}`);
    console.error(`--- SCRAPE JOBS --- LinkedIn stack: ${err.stack || 'No stack trace'}`);
  }
  
  await randomSleep(3000, 5000);
  
  // Scrape Indeed
  try {
    console.log('--- SCRAPE JOBS --- Starting Indeed scraper...');
    const indeedJobs = await scrapeIndeed(searchTerm, location, maxPages);
    console.log(`--- SCRAPE JOBS --- Indeed returned ${indeedJobs.length} jobs`);
    jobs.push(...indeedJobs);
  } catch (err) {
    console.error(`--- SCRAPE JOBS --- Indeed scraper error: ${err.message || err}`);
    console.error(`--- SCRAPE JOBS --- Indeed stack: ${err.stack || 'No stack trace'}`);
  }
  
  console.log(`--- SCRAPE JOBS --- Completed, found ${jobs.length} total jobs`);
  return jobs;
};

module.exports = { scrapeJobs };