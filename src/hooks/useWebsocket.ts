import { useSyncExternalStore } from 'react';
import { subscribe, getSnapshot } from './useSocketStore.ts'

export function useWebSocketStore() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export {
  connect,
  sendMessage,
  sendBinary,
  handleDownloadFile,
  resetTransferState
} from './useSocketStore.ts'
