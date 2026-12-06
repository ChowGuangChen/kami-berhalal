export type GeminiTestResult =
  | { status: 'connected' }
  | { status: 'not_configured' }
  | { status: 'failed'; reason: 'credentials' | 'quota' | 'model' | 'unavailable' };
