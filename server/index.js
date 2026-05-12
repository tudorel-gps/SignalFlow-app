const express = require('express');
const cors = require('cors');
const axios = require('axios');
const RSSParser = require('rss-parser');

const app = express();
const PORT = 3001;

// IMPORTANT: Middleware imediat după app = express()
app.use(express.json());
app.use(cors({
  origin: 'http://localhost:3000',
  credentials: true
}));

// POST /api/scrape route - cu rss-parser pentru parsare corectă
app.post('/api/scrape', async (req, res) => {
  const { searchTerm } = req.body;
  
  console.log('Căutare pentru:', searchTerm);
  
  try {
    // Încercăm RSS feed de la We Work Remotely
    const response = await axios.get(`https://weworkremotely.com/remote-jobs.rss`);
    
    console.log('Răspuns RSS brut:', response.data);
    
    // Parsăm XML RSS cu rss-parser
    const parser = new RSSParser();
    const feed = await parser.parseString(response.data);
    
    let jobsData = [];
    
    if (feed && feed.items) {
      jobsData = feed.items.map((item, index) => {
        // Extragem titlu și companie
        let title = item.title || 'Unknown Position';
        let company = item.creator || 'Unknown Company';
        
        // Verificăm dacă titlul conține ':' pentru a separa compania
        if (title.includes(':')) {
          const [companyPart, titlePart] = title.split(':').map(part => part.trim());
          company = companyPart[0] || 'Unknown Company';
          title = titlePart[1] || title;
        }
        
        // Creăm obiect job corect
        const jobObject = {
          title: title.trim(),
          company: company.trim(),
          location: 'Remote',
          salary: 'N/A',
          posted_date: new Date().toISOString(),
          description: item.contentSnippet || 'Job found via RSS parsing'
        };
        
        return jobObject;
      });
    }
    
    console.log('Joburi găsite:', jobsData.length);
    console.log('Tip finalJobsData:', typeof jobsData);
    console.log('Primul job trimis:', jobsData[0]);
    
    // Trimitem rezultatele ca array de obiecte - format JSON corect
    res.json({ success: true, jobs: jobsData });
    
  } catch (error) {
    console.error('Eroare la scraping:', error.message);
    
    // Dacă eroare, trimim array gol
    res.json({ success: true, jobs: [] });
  }
});

// GET /api/jobs route
app.get('/api/jobs', (req, res) => {
  res.json({ jobs: [] });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
