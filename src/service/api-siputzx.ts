interface OpenAPISpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  servers: Array<{ url: string }>;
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
  OPENAPI_URL: 'https://raw.githubusercontent.com/apisku/.github/refs/heads/main/siputzx-openapi.json',
  SERVERS: [
    'https://srv-netlify.netlify.app',
    'https://srv-vercel.vercel.app',
    'https://srv-cf.shere.workers.dev',
    'https://srv-koyeb.koyeb.app',
    'https://srv-railway.up.railway.app'
  ],
  MAX_RETRIES: 5,
  TIMEOUT: 30000
};

class SiputzxState {
  private static instance: SiputzxState;
  private services: ServiceRegistry = {};
  private activeServerIndex = 0;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private constructor() {}

  static getInstance(): SiputzxState {
    if (!SiputzxState.instance) {
      SiputzxState.instance = new SiputzxState();
    }
    return SiputzxState.instance;
  }

  getServices(): ServiceRegistry {
    return this.services;
  }

  setServices(services: ServiceRegistry): void {
    this.services = services;
  }

  getActiveServerIndex(): number {
    return this.activeServerIndex;
  }

  rotateServer(): void {
    this.activeServerIndex = (this.activeServerIndex + 1) % CONFIG.SERVERS.length;
  }

  resetServerIndex(): void {
    this.activeServerIndex = 0;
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
    this.activeServerIndex = 0;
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

async function executeRequest(path: string, method: string, params: Record<string, any> = {}): Promise<any> {
  const state = SiputzxState.getInstance();
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt < CONFIG.MAX_RETRIES; attempt++) {
    const serverIndex = state.getActiveServerIndex();
    const baseUrl = CONFIG.SERVERS[serverIndex];
    const queryString = buildQueryString(params);
    const url = `${baseUrl}${path}${queryString}`;
    
    try {
      const response = await fetchWithTimeout(url, {
        method: method.toUpperCase(),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': '@siputzx/sdk'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      state.resetServerIndex();
      return data;
      
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      state.rotateServer();
      
      if (attempt < CONFIG.MAX_RETRIES - 1) {
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
  }
  
  throw new Error(`All servers failed after ${CONFIG.MAX_RETRIES} attempts. Last error: ${lastError?.message || 'Unknown error'}`);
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
    throw new Error(`Failed to load OpenAPI specification: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

function buildApiFunction(path: string, method: string, operation: any): SDKFunction {
  const parameters = operation.parameters || [];
  const requiredParams = parameters
    .filter((p: any) => p.in === 'query' && p.required)
    .map((p: any) => p.name);
  
  const dynamicFunction: SDKFunction = async (params: Record<string, any> = {}) => {
    validateParams(params, requiredParams);
    return executeRequest(path, method, params);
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

export async function InitSiputzx(forceRefresh = false): Promise<void> {
  const state = SiputzxState.getInstance();
  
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

export function getSiputzxService(serviceName: string): Record<string, SDKFunction> {
  const state = SiputzxState.getInstance();
  
  if (!state.isInitialized()) {
    throw new Error('Siputzx API not initialized. Call InitSiputzx() first.');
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

export function listSiputzxServices(): string[] {
  const state = SiputzxState.getInstance();
  
  if (!state.isInitialized()) {
    throw new Error('Siputzx API not initialized. Call InitSiputzx() first.');
  }
  
  return Object.keys(state.getServices());
}

export function getSiputzxInfo() {
  const state = SiputzxState.getInstance();
  
  return {
    name: 'Siputzx API',
    version: '1.0.0',
    initialized: state.isInitialized(),
    activeServer: CONFIG.SERVERS[state.getActiveServerIndex()],
    availableServers: CONFIG.SERVERS.length,
    services: state.isInitialized() ? listSiputzxServices() : []
  };
}

class SiputzxAPIClient {
  [key: string]: any;

  constructor() {
    return new Proxy(this, {
      get: (target, serviceName: string | symbol) => {
        if (typeof serviceName === 'symbol') return undefined;
        if (serviceName in target) return (target as any)[serviceName];
        
        const state = SiputzxState.getInstance();
        if (!state.isInitialized()) {
          throw new Error('Siputzx API not initialized. Call InitSiputzx() first.');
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

export const SiputzxAPI = new SiputzxAPIClient();

export default SiputzxAPI;