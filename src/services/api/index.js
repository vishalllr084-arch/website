import { httpAdapter } from './httpAdapter';
import { mockAdapter } from './mockAdapter';

/** The only place that decides where data comes from. Set VITE_API_MODE in .env. */
export const API_MODE = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock';
export const api = API_MODE === 'http' ? httpAdapter : mockAdapter;
