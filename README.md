# SignalFlow

B2B SaaS platform for monitoring job boards to identify Sales Signals and buying intent.

## Overview

SignalFlow continuously monitors job boards across multiple platforms to detect key hiring patterns and organizational changes that indicate sales opportunities:

- **Hiring surges** in sales, marketing, and engineering departments
- **New executive hires** (VP, C-level positions)
- **Funding rounds** and expansion indicators
- **Technology stack changes** and new tool adoption
- **Leadership changes** creating evaluation windows

## Tech Stack

- **Frontend**: React with TypeScript, TailwindCSS, shadcn/ui
- **Backend**: Node.js with Express
- **Database**: PostgreSQL
- **Job Scraping**: JobSpy library + Puppeteer
- **Authentication**: JWT with bcrypt
- **Notifications**: Email via Nodemailer

## Key Features

1. **Multi-source Job Monitoring**
   - LinkedIn, Indeed, Glassdoor, ZipRecruiter
   - Real-time scraping and data processing
   - Duplicate detection and deduplication

2. **Signal Detection Engine**
   - AI-powered pattern recognition
   - Custom signal rules and filters
   - Signal strength scoring

3. **B2B Account Management**
   - Multi-tenant architecture
   - User roles and permissions
   - API access for integrations

4. **Dashboard & Analytics**
   - Real-time signal visualization
   - Historical trend analysis
   - Export and reporting features

5. **Notification System**
   - Real-time alerts for high-priority signals
   - Email and webhook notifications
   - Customizable alert rules

## Quick Start

```bash
# Install dependencies
npm run install:all

# Set up environment variables
cp .env.example .env

# Start development servers
npm run dev
```

## Project Structure

```
signalflow/
├── client/                 # React frontend
├── server/                 # Node.js backend
│   ├── controllers/        # API controllers
│   ├── models/            # Database models
│   ├── services/          # Business logic
│   ├── middleware/        # Express middleware
│   └── utils/             # Utility functions
├── database/              # Database migrations and seeds
├── docs/                  # Documentation
└── scripts/               # Deployment and utility scripts
```

## Sales Signals We Track

### High-Priority Signals (Act within 24-48 hours)
- New VP of Sales/Marketing hires
- Funding announcements > $5M
- Hiring 10+ sales roles in 30 days
- C-level executive changes

### Medium-Priority Signals (Engage within 1 week)
- Department expansion (5+ roles)
- New technology implementations
- Office openings in new locations
- Product launches and hiring

### Monitoring Signals (Long-term opportunities)
- Steady hiring growth
- Skill requirement changes
- Benefits and perk upgrades
- Company culture shifts

## API Integration

SignalFlow provides REST APIs for:
- Signal data retrieval
- Company monitoring setup
- Alert configuration
- Analytics and reporting

## License

MIT License - see LICENSE file for details.
