const { pool } = require('../index');

class SignalDetectionService {
  constructor() {
    this.signalRules = new Map();
    this.initializeSignalRules();
  }

  // Initialize signal detection rules
  initializeSignalRules() {
    this.signalRules.set('Executive Hire', {
      keywords: ['ceo', 'cto', 'cfo', 'chief', 'president', 'vp', 'vice president', 'director', 'head'],
      seniority: ['executive'],
      departments: ['all'],
      confidence: 0.9,
      priority: 1
    });

    this.signalRules.set('Sales Team Expansion', {
      minHires: 5,
      timeframeDays: 30,
      departments: ['sales'],
      confidence: 0.8,
      priority: 1
    });

    this.signalRules.set('Marketing Team Expansion', {
      minHires: 5,
      timeframeDays: 30,
      departments: ['marketing'],
      confidence: 0.7,
      priority: 2
    });

    this.signalRules.set('Engineering Team Expansion', {
      minHires: 10,
      timeframeDays: 30,
      departments: ['engineering'],
      confidence: 0.7,
      priority: 2
    });

    this.signalRules.set('Funding Round', {
      keywords: ['series a', 'series b', 'series c', 'funding', 'investment', 'raise', 'venture', 'seed'],
      confidence: 0.9,
      priority: 1
    });

    this.signalRules.set('Technology Adoption', {
      keywords: ['salesforce', 'hubspot', 'slack', 'aws', 'azure', 'google cloud', 'microsoft', 'adobe', 'zoom'],
      confidence: 0.6,
      priority: 2
    });

    this.signalRules.set('Office Expansion', {
      keywords: ['office', 'location', 'remote', 'hybrid', 'opening', 'expansion'],
      confidence: 0.5,
      priority: 3
    });

    this.signalRules.set('Product Launch Hiring', {
      keywords: ['product', 'launch', 'initiative', 'new', 'rollout'],
      minHires: 3,
      timeframeDays: 14,
      confidence: 0.6,
      priority: 2
    });
  }

  // Main signal detection orchestrator
  async detectSignals(jobListing, monitoredCompany) {
    const detectedSignals = [];
    
    // Get all active signal types
    const signalTypes = await this.getSignalTypes();
    
    for (const signalType of signalTypes) {
      const signal = await this.detectSignalType(jobListing, monitoredCompany, signalType);
      if (signal) {
        detectedSignals.push(signal);
      }
    }
    
    return detectedSignals;
  }

  // Detect specific signal type
  async detectSignalType(jobListing, monitoredCompany, signalType) {
    const rule = this.signalRules.get(signalType.name);
    if (!rule) return null;

    let detectedSignal = null;
    let confidence = 0;

    switch (signalType.name) {
      case 'Executive Hire':
        detectedSignal = await this.detectExecutiveHire(jobListing, monitoredCompany, rule);
        break;
      case 'Sales Team Expansion':
        detectedSignal = await this.detectTeamExpansion(jobListing, monitoredCompany, 'sales', rule);
        break;
      case 'Marketing Team Expansion':
        detectedSignal = await this.detectTeamExpansion(jobListing, monitoredCompany, 'marketing', rule);
        break;
      case 'Engineering Team Expansion':
        detectedSignal = await this.detectTeamExpansion(jobListing, monitoredCompany, 'engineering', rule);
        break;
      case 'Funding Round':
        detectedSignal = await this.detectFundingRound(jobListing, monitoredCompany, rule);
        break;
      case 'Technology Adoption':
        detectedSignal = await this.detectTechnologyAdoption(jobListing, monitoredCompany, rule);
        break;
      case 'Office Expansion':
        detectedSignal = await this.detectOfficeExpansion(jobListing, monitoredCompany, rule);
        break;
      case 'Product Launch Hiring':
        detectedSignal = await this.detectProductLaunchHiring(jobListing, monitoredCompany, rule);
        break;
    }

    if (detectedSignal) {
      // Apply signal stacking bonus
      const stackingBonus = await this.calculateSignalStackingBonus(monitoredCompany.id, signalType.category);
      detectedSignal.confidence_score = Math.min(0.99, detectedSignal.confidence_score + stackingBonus);
      
      // Apply temporal decay
      detectedSignal.confidence_score = this.applyTemporalDecay(detectedSignal.confidence_score, jobListing.posted_date);
    }

    return detectedSignal;
  }

  // Detect executive hires
  async detectExecutiveHire(jobListing, monitoredCompany, rule) {
    const titleLower = jobListing.title.toLowerCase();
    const descriptionLower = (jobListing.description || '').toLowerCase();
    
    // Check for executive keywords and seniority
    const hasExecutiveKeywords = rule.keywords.some(keyword => 
      titleLower.includes(keyword) || descriptionLower.includes(keyword)
    );
    
    const isExecutive = jobListing.seniority_level === 'executive';
    
    if (hasExecutiveKeywords || isExecutive) {
      const confidence = isExecutive ? rule.confidence : rule.confidence * 0.7;
      
      return {
        signal_type_id: await this.getSignalTypeId('Executive Hire'),
        title: 'Executive Hire Detected',
        description: `${monitoredCompany.target_company_name} is hiring for executive position: ${jobListing.title}`,
        confidence_score: confidence,
        priority_level: rule.priority,
        metadata: {
          job_title: jobListing.title,
          job_department: jobListing.department,
          job_seniority: jobListing.seniority_level,
          detected_keywords: rule.keywords.filter(k => titleLower.includes(k) || descriptionLower.includes(k)),
          salary_range: {
            min: jobListing.salary_min,
            max: jobListing.salary_max
          }
        }
      };
    }
    
    return null;
  }

  // Detect team expansion signals
  async detectTeamExpansion(jobListing, monitoredCompany, department, rule) {
    if (jobListing.department !== department) return null;
    
    // Check hiring velocity for this department
    const hiringCount = await this.getHiringVelocity(
      monitoredCompany.target_domain, 
      department, 
      rule.timeframeDays
    );
    
    if (hiringCount >= rule.minHires) {
      const confidence = Math.min(0.95, rule.confidence + (hiringCount - rule.minHires) * 0.05);
      
      return {
        signal_type_id: await this.getSignalTypeId(`${department.charAt(0).toUpperCase() + department.slice(1)} Team Expansion`),
        title: `${department.charAt(0).toUpperCase() + department.slice(1)} Team Expansion`,
        description: `${monitoredCompany.target_company_name} has posted ${hiringCount} ${department} positions in the last ${rule.timeframeDays} days`,
        confidence_score: confidence,
        priority_level: rule.priority,
        metadata: {
          department,
          hiring_count: hiringCount,
          timeframe_days: rule.timeframeDays,
          threshold: rule.minHires,
          recent_jobs: await this.getRecentJobs(monitoredCompany.target_domain, department, rule.timeframeDays, 5)
        }
      };
    }
    
    return null;
  }

  // Detect funding rounds
  async detectFundingRound(jobListing, monitoredCompany, rule) {
    const titleLower = jobListing.title.toLowerCase();
    const descriptionLower = (jobListing.description || '').toLowerCase();
    
    const hasFundingKeywords = rule.keywords.some(keyword => 
      titleLower.includes(keyword) || descriptionLower.includes(keyword)
    );
    
    if (hasFundingKeywords) {
      return {
        signal_type_id: await this.getSignalTypeId('Funding Round'),
        title: 'Funding Activity Detected',
        description: `${monitoredCompany.target_company_name} shows signs of recent funding activity`,
        confidence_score: rule.confidence,
        priority_level: rule.priority,
        metadata: {
          detected_keywords: rule.keywords.filter(k => titleLower.includes(k) || descriptionLower.includes(k)),
          context: descriptionLower.substring(0, 200) + '...'
        }
      };
    }
    
    return null;
  }

  // Detect technology adoption
  async detectTechnologyAdoption(jobListing, monitoredCompany, rule) {
    const titleLower = jobListing.title.toLowerCase();
    const descriptionLower = (jobListing.description || '').toLowerCase();
    const requirementsLower = (jobListing.requirements || '').toLowerCase();
    
    const detectedTech = [];
    
    for (const tech of rule.keywords) {
      if (titleLower.includes(tech) || descriptionLower.includes(tech) || requirementsLower.includes(tech)) {
        detectedTech.push(tech);
      }
    }
    
    if (detectedTech.length > 0) {
      return {
        signal_type_id: await this.getSignalTypeId('Technology Adoption'),
        title: 'Technology Adoption Detected',
        description: `${monitoredCompany.target_company_name} is adopting or working with: ${detectedTech.join(', ')}`,
        confidence_score: rule.confidence + (detectedTech.length * 0.1),
        priority_level: rule.priority,
        metadata: {
          technologies: detectedTech,
          job_context: jobListing.title,
          department: jobListing.department
        }
      };
    }
    
    return null;
  }

  // Detect office expansion
  async detectOfficeExpansion(jobListing, monitoredCompany, rule) {
    const titleLower = jobListing.title.toLowerCase();
    const descriptionLower = (jobListing.description || '').toLowerCase();
    const locationLower = (jobListing.location || '').toLowerCase();
    
    const hasExpansionKeywords = rule.keywords.some(keyword => 
      titleLower.includes(keyword) || descriptionLower.includes(keyword)
    );
    
    const isNewLocation = locationLower.includes('new') || 
                         locationLower.includes('opening') || 
                         locationLower.includes('expansion');
    
    if (hasExpansionKeywords || isNewLocation) {
      return {
        signal_type_id: await this.getSignalTypeId('Office Expansion'),
        title: 'Office Expansion Detected',
        description: `${monitoredCompany.target_company_name} is expanding office presence or locations`,
        confidence_score: rule.confidence,
        priority_level: rule.priority,
        metadata: {
          location: jobListing.location,
          detected_keywords: rule.keywords.filter(k => titleLower.includes(k) || descriptionLower.includes(k)),
          expansion_indicators: isNewLocation
        }
      };
    }
    
    return null;
  }

  // Detect product launch hiring
  async detectProductLaunchHiring(jobListing, monitoredCompany, rule) {
    const titleLower = jobListing.title.toLowerCase();
    const descriptionLower = (jobListing.description || '').toLowerCase();
    
    const hasProductKeywords = rule.keywords.some(keyword => 
      titleLower.includes(keyword) || descriptionLower.includes(keyword)
    );
    
    if (hasProductKeywords) {
      // Check for multiple product-related hires
      const productHiringCount = await this.getProductHiringCount(
        monitoredCompany.target_domain,
        rule.timeframeDays
      );
      
      if (productHiringCount >= rule.minHires) {
        return {
          signal_type_id: await this.getSignalTypeId('Product Launch Hiring'),
          title: 'Product Launch Hiring Detected',
          description: `${monitoredCompany.target_company_name} is hiring ${productHiringCount} product-related roles, indicating a new product initiative`,
          confidence_score: rule.confidence + (productHiringCount - rule.minHires) * 0.1,
          priority_level: rule.priority,
          metadata: {
            product_hiring_count: productHiringCount,
            timeframe_days: rule.timeframeDays,
            threshold: rule.minHires,
            detected_keywords: rule.keywords.filter(k => titleLower.includes(k) || descriptionLower.includes(k))
          }
        };
      }
    }
    
    return null;
  }

  // Calculate signal stacking bonus
  async calculateSignalStackingBonus(monitoredCompanyId, signalCategory) {
    const query = `
      SELECT COUNT(*) as signal_count
      FROM signals s
      JOIN signal_types st ON s.signal_type_id = st.id
      WHERE s.monitored_company_id = $1
        AND st.category = $2
        AND s.detected_at >= NOW() - INTERVAL '7 days'
        AND s.status != 'dismissed'
    `;
    
    const result = await pool.query(query, [monitoredCompanyId, signalCategory]);
    const signalCount = parseInt(result.rows[0].signal_count);
    
    // Bonus increases with multiple signals in same category
    if (signalCount >= 3) return 0.15;
    if (signalCount >= 2) return 0.10;
    if (signalCount >= 1) return 0.05;
    
    return 0;
  }

  // Apply temporal decay to confidence score
  applyTemporalDecay(confidence, postedDate) {
    if (!postedDate) return confidence;
    
    const now = new Date();
    const posted = new Date(postedDate);
    const daysAgo = Math.floor((now - posted) / (1000 * 60 * 60 * 24));
    
    // Decay confidence based on age
    if (daysAgo <= 1) return confidence;
    if (daysAgo <= 7) return confidence * 0.9;
    if (daysAgo <= 14) return confidence * 0.8;
    if (daysAgo <= 30) return confidence * 0.7;
    
    return confidence * 0.6;
  }

  // Get hiring velocity for a department
  async getHiringVelocity(domain, department, timeframeDays) {
    const query = `
      SELECT COUNT(*) as count
      FROM job_listings
      WHERE company_domain = $1
        AND department = $2
        AND posted_date >= NOW() - INTERVAL '${timeframeDays} days'
    `;
    
    const result = await pool.query(query, [domain, department]);
    return parseInt(result.rows[0].count);
  }

  // Get recent jobs for a department
  async getRecentJobs(domain, department, timeframeDays, limit = 5) {
    const query = `
      SELECT title, posted_date, seniority_level
      FROM job_listings
      WHERE company_domain = $1
        AND department = $2
        AND posted_date >= NOW() - INTERVAL '${timeframeDays} days'
      ORDER BY posted_date DESC
      LIMIT $3
    `;
    
    const result = await pool.query(query, [domain, department, limit]);
    return result.rows;
  }

  // Get product hiring count
  async getProductHiringCount(domain, timeframeDays) {
    const productKeywords = ['product', 'launch', 'initiative', 'new', 'rollout'];
    
    const query = `
      SELECT COUNT(*) as count
      FROM job_listings
      WHERE company_domain = $1
        AND posted_date >= NOW() - INTERVAL '${timeframeDays} days'
        AND (
          LOWER(title) LIKE ANY($2)
          OR LOWER(description) LIKE ANY($2)
        )
    `;
    
    const keywordPatterns = productKeywords.map(keyword => `%${keyword}%`);
    const result = await pool.query(query, [domain, keywordPatterns]);
    return parseInt(result.rows[0].count);
  }

  // Get all active signal types
  async getSignalTypes() {
    const query = 'SELECT * FROM signal_types WHERE is_active = true';
    const result = await pool.query(query);
    return result.rows;
  }

  // Get signal type ID by name
  async getSignalTypeId(name) {
    const query = 'SELECT id FROM signal_types WHERE name = $1 AND is_active = true';
    const result = await pool.query(query, [name]);
    return result.rows[0]?.id;
  }

  // Filter signals based on user preferences
  filterSignals(signals, userPreferences) {
    if (!userPreferences || !userPreferences.signal_filters) {
      return signals;
    }

    const { priority_levels, categories } = userPreferences.signal_filters;
    
    return signals.filter(signal => {
      // Filter by priority level
      if (priority_levels && priority_levels.length > 0) {
        if (!priority_levels.includes(signal.priority_level)) {
          return false;
        }
      }
      
      // Filter by category (would need signal type info)
      // This would require joining with signal_types in the main query
      
      return true;
    });
  }

  // Prioritize signals for display
  prioritizeSignals(signals) {
    return signals.sort((a, b) => {
      // First by priority level (1 = highest)
      if (a.priority_level !== b.priority_level) {
        return a.priority_level - b.priority_level;
      }
      
      // Then by confidence score
      if (b.confidence_score !== a.confidence_score) {
        return b.confidence_score - a.confidence_score;
      }
      
      // Finally by detection time (most recent first)
      return new Date(b.detected_at) - new Date(a.detected_at);
    });
  }

  // Batch signal detection for multiple jobs
  async batchDetectSignals(jobListings, monitoredCompany) {
    const allSignals = [];
    
    for (const jobListing of jobListings) {
      const signals = await this.detectSignals(jobListing, monitoredCompany);
      allSignals.push(...signals);
    }
    
    // Remove duplicates and prioritize
    const uniqueSignals = this.removeDuplicateSignals(allSignals);
    return this.prioritizeSignals(uniqueSignals);
  }

  // Remove duplicate signals
  removeDuplicateSignals(signals) {
    const seen = new Set();
    const unique = [];
    
    for (const signal of signals) {
      const key = `${signal.signal_type_id}_${signal.title.substring(0, 50)}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(signal);
      }
    }
    
    return unique;
  }
}

module.exports = SignalDetectionService;
