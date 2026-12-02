import { useSyncExternalStore } from 'react';
import { getApiCalls, subscribeApiCalls } from '../core/store';
import { ApiCall } from '../core/types';

/** Live list of recorded calls, newest first. */
export function useApiCalls(): ApiCall[] {
  return useSyncExternalStore(subscribeApiCalls, getApiCalls, getApiCalls);
}
