interface OpenAPISpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  servers?: Array<{ url: string }>;
  paths: {
    [path: string]: {
      [method: string]: {
        summary?: string;
        description?: string;
        tags?: string[];
        operationId?: string;
        parameters?: Array<{
          name: string;
          in: string;
          required?: boolean;
          schema?: any;
          description?: string;
        }>;
        requestBody?: any;
        responses?: any;
      };
    };
  };
  tags?: Array<{ name: string; description?: string }>;
}

interface SDKFunction {
  (params?: Record<string, any>): Promise<any>;
}

interface ServiceRegistry {
  [serviceName: string]: {
    [functionName: string]: SDKFunction;
  };
}

const CONFIG = {
  OPENAPI_URL: 'https://brat.siputzx.my.id/swagger/json',
  BASE_URL: 'https://brat.siputzx.my.id',
  TIMEOUT: 30000,
  MEDIA_TAGS: ['Image', 'GIF', 'Video', 'Quote', 'iPhone', 'Nulis', 'Meme']
};

class BratState {
  private static instance: BratState;
  private services: ServiceRegistry = {};
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private constructor() {}

  static getInstance(): BratState {
    if (!BratState.instance) {
      BratState.instance = new BratState();
    }
    return BratState.instance;
  }

  getServices(): ServiceRegistry {
    return this.services;
  }

  setServices(services: ServiceRegistry): void {
    this.services = services;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  setInitialized(value: boolean): void {
    this.initialized = value;
  }

  getInitPromise(): Promise<void> | null {
    return this.initPromise;
  }

  setInitPromise(promise: Promise<void> | null): void {
    this.initPromise = promise;
  }

  reset(): void {
    this.services = {};
    this.initialized = false;
    this.initPromise = null;
  }
}

function normalizeTagName(tag: string): string {
  return tag.replace(/\s+/g, '').replace(/-/g, '');
}

function normalizeFunctionName(name: string): string {
  return name.replace(/\s+/g, '').replace(/-/g, '');
}

function buildQueryString(params: Record<string, any>): string {
  const query = Object.entries(params)
    .filter(([_, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  
  return query ? `?${query}` : '';
}

function createFunctionName(path: string): string {
  const segments = path.split('/').filter(p => p && !p.startsWith(':') && !p.startsWith('{'));
  const lastSegment = segments[segments.length - 1] || 'unknown';
  return normalizeFunctionName(lastSegment.charAt(0).toUpperCase() + lastSegment.slice(1).toLowerCase());
}

function validateParams(params: Record<string, any> = {}, requiredParams: string[]): void {
  const missing = requiredParams.filter(param => !(param in params) || params[param] === undefined);
  
  if (missing.length > 0) {
    throw new Error(`Missing required parameters: ${missing.join(', ')}`);
  }
}

async function fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONFIG.TIMEOUT);
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return response;
  } finally {
    clearTimeout(timeout);
  }
}

function isMediaEndpoint(tags: string[]): boolean {
  return tags.some(tag => CONFIG.MEDIA_TAGS.includes(tag));
}

async function executeRequest(
  path: string,
  method: string,
  params: Record<string, any> = {},
  isMedia: boolean = false
): Promise<any> {
  const queryString = method.toUpperCase() === 'GET' ? buildQueryString(params) : '';
  const url = `${CONFIG.BASE_URL}${path}${queryString}`;
  
  try {
    const fetchOptions: RequestInit = {
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': '@siputzx/sdk'
      }
    };
    
    if (method.toUpperCase() === 'POST' && Object.keys(params).length > 0) {
      fetchOptions.body = JSON.stringify(params);
    }
    
    const response = await fetchWithTimeout(url, fetchOptions);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    if (isMedia) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.startsWith('image/') || contentType.startsWith('video/')) {
        const buffer = await response.arrayBuffer();
        return {
          data: Buffer.from(buffer),
          contentType,
          buffer: Buffer.from(buffer)
        };
      }
    }
    
    const data = await response.json();
    return data;
    
  } catch (error) {
    throw new Error(`Brat API request failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

async function loadOpenAPISpec(): Promise<OpenAPISpec> {
  try {
    const response = await fetchWithTimeout(CONFIG.OPENAPI_URL);
    
    if (!response.ok) {
      throw new Error(`Failed to load OpenAPI spec: ${response.status} ${response.statusText}`);
    }
    
    const spec: OpenAPISpec = await response.json();
    
    if (!spec.paths || typeof spec.paths !== 'object') {
      throw new Error('Invalid OpenAPI spec: missing or invalid paths');
    }
    
    return spec;
    
  } catch (error) {
    throw new Error(`Failed to load Brat OpenAPI specification: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

function buildApiFunction(path: string, method: string, operation: any): SDKFunction {
  const parameters = operation.parameters || [];
  const requiredParams = parameters
    .filter((p: any) => p.in === 'query' && p.required)
    .map((p: any) => p.name);
  
  const tags = operation.tags || [];
  const isMedia = isMediaEndpoint(tags);
  
  const dynamicFunction: SDKFunction = async (params: Record<string, any> = {}) => {
    validateParams(params, requiredParams);
    return executeRequest(path, method, params, isMedia);
  };
  
  return dynamicFunction;
}

function buildServices(spec: OpenAPISpec): ServiceRegistry {
  const services: ServiceRegistry = {};
  
  for (const [path, pathItem] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!operation || typeof operation !== 'object') continue;
      
      const tags = operation.tags || ['Uncategorized'];
      const functionName = createFunctionName(path);
      const apiFunction = buildApiFunction(path, method, operation);
      
      for (const tag of tags) {
        const normalizedTag = normalizeTagName(tag);
        
        if (!services[normalizedTag]) {
          services[normalizedTag] = {};
        }
        services[normalizedTag][functionName] = apiFunction;
      }
    }
  }
  
  return services;
}

export async function InitBrat(forceRefresh = false): Promise<void> {
  const state = BratState.getInstance();
  
  if (state.isInitialized() && !forceRefresh) {
    return;
  }
  
  const existingPromise = state.getInitPromise();
  if (existingPromise && !forceRefresh) {
    return existingPromise;
  }
  
  const initPromise = (async () => {
    try {
      if (forceRefresh) {
        state.reset();
      }
      
      const spec = await loadOpenAPISpec();
      const services = buildServices(spec);
      state.setServices(services);
      state.setInitialized(true);
      state.setInitPromise(null);
      
    } catch (error) {
      state.setInitPromise(null);
      throw error;
    }
  })();
  
  state.setInitPromise(initPromise);
  return initPromise;
}

export function getBratService(serviceName: string): Record<string, SDKFunction> {
  const state = BratState.getInstance();
  
  if (!state.isInitialized()) {
    throw new Error('Brat API not initialized. Call InitBrat() first.');
  }
  
  const services = state.getServices();
  const normalizedName = normalizeTagName(serviceName);
  const service = services[normalizedName];
  
  if (!service) {
    const available = Object.keys(services).join(', ');
    throw new Error(`Service '${serviceName}' not found. Available services: ${available}`);
  }
  
  return service;
}

export function listBratServices(): string[] {
  const state = BratState.getInstance();
  
  if (!state.isInitialized()) {
    throw new Error('Brat API not initialized. Call InitBrat() first.');
  }
  
  return Object.keys(state.getServices());
}

export function getBratInfo() {
  const state = BratState.getInstance();
  
  return {
    name: 'Brat API',
    version: '2.1.0',
    initialized: state.isInitialized(),
    baseUrl: CONFIG.BASE_URL,
    services: state.isInitialized() ? listBratServices() : []
  };
}

class BratAPIClient {
  [key: string]: any;

  constructor() {
    return new Proxy(this, {
      get: (target, serviceName: string | symbol) => {
        if (typeof serviceName === 'symbol') return undefined;
        if (serviceName in target) return (target as any)[serviceName];
        
        const state = BratState.getInstance();
        if (!state.isInitialized()) {
          throw new Error('Brat API not initialized. Call InitBrat() first.');
        }
        
        const services = state.getServices();
        const normalizedName = normalizeTagName(serviceName);
        const service = services[normalizedName];
        
        if (!service) {
          return undefined;
        }
        
        return new Proxy(service, {
          get: (svc, functionName: string | symbol) => {
            if (typeof functionName === 'symbol') return undefined;
            const normalizedFunc = normalizeFunctionName(functionName);
            return svc[normalizedFunc] || svc[functionName];
          }
        });
      }
    });
  }
}

export const BratAPI = new BratAPIClient();

export default BratAPI;