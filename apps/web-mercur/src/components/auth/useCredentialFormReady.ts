'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

// Keep credential inputs and submission disabled until React owns the form.
export function useCredentialFormReady(): boolean {
  return useSyncExternalStore(subscribe, onClient, onServer);
}
