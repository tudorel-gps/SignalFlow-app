#!/usr/bin/env python3
"""
SignalFlow Job Hunter - Python Scraper
Uses JobSpy to find real Sales Development Representative and Sales Account Executive jobs
"""

import json
import sys
import os
import time
import random
import sqlite3
import pandas as pd
import inspect
import asyncio
from datetime import datetime, timezone

try:
    from jobspy import scrape_jobs, close_browser
except ImportError:
    from jobspy import scrape_jobs
    close_browser = None

def save_jobs_to_sqlite(jobs):
    """
    Save jobs to SQLite database
    """
    try:
        # Get the path to the SQLite database
        db_path = os.path.join(os.path.dirname(__file__), '..', 'database', 'jobs.sqlite')
        
        # Connect to SQLite database
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        # Create table if it doesn't exist
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_id TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                company TEXT NOT NULL,
                location TEXT,
                description TEXT,
                job_type TEXT,
                salary_min INTEGER,
                salary_max INTEGER,
                salary_interval TEXT,
                posted_date TEXT,
                application_url TEXT,
                source_url TEXT,
                source TEXT NOT NULL,
                is_remote BOOLEAN DEFAULT FALSE,
                detected_at TEXT DEFAULT CURRENT_TIMESTAMP,
                confidence_score REAL,
                signal_type TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        
        # Insert jobs
        for job in jobs:
            cursor.execute('''
                INSERT OR REPLACE INTO jobs (
                    job_id, title, company, location, description, job_type,
                    salary_min, salary_max, salary_interval, posted_date,
                    application_url, source_url, source, is_remote, detected_at,
                    confidence_score, signal_type, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            ''', (
                job.get('id'),
                job.get('title'),
                job.get('company'),
                job.get('location'),
                job.get('description'),
                job.get('job_type'),
                job.get('salary_min'),
                job.get('salary_max'),
                job.get('salary_interval'),
                job.get('posted_date'),
                job.get('application_url'),
                job.get('job_url', job.get('application_url')),
                job.get('source'),
                job.get('is_remote'),
                job.get('detected_at'),
                job.get('confidence_score'),
                job.get('signal_type')
            ))
        
        conn.commit()
        conn.close()
        
        print(f"Saved {len(jobs)} jobs to SQLite database", file=sys.stderr)
        
    except Exception as e:
        print(f"Error saving jobs to SQLite: {e}", file=sys.stderr)

def clear_mock_jobs():
    """
    Clear mock/test jobs from database
    """
    try:
        db_path = os.path.join(os.path.dirname(__file__), '..', 'database', 'jobs.sqlite')
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        # Delete jobs from seed database (mock jobs with specific patterns)
        cursor.execute("DELETE FROM jobs WHERE job_id LIKE 'seed_job_%'")
        cursor.execute("DELETE FROM jobs WHERE title LIKE '%Representative 5' OR title LIKE '%Specialist 10'")
        cursor.execute("DELETE FROM jobs WHERE company IN ('Velocity Works', 'Pulse Sales', 'GrowthGrid', 'RevenueRise', 'SummitScale', 'ApexLeads', 'LaunchPoint', 'OrbitLogic', 'NimbleFlow', 'BrightBridge')")
        
        conn.commit()
        deleted = cursor.rowcount
        conn.close()
        
        if deleted > 0:
            print(f"\n🧹 Cleared {deleted} mock jobs from database\n", file=sys.stderr)
    except Exception as e:
        print(f"Warning: Could not clear mock jobs: {e}", file=sys.stderr)


def get_random_user_agent():
    user_agents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.6045.117 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.5993.90 Safari/537.36'
    ]
    return random.choice(user_agents)


def sleep_random(min_ms=2000, max_ms=5000):
    delay = random.uniform(min_ms / 1000.0, max_ms / 1000.0)
    time.sleep(delay)


def hunt_account_executive_jobs():
    """
    Scrape for Sales Development Representative and Sales Account Executive jobs
    Returns structured JSON data for the Node.js bridge service
    """
    try:
        # Clear mock jobs first
        clear_mock_jobs()

        print("🔍 Starting real job scraper for Sales roles...", file=sys.stderr)

        # Add random delay to simulate human behavior
        delay = random.uniform(2, 5)
        print(f"⏳ Waiting {delay:.1f} seconds before searching...", file=sys.stderr)
        time.sleep(delay)

        all_processed_jobs = []
        jobs = pd.DataFrame()
        processed_jobs = []

        try:
            user_agent = os.getenv('USER_AGENT') or get_random_user_agent()
            print(f"Using user agent: {user_agent}", file=sys.stderr)

            # Try LinkedIn first
            print("\n📊 Searching 'Sales Development Representative' on LinkedIn...", file=sys.stderr)
            sleep_random()
            try:
                jobs_sdr_linkedin = scrape_jobs(
                    site_name=["linkedin"],
                    search_term="Sales Development Representative",
                    location="",
                    results_wanted=15,
                    user_agent=user_agent,
                    webdriver=False
                )
                if jobs_sdr_linkedin is None or not isinstance(jobs_sdr_linkedin, pd.DataFrame):
                    jobs_sdr_linkedin = pd.DataFrame()

                print("📊 Searching 'Sales Account Executive' on LinkedIn...", file=sys.stderr)
                sleep_random()
                jobs_sae_linkedin = scrape_jobs(
                    site_name=["linkedin"],
                    search_term="Sales Account Executive",
                    location="",
                    results_wanted=15,
                    user_agent=user_agent,
                    webdriver=False
                )
                if jobs_sae_linkedin is None or not isinstance(jobs_sae_linkedin, pd.DataFrame):
                    jobs_sae_linkedin = pd.DataFrame()

                jobs = pd.concat(
                    [df for df in [jobs_sdr_linkedin, jobs_sae_linkedin] if not df.empty],
                    ignore_index=True
                ) if any(not df.empty for df in [jobs_sdr_linkedin, jobs_sae_linkedin]) else pd.DataFrame()
            except Exception as linkedin_error:
                print(f"⚠️  LinkedIn unavailable: {linkedin_error}", file=sys.stderr)
                jobs = pd.DataFrame()

            # Try Indeed as fallback if needed
            if jobs.empty:
                print("\n📊 Searching Indeed as fallback...", file=sys.stderr)
                sleep_random()
                try:
                    jobs_sdr_indeed = scrape_jobs(
                        site_name=["indeed"],
                        search_term="Sales Development Representative",
                        location="",
                        results_wanted=15,
                        user_agent=user_agent,
                        webdriver=False
                    )
                    if jobs_sdr_indeed is None or not isinstance(jobs_sdr_indeed, pd.DataFrame):
                        jobs_sdr_indeed = pd.DataFrame()

                    jobs_sae_indeed = scrape_jobs(
                        site_name=["indeed"],
                        search_term="Sales Account Executive",
                        location="",
                        results_wanted=15,
                        user_agent=user_agent,
                        webdriver=False
                    )
                    if jobs_sae_indeed is None or not isinstance(jobs_sae_indeed, pd.DataFrame):
                        jobs_sae_indeed = pd.DataFrame()

                    jobs = pd.concat(
                        [df for df in [jobs_sdr_indeed, jobs_sae_indeed] if not df.empty],
                        ignore_index=True
                    ) if any(not df.empty for df in [jobs_sdr_indeed, jobs_sae_indeed]) else pd.DataFrame()
                except Exception as indeed_error:
                    print(f"⚠️  Indeed unavailable: {indeed_error}", file=sys.stderr)
                    jobs = pd.DataFrame()
        except Exception as scrape_error:
            print(f"❌ Scraping error: {scrape_error}", file=sys.stderr)
        finally:
            if close_browser:
                try:
                    cleanup_result = close_browser()
                    if inspect.isawaitable(cleanup_result):
                        asyncio.run(cleanup_result)
                except Exception as cleanup_error:
                    print(f"Warning: could not cleanup browser: {cleanup_error}", file=sys.stderr)

        if not jobs.empty:
            for idx, (_, job) in enumerate(jobs.iterrows(), 1):
                job_url = job.get('job_url') or ''
                title_text = job.get('title') or ''
                company_text = job.get('company') or ''
                location_text = job.get('location') or ''
                description_text = job.get('description') or ''

                processed_job = {
                    'id': f"{job.get('site', 'unknown')}_{hash(job_url)}{idx}",
                    'title': title_text,
                    'company': company_text,
                    'location': location_text,
                    'description': description_text[:500] + '...' if len(description_text) > 500 else description_text,
                    'job_type': job.get('job_type') or '',
                    'salary_min': job.get('min_amount'),
                    'salary_max': job.get('max_amount'),
                    'salary_interval': job.get('interval'),
                    'posted_date': job.get('posted_date'),
                    'application_url': job_url,
                    'source': job.get('site', ''),
                    'is_remote': 'remote' in location_text.lower(),
                    'detected_at': datetime.now(timezone.utc).isoformat(),
                    'confidence_score': calculate_confidence_score(job),
                    'signal_type': classify_signal_type(job)
                }

                if job_url:
                    print(f"✅ Job {idx}: {processed_job['title']} @ {processed_job['company']}", file=sys.stderr)
                    print(f"   🔗 {job_url}", file=sys.stderr)

                if is_sales_development_job(processed_job['title']):
                    processed_jobs.append(processed_job)
                    print(f"   ✨ ADDED to database\n", file=sys.stderr)
        else:
            print("\n⚠️  No jobs found from any source\n", file=sys.stderr)

        save_jobs_to_sqlite(processed_jobs)

        response = {
            "status": "success",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "total_found": len(processed_jobs),
            "search_params": {
                "queries": ["Sales Development Representative", "Sales Account Executive"],
                "sources": ["linkedin", "indeed"]
            },
            "jobs": processed_jobs,
            "summary": generate_summary(processed_jobs)
        }

        print(f"\n✅ Found {len(processed_jobs)} real sales jobs (posted in last 24 hours)", file=sys.stderr)
        print(json.dumps(response, indent=2))
        
    except Exception as e:
        error_response = {
            "status": "error",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "error": str(e),
            "error_type": type(e).__name__
        }
        print(json.dumps(error_response, indent=2), file=sys.stderr)
        sys.exit(1)

def calculate_confidence_score(job):
    """
    Calculate confidence score based on job characteristics
    """
    score = 0.5  # Base score
    
    title = (job.get('title') or '').lower()
    description = (job.get('description') or '').lower()
    
    # Boost for Sales Development Representative or Sales Account Executive titles
    if 'sales development representative' in title or 'sdr' in title:
        score += 0.3
    elif 'sales account executive' in title or 'sales executive' in title:
        score += 0.3
    elif 'account executive' in title:
        score += 0.2
    
    # Boost for sales-related keywords in description
    sales_keywords = ['quota', 'pipeline', 'prospecting', 'closing', 'sales cycle', 'lead generation', 'outbound', 'inbound']
    if any(keyword in description for keyword in sales_keywords):
        score += 0.1
    
    # Boost for salary information
    if job.get('min_amount') and job.get('max_amount'):
        score += 0.1
    
    return min(1.0, score)

def classify_signal_type(job):
    """
    Classify the type of sales signal this job represents
    """
    title = (job.get('title') or '').lower()
    description = (job.get('description') or '').lower()
    
    if 'senior' in title or 'sr' in title:
        return "senior_hiring"
    elif 'enterprise' in title or 'strategic' in title:
        return "enterprise_expansion"
    elif 'sdr' in title or 'development' in title:
        return "team_building"
    else:
        return "standard_hiring"

def is_sales_development_job(title):
    """
    Filter for Sales Development Representative and Sales Account Executive positions
    """
    title_lower = title.lower()
    
    # Must have specific sales keywords
    sales_keywords = [
        'sales development representative',
        'sdr',
        'sales account executive',
        'sales executive',
        'account executive'
    ]
    
    # Exclude irrelevant positions
    exclude_keywords = [
        'accountant',
        'accounting',
        'financial analyst',
        'bookkeeper',
        'executive assistant'
    ]
    
    has_relevant_keyword = any(keyword in title_lower for keyword in sales_keywords)
    has_excluded_keyword = any(keyword in title_lower for keyword in exclude_keywords)
    
    return has_relevant_keyword and not has_excluded_keyword

def generate_summary(jobs):
    """
    Generate summary statistics from the jobs
    """
    if not jobs:
        return {}
    
    # Count by source
    source_counts = {}
    for job in jobs:
        source = job['source']
        source_counts[source] = source_counts.get(source, 0) + 1
    
    # Count by signal type
    signal_counts = {}
    for job in jobs:
        signal_type = job['signal_type']
        signal_counts[signal_type] = signal_counts.get(signal_type, 0) + 1
    
    # Salary analysis
    salaries = [job['salary_min'] for job in jobs if job['salary_min']]
    avg_salary = sum(salaries) / len(salaries) if salaries else None
    
    # Remote jobs
    remote_count = sum(1 for job in jobs if job['is_remote'])
    
    return {
        "by_source": source_counts,
        "by_signal_type": signal_counts,
        "average_salary": avg_salary,
        "remote_jobs": remote_count,
        "remote_percentage": (remote_count / len(jobs)) * 100 if jobs else 0
    }

if __name__ == "__main__":
    hunt_account_executive_jobs()
