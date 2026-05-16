# SignalFlow API Documentation

## Overview

SignalFlow provides a RESTful API for monitoring job boards and detecting sales signals. The API supports user authentication, company monitoring, signal detection, and data management.

## Base URL

```
Development: http://localhost:3001
Production: https://api.signalflow.com
```

## Authentication

### JWT Token Authentication

Most endpoints require JWT token authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your_jwt_token>
```

### API Key Authentication

For integrations, use API key authentication:

```
X-API-Key: <your_api_key>
```

## Endpoints

### Authentication

#### Register User
```http
POST /api/users/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123",
  "first_name": "John",
  "last_name": "Doe",
  "company_name": "Acme Corp"
}
```

#### Login
```http
POST /api/users/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

#### Get User Profile
```http
GET /api/users/profile?user_id=123
Authorization: Bearer <token>
```

#### Update User Profile
```http
PATCH /api/users/profile
Authorization: Bearer <token>
Content-Type: application/json

{
  "first_name": "John",
  "notification_settings": {
    "email": true,
    "webhook": false,
    "in_app": true,
    "frequency": "daily"
  }
}
```

### Signals

#### Get Signals
```http
GET /api/signals?user_id=123&page=1&limit=20&priority=1&status=new
Authorization: Bearer <token>
```

Parameters:
- `user_id` (optional): Filter by user ID
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 20)
- `priority` (optional): Filter by priority (1=high, 2=medium, 3=low)
- `status` (optional): Filter by status (new, acknowledged, actioned, dismissed)
- `category` (optional): Filter by category (hiring, leadership, financial, technology)

#### Get Signal Details
```http
GET /api/signals/123
Authorization: Bearer <token>
```

#### Update Signal Status
```http
PATCH /api/signals/123/status
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "acknowledged",
  "notes": "Reviewing this opportunity",
  "user_id": 123
}
```

#### Get Signal Statistics
```http
GET /api/signals/stats/dashboard?user_id=123&timeframe_days=30
Authorization: Bearer <token>
```

### Companies

#### Get Monitored Companies
```http
GET /api/companies?user_id=123&page=1&limit=20
Authorization: Bearer <token>
```

#### Add Monitored Company
```http
POST /api/companies
Authorization: Bearer <token>
Content-Type: application/json

{
  "user_id": 123,
  "target_company_name": "Target Corp",
  "target_domain": "targetcorp.com",
  "industry": "Technology",
  "employee_size": "201-500",
  "location": "San Francisco, CA",
  "monitoring_keywords": ["sales", "marketing", "revenue"],
  "signal_preferences": {
    "categories": ["hiring", "leadership"],
    "priority": [1, 2]
  }
}
```

#### Update Monitored Company
```http
PATCH /api/companies/123
Authorization: Bearer <token>
Content-Type: application/json

{
  "monitoring_keywords": ["sales", "marketing", "growth"],
  "is_active": true
}
```

#### Delete Monitored Company
```http
DELETE /api/companies/123
Authorization: Bearer <token>
```

### Scraping

#### Get Scraping Status
```http
GET /api/scraping/status
Authorization: Bearer <token>
```

#### Trigger Manual Scraping
```http
POST /api/scraping/trigger
Authorization: Bearer <token>
Content-Type: application/json

{
  "domain": "targetcorp.com",
  "companies": []
}
```

#### Get Scraping Statistics
```http
GET /api/scraping/stats
Authorization: Bearer <token>
```

## Response Format

### Success Response
```json
{
  "data": {
    // Response data
  },
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

### Error Response
```json
{
  "error": "Error message",
  "details": "Additional error details"
}
```

## Rate Limiting

- JWT Authentication: 100 requests per 15 minutes
- API Key Authentication: 1000 requests per hour

## Signal Types

### High Priority (Priority 1)
- **Executive Hire**: New C-level or VP executive hired
- **Sales Team Expansion**: Hiring 5+ sales roles in 30 days
- **Funding Round**: Company raised new funding

### Medium Priority (Priority 2)
- **Marketing Team Expansion**: Hiring 5+ marketing roles in 30 days
- **Engineering Team Expansion**: Hiring 10+ engineering roles in 30 days
- **Technology Adoption**: Company adopting new technologies
- **Product Launch Hiring**: Hiring for new product initiatives

### Low Priority (Priority 3)
- **Office Expansion**: Opening new office locations

## Webhooks

SignalFlow supports webhooks for real-time signal notifications:

### Configure Webhook
```http
POST /api/webhooks
Authorization: Bearer <token>
Content-Type: application/json

{
  "url": "https://your-app.com/webhook",
  "events": ["signal.created", "signal.updated"],
  "secret": "your_webhook_secret"
}
```

### Webhook Payload
```json
{
  "event": "signal.created",
  "data": {
    "signal": {
      "id": 123,
      "title": "Executive Hire Detected",
      "description": "Target Corp is hiring for VP of Sales",
      "priority_level": 1,
      "confidence_score": 0.95,
      "detected_at": "2024-01-15T10:30:00Z"
    }
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

## SDK Examples

### JavaScript/Node.js
```javascript
const axios = require('axios');

const api = axios.create({
  baseURL: 'https://api.signalflow.com',
  headers: {
    'Authorization': `Bearer ${process.env.SIGNALFLOW_TOKEN}`,
    'Content-Type': 'application/json'
  }
});

// Get signals
const signals = await api.get('/api/signals?user_id=123');

// Add monitored company
const company = await api.post('/api/companies', {
  user_id: 123,
  target_company_name: 'Target Corp',
  target_domain: 'targetcorp.com'
});
```

### Python
```python
import requests

headers = {
    'Authorization': f'Bearer {token}',
    'Content-Type': 'application/json'
}

# Get signals
response = requests.get(
    'https://api.signalflow.com/api/signals',
    headers=headers,
    params={'user_id': 123}
)

# Add monitored company
data = {
    'user_id': 123,
    'target_company_name': 'Target Corp',
    'target_domain': 'targetcorp.com'
}
response = requests.post(
    'https://api.signalflow.com/api/companies',
    headers=headers,
    json=data
)
```

## Error Codes

| Code | Description |
|------|-------------|
| 400 | Bad Request - Invalid parameters |
| 401 | Unauthorized - Invalid or missing authentication |
| 403 | Forbidden - Insufficient permissions |
| 404 | Not Found - Resource not found |
| 409 | Conflict - Resource already exists |
| 429 | Too Many Requests - Rate limit exceeded |
| 500 | Internal Server Error - Server error |

## Support

For API support, contact:
- Email: api@signalflow.com
- Documentation: https://docs.signalflow.com
- Status: https://status.signalflow.com
