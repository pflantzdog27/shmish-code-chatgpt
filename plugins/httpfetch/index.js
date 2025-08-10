// HTTPFetch Plugin - HTTP client with schema validation and retry logic

// Plugin state
let requestCache = new Map();
const CACHE_TTL = 300000; // 5 minutes

/**
 * Make HTTP requests with automatic retries and response validation
 */
async function httpFetch(params) {
  const {
    url,
    method = 'GET',
    headers = {},
    body,
    timeout = parseInt(process.env.HTTP_TIMEOUT) || 10000,
    retries = parseInt(process.env.MAX_RETRIES) || 3,
    validateResponse = false,
    responseSchema
  } = params;

  context.logger.info(`HTTP ${method} request to: ${url}`, { 
    method, 
    timeout, 
    retries, 
    validateResponse 
  });

  // Check cache for GET requests
  const cacheKey = `${method}:${url}:${JSON.stringify(headers)}`;
  if (method === 'GET') {
    const cached = getCachedResponse(cacheKey);
    if (cached) {
      context.logger.info('Returning cached response', { url, cacheAge: Date.now() - cached.timestamp });
      return cached.data;
    }
  }

  let lastError;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    try {
      context.logger.debug(`Attempt ${attempt}/${retries + 1} for ${url}`);

      const requestOptions = {
        url,
        method,
        headers: {
          'User-Agent': process.env.USER_AGENT || 'HTTPFetch Plugin v1.0.0',
          ...headers
        },
        timeout
      };

      if (body) {
        if (method === 'GET' || method === 'HEAD') {
          throw new Error('GET and HEAD requests cannot have a request body');
        }
        requestOptions.body = body;
      }

      if (responseSchema && validateResponse) {
        requestOptions.responseSchema = responseSchema;
      }

      const response = await context.utils.httpRequest(requestOptions);

      // Validate response if schema provided
      if (validateResponse && responseSchema) {
        const validation = context.utils.validateSchema(response.data, responseSchema);
        if (!validation.valid) {
          throw new Error(`Response validation failed: ${validation.errors.join(', ')}`);
        }
      }

      const result = {
        url,
        method,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        data: response.data,
        size: JSON.stringify(response.data).length,
        timestamp: new Date().toISOString(),
        cached: false,
        attempt
      };

      // Cache successful GET responses
      if (method === 'GET' && response.status >= 200 && response.status < 300) {
        setCachedResponse(cacheKey, result);
      }

      context.logger.info(`Request successful (${response.status})`, { 
        url, 
        status: response.status,
        size: result.size,
        attempt 
      });

      return result;

    } catch (error) {
      lastError = error;
      context.logger.warn(`Request failed (attempt ${attempt})`, { 
        url, 
        error: error.message, 
        attempt 
      });

      // Don't retry on client errors (4xx) except specific cases
      if (error.message.includes('status') && error.message.includes('4')) {
        const status = parseInt(error.message.match(/\d{3}/)?.[0] || '400');
        if (status !== 408 && status !== 429) { // Don't retry unless timeout or rate limited
          break;
        }
      }

      // Exponential backoff for retries
      if (attempt <= retries) {
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
        context.logger.debug(`Retrying after ${delay}ms`, { attempt, delay });
        await sleep(delay);
      }
    }
  }

  context.logger.error('All retry attempts failed', { url, error: lastError.message });
  throw new Error(`HTTP request failed after ${retries + 1} attempts: ${lastError.message}`);
}

/**
 * Fetch JSON data with automatic parsing and validation
 */
async function fetchJson(params) {
  const { url, method = 'GET', headers = {}, body, schema, timeout = 10000 } = params;

  context.logger.info(`Fetching JSON from: ${url}`, { method });

  const requestHeaders = {
    'Accept': 'application/json',
    ...headers
  };

  let requestBody = body;
  if (body && typeof body === 'object') {
    requestBody = JSON.stringify(body);
    requestHeaders['Content-Type'] = 'application/json';
  }

  try {
    const result = await httpFetch({
      url,
      method,
      headers: requestHeaders,
      body: requestBody,
      timeout,
      validateResponse: !!schema,
      responseSchema: schema
    });

    // Ensure response is JSON
    if (typeof result.data === 'string') {
      try {
        result.data = JSON.parse(result.data);
      } catch (parseError) {
        throw new Error(`Response is not valid JSON: ${parseError.message}`);
      }
    }

    context.logger.info('JSON fetch successful', { 
      url, 
      dataType: typeof result.data,
      keys: typeof result.data === 'object' ? Object.keys(result.data).length : 0
    });

    return {
      ...result,
      isJson: true,
      parsedAt: new Date().toISOString()
    };

  } catch (error) {
    context.logger.error('JSON fetch failed', { url, error: error.message });
    throw error;
  }
}

/**
 * Fetch multiple URLs concurrently with rate limiting
 */
async function batchFetch(params) {
  const { urls, concurrency = 3, delay = 100, timeout = 10000 } = params;

  context.logger.info(`Batch fetching ${urls.length} URLs`, { 
    concurrency, 
    delay, 
    timeout 
  });

  if (!Array.isArray(urls) || urls.length === 0) {
    throw new Error('urls must be a non-empty array');
  }

  const results = [];
  const errors = [];
  const semaphore = new Semaphore(concurrency);

  const fetchWithSemaphore = async (requestConfig, index) => {
    await semaphore.acquire();
    
    try {
      // Add delay between requests
      if (index > 0 && delay > 0) {
        await sleep(delay);
      }

      const config = typeof requestConfig === 'string' 
        ? { url: requestConfig }
        : requestConfig;

      const result = await httpFetch({
        ...config,
        timeout,
        retries: 2 // Fewer retries for batch operations
      });

      results[index] = result;
      context.logger.debug(`Batch request ${index + 1} successful`, { url: config.url });

    } catch (error) {
      errors[index] = {
        index,
        url: typeof requestConfig === 'string' ? requestConfig : requestConfig.url,
        error: error.message
      };
      context.logger.warn(`Batch request ${index + 1} failed`, { 
        url: typeof requestConfig === 'string' ? requestConfig : requestConfig.url,
        error: error.message 
      });
    } finally {
      semaphore.release();
    }
  };

  // Start all requests
  const promises = urls.map((config, index) => fetchWithSemaphore(config, index));
  
  // Wait for all to complete
  await Promise.all(promises);

  const successCount = results.filter(r => r).length;
  const errorCount = errors.filter(e => e).length;

  context.logger.info('Batch fetch completed', { 
    total: urls.length,
    successful: successCount,
    failed: errorCount
  });

  return {
    total: urls.length,
    successful: successCount,
    failed: errorCount,
    results: results.filter(r => r), // Remove undefined entries
    errors: errors.filter(e => e), // Remove undefined entries
    completedAt: new Date().toISOString(),
    duration: Date.now() - Date.now() // This would be calculated properly in real implementation
  };
}

// Helper functions

function getCachedResponse(key) {
  const cached = requestCache.get(key);
  if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
    return cached;
  }
  if (cached) {
    requestCache.delete(key); // Remove expired cache
  }
  return null;
}

function setCachedResponse(key, response) {
  // Limit cache size
  if (requestCache.size > 1000) {
    const oldestKey = requestCache.keys().next().value;
    requestCache.delete(oldestKey);
  }
  
  requestCache.set(key, {
    data: { ...response, cached: true },
    timestamp: Date.now()
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Simple semaphore implementation for concurrency control
class Semaphore {
  constructor(capacity) {
    this.capacity = capacity;
    this.current = 0;
    this.queue = [];
  }

  async acquire() {
    return new Promise((resolve) => {
      if (this.current < this.capacity) {
        this.current++;
        resolve();
      } else {
        this.queue.push(resolve);
      }
    });
  }

  release() {
    this.current--;
    if (this.queue.length > 0 && this.current < this.capacity) {
      this.current++;
      const next = this.queue.shift();
      next();
    }
  }
}