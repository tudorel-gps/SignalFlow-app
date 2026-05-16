const express = require('express');
const cors = require('cors');
const Parser = require('rss-parser');
const axios = require('axios');
const { execSync } = require('child_process');

const parser = new Parser({ customFields: { item: ['content:encoded', ['media:content', '@url']] } });
const app = express();

// REAL browser User-Agent to prevent blocks
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// CORS: accept only requests coming from the frontend
app.use(
  cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true
  })
);

// In-memory cache for all jobs
let jobCache = [];
let cacheLastUpdated = null;
let sourceStats = {};

// RSS Feed sources (grouped & labeled)
const RSS_FEEDS = [
  { url: 'https://weworkremotely.com/remote-jobs.rss', source: 'WWR' },
  {
    url: 'https://weworkremotely.com/categories/remote-marketing-jobs.rss',
    source: 'WWR_Marketing'
  },
  { url: 'https://remotist.io/rss.xml', source: 'Remotist' },
  { url: 'https://remotive.com/api/remote-jobs/feed', source: 'Remotive_SoftwareDev' },
  { url: 'https://remoteok.com/remote-jobs.rss', source: 'RemoteOK' },
  { url: 'https://remoteleaf.com/feed', source: 'RemoteLeaf' },
  { url: 'https://dribbble.com/jobs.rss', source: 'Dribbble_Design' },
  { url: 'https://stackoverflow.com/jobs/feed', source: 'StackOverflow' }
];

// Headers to bypass blocks
const fetchHeaders = {
  'User-Agent': BROWSER_USER_AGENT,
  Accept: 'application/rss+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  DNT: '1',
  Connection: 'keep-alive',
  'Upgrade-Insecure-Requests': '1'
};

function freePort5000() {
  try {
    // -k: kill the process listening on the port
    execSync('fuser -k 5000/tcp', { stdio: 'ignore' });
    // Port freed successfully
    console.log('Port 5000 freed (fuser -k 5000/tcp)');
  } catch {
    // Non-fatal: fuser might not exist or the port might already be free.
    console.log('ℹ️  Unable to run fuser or port was not occupied. Continuing...');
  }
}

/**
 * Load all RSS feeds in parallel.
 * Uses Promise.allSettled so one failing feed does not break the whole cache.
 */
async function loadJobCache() {
  jobCache = [];
  sourceStats = {};

  const fetchPromises = RSS_FEEDS.map(async ({ url, source }) => {
    try {
      const response = await axios.get(url, {
        headers: fetchHeaders,
        timeout: 12000
      });

      // rss-parser can return different structures (RSS vs Atom)
      const feed = await parser.parseString(response.data);

      // Extract items in a robust way
      const jobs =
        feed.items ||
        feed.entry ||
        (feed.feed && (feed.feed.items || feed.feed.entry)) ||
        [];

      const jobCount = Array.isArray(jobs) ? jobs.length : 0;

      return {
        status: 'success',
        source,
        jobs: Array.isArray(jobs) ? jobs : [],
        count: jobCount
      };
    } catch (error) {
      return {
        status: 'error',
        source,
        jobs: [],
        count: 0,
        error: error?.message
      };
    }
  });

  const results = await Promise.allSettled(fetchPromises);

  results.forEach((result) => {
    if (result.status !== 'fulfilled') return;

    const { source, jobs, count, status } = result.value;

    if (status === 'success' && Array.isArray(jobs) && jobs.length > 0) {
      // Add source tag to each job and enrich a short description
      const jobsWithSource = jobs.map((item) => {
        const rawHtml = item.content || item.contentSnippet || '';
        const cleanText = rawHtml.replace(/<[^>]*>/g, '').trim();

        return {
          ...item,
          source,
          shortDescription: cleanText.substring(0, 120) + '...'
        };
      });

      jobCache.push(...jobsWithSource);
      sourceStats[source] = count;
    } else if (status === 'error') {
      sourceStats[source] = 0;
    }
  });

  cacheLastUpdated = new Date().toLocaleTimeString();
}

/**
 * Main API endpoint: search and filter jobs.
 * Rules:
 * 1) Empty search -> return ALL jobs
 * 2) Search -> match title OR content
 * 3) If the query contains "junior", filter out Senior roles from titles
 */
app.get('/api/jobs', (req, res) => {
  const { search } = req.query;
  const query = search ? search.trim().toLowerCase() : '';

  let filteredJobs = jobCache;

  if (query) {
    // STEP 1: Filter by search term (title OR description)
    filteredJobs = jobCache.filter((job) => {
      const titleLower = (job.title || '').toLowerCase();
      const contentLower = (job.content || '').toLowerCase();
      return titleLower.includes(query) || contentLower.includes(query);
    });

    // STEP 2: Apply "Senior Shield" ONLY if user searched for "junior"
    const queryHasJunior = /junior|entry.?level|intern|graduate|trainee/i.test(query);
    if (queryHasJunior) {
      filteredJobs = filteredJobs.filter((job) => {
        const titleLower = (job.title || '').toLowerCase();
        const hasSeniorKeyword =
          /senior|lead|staff|principal|manager|head|director|devops/i.test(titleLower);
        return !hasSeniorKeyword;
      });
    }
  }

  res.json(filteredJobs);
});

// Simple status endpoint
app.get('/api/status', (req, res) => {
  res.json({ status: 'ok', message: 'Backend-ul funcționează cu succes' });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    cachedJobs: jobCache.length,
    sources: sourceStats,
    lastUpdated: cacheLastUpdated
  });
});

/**
 * Start server and load cache on startup
 */
(async () => {
  freePort5000();

  await loadJobCache();

  app.listen(5000, () => {
    console.log('🚀 SERVER READY');
    console.log('   API Endpoint: http://localhost:5000/api/jobs');
    console.log('   Status: http://localhost:5000/api/status');
    console.log('   Health Check: http://localhost:5000/api/health');
  });
})();

