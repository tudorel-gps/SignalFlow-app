const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const { EventEmitter } = require('events');
const JobModel = require('../models/jobs');

class PythonBridgeService extends EventEmitter {
  constructor() {
    super();
    this.isRunning = false;
    this.lastRun = null;
    this.currentJob = null;
    this.results = [];
    this.error = null;
  }

  /**
   * Run the Python job scraper
   * @param {Object} options - Scraper options
   * @returns {Promise<Object>} - Scraper results
   */
  async runJobScraper(options = {}) {
    if (this.isRunning) {
      throw new Error('Scraper is already running');
    }

    this.isRunning = true;
    this.currentJob = {
      started: new Date(),
      status: 'running',
      options
    };

    this.emit('hunt_started', this.currentJob);

    try {
      const pythonScript = process.env.SCRAPER_SCRIPT || path.join(__dirname, '../scrapers/hunt.py');
      const result = await this.executePythonScript(pythonScript);
      
      this.currentJob.status = 'completed';
      this.currentJob.completed = new Date();
      this.currentJob.duration = this.currentJob.completed - this.currentJob.started;
      
      this.results = result.jobs || [];
      this.lastRun = this.currentJob;
      
      // Save jobs to database
      if (this.results.length > 0) {
        try {
          await JobModel.saveJobs(this.results);
          console.log(`Saved ${this.results.length} jobs to database`);
        } catch (dbError) {
          console.error('Failed to save jobs to database:', dbError);
        }
      }
      
      this.emit('hunt_completed', {
        job: this.currentJob,
        results: this.results,
        summary: result.summary
      });

      return result;
    } catch (error) {
      this.error = error;
      this.currentJob.status = 'failed';
      this.currentJob.error = error.message;
      this.currentJob.completed = new Date();
      
      this.emit('hunt_failed', {
        job: this.currentJob,
        error: error.message
      });
      
      throw error;
    } finally {
      this.isRunning = false;
      this.currentJob = null;
    }
  }

  /**
   * Execute Python script and return parsed results
   * @param {string} scriptPath - Path to Python script
   * @returns {Promise<Object>} - Parsed JSON results
   */
  async executePythonScript(scriptPath) {
    return new Promise((resolve, reject) => {
      // Check if Python script exists
      fs.access(scriptPath)
        .then(() => {
          // Execute Python script
          const python = process.env.PYTHON_COMMAND || this.getPythonCommand();
          const pythonProcess = spawn(python, [scriptPath]);
          
          let stdout = '';
          let stderr = '';
          
          pythonProcess.stdout.on('data', (data) => {
            stdout += data.toString();
          });
          
          pythonProcess.stderr.on('data', (data) => {
            stderr += data.toString();
          });
          
          pythonProcess.on('close', (code) => {
            if (code !== 0) {
              reject(new Error(`Python script exited with code ${code}: ${stderr}`));
              return;
            }
            
            try {
              const result = JSON.parse(stdout);
              resolve(result);
            } catch (parseError) {
              reject(new Error(`Failed to parse Python output: ${parseError.message}\nOutput: ${stdout}`));
            }
          });
          
          pythonProcess.on('error', (error) => {
            reject(new Error(`Failed to execute Python script: ${error.message}`));
          });
          
          // Set timeout (5 minutes)
          const timeout = setTimeout(() => {
            pythonProcess.kill();
            reject(new Error('Python script execution timed out'));
          }, 5 * 60 * 1000);
          
          pythonProcess.on('close', () => {
            clearTimeout(timeout);
          });
        })
        .catch(() => {
          reject(new Error(`Python script not found: ${scriptPath}`));
        });
    });
  }

  /**
   * Get the appropriate Python command for the current platform
   * @returns {string} - Python command
   */
  getPythonCommand() {
    const isWindows = process.platform === 'win32';
    
    // Try different Python commands
    const pythonCommands = isWindows 
      ? ['python', 'python3', 'py']
      : ['python3', 'python', 'py'];
    
    // For now, return the most common command
    // In production, you might want to check which one is available
    return isWindows ? 'python' : 'python3';
  }

  /**
   * Get current status of the bridge service
   * @returns {Object} - Current status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      lastRun: this.lastRun,
      currentJob: this.currentJob,
      resultsCount: this.results.length,
      error: this.error ? this.error.message : null,
      pythonScript: path.join(__dirname, '../scrapers/hunt.py')
    };
  }

  /**
   * Get recent results
   * @param {number} limit - Maximum number of results to return
   * @returns {Array} - Recent job results
   */
  getRecentResults(limit = 10) {
    return this.results.slice(0, limit);
  }

  /**
   * Get summary of last run
   * @returns {Object} - Summary data
   */
  getSummary() {
    if (!this.lastRun) {
      return null;
    }

    return {
      run: {
        started: this.lastRun.started,
        completed: this.lastRun.completed,
        duration: this.lastRun.duration,
        status: this.lastRun.status
      },
      results: {
        total: this.results.length,
        sources: this.getSourcesCount(),
        signalTypes: this.getSignalTypesCount(),
        averageSalary: this.getAverageSalary(),
        remoteJobs: this.getRemoteJobsCount()
      }
    };
  }

  /**
   * Count jobs by source
   * @returns {Object} - Source counts
   */
  getSourcesCount() {
    const sources = {};
    this.results.forEach(job => {
      const source = job.source || 'unknown';
      sources[source] = (sources[source] || 0) + 1;
    });
    return sources;
  }

  /**
   * Count jobs by signal type
   * @returns {Object} - Signal type counts
   */
  getSignalTypesCount() {
    const signalTypes = {};
    this.results.forEach(job => {
      const signalType = job.signal_type || 'unknown';
      signalTypes[signalType] = (signalTypes[signalType] || 0) + 1;
    });
    return signalTypes;
  }

  /**
   * Calculate average salary
   * @returns {number} - Average salary
   */
  getAverageSalary() {
    const salaries = this.results
      .filter(job => job.salary_min)
      .map(job => job.salary_min);
    
    if (salaries.length === 0) return 0;
    
    const sum = salaries.reduce((acc, salary) => acc + salary, 0);
    return Math.round(sum / salaries.length);
  }

  /**
   * Count remote jobs
   * @returns {number} - Number of remote jobs
   */
  getRemoteJobsCount() {
    return this.results.filter(job => job.is_remote).length;
  }

  /**
   * Clear results and reset state
   */
  clearResults() {
    this.results = [];
    this.lastRun = null;
    this.error = null;
    this.emit('results_cleared');
  }
}

// Singleton instance
const bridgeService = new PythonBridgeService();

module.exports = bridgeService;
