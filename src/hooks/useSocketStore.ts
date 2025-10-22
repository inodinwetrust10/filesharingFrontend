type ConnectionStatus = 'connecting' | 'open' | 'closed';
export type TransferState = 'idle' | 'sending' | 'receiving' | 'completed';
export interface FileMetadata { name: string; size: number; type: string; }
type Listener = () => void;

interface JsonMessage {
  type?: string;
  content?: any;
  message?: string;
  payload?: FileMetadata;
  from?: string;
  error?: string
}

interface StoreSnapshot {
  status: ConnectionStatus;
  lastJsonMessage: JsonMessage | null;
  allOnlineUsers: string[];
  transferState: TransferState;
  incomingFile: FileMetadata | null;
  fileSender: string | null;
  progress: number;
  bytesReceived: number;
}

class WebSocketStore {
  private ws: WebSocket | null = null;
  private subscribers: Set<Listener> = new Set();
  private currentSnapshot: StoreSnapshot;

  public status: ConnectionStatus = 'closed';
  public lastJsonMessage: JsonMessage | null = null;
  public allOnlineUsers: string[] = [];

  public transferState: TransferState = 'idle';
  public incomingFile: FileMetadata | null = null;
  public fileSender: string | null = null;
  public progress: number = 0;
  public bytesReceived: number = 0;

  private receivedChunks: Blob[] = [];
  private totalSize: number = 0;
  private updateCounter: number = 0;
  private fileTransferTimeout: number | null = null;

  constructor() {
    this.currentSnapshot = this.createSnapshot();
  }

  private createSnapshot(): StoreSnapshot {
    return {
      status: this.status,
      lastJsonMessage: this.lastJsonMessage,
      allOnlineUsers: this.allOnlineUsers,
      transferState: this.transferState,
      incomingFile: this.incomingFile,
      fileSender: this.fileSender,
      progress: this.progress,
      bytesReceived: this.bytesReceived,
    };
  }

  private notify = () => {
    this.currentSnapshot = this.createSnapshot();
    this.subscribers.forEach(cb => cb());
  }

  public subscribe = (callback: Listener): () => void => {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  private cleanupFileTransfer = () => {
    if (this.fileTransferTimeout) {
      clearTimeout(this.fileTransferTimeout);
      this.fileTransferTimeout = null;
    }
    this.receivedChunks = [];
    this.bytesReceived = 0;
    this.totalSize = 0;
    this.updateCounter = 0;
  }

  private resetAllState = () => {
    this.cleanupFileTransfer();
    this.transferState = 'idle';
    this.incomingFile = null;
    this.fileSender = null;
    this.progress = 0;
    this.allOnlineUsers = [];
    this.lastJsonMessage = null;
  }

  public connect = (url: string) => {
    if (this.ws) return; // Prevent multiple connections

    this.status = 'connecting';
    this.ws = new WebSocket(url);
    this.notify();

    this.ws.onopen = () => {
      this.status = 'open';
      this.notify();
    };

    this.ws.onclose = () => {
      this.status = 'closed';
      this.ws = null;
      this.resetAllState();
      this.notify();
    };

    this.ws.onerror = () => {
      this.status = 'closed';
      this.ws = null;
      this.resetAllState();
      this.notify();
    };

    this.ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        this.handleJsonMessage(event.data);
      } else if (event.data instanceof Blob) {
        this.handleBinaryMessage(event.data);
      }
      this.notify();
    };
  }

  private handleJsonMessage = (data: string) => {
    try {
      const parsed: JsonMessage = JSON.parse(data);
      this.lastJsonMessage = parsed;

      if (parsed.type === 'allonlineusers') {
        this.allOnlineUsers = Array.isArray(parsed.content) ? parsed.content : [];
      } else if (parsed.message === 'file-start') {
        this.cleanupFileTransfer();

        this.totalSize = parsed.payload?.size || 0;
        this.incomingFile = parsed.payload || null;
        this.fileSender = parsed.from || null;
        this.progress = 0;
        this.transferState = 'receiving';

        this.fileTransferTimeout = setTimeout(() => {
          console.error('File transfer timed out');
          this.resetTransferState();
        }, 30000);
      } else if (parsed.message === 'file-end') {
        if (this.fileTransferTimeout) {
          clearTimeout(this.fileTransferTimeout);
          this.fileTransferTimeout = null;
        }
        this.progress = 100;
        this.transferState = 'completed';
      }
    } catch (e) {
      console.error("Failed to parse message:", e);
    }
  }

  private handleBinaryMessage = (data: Blob) => {
    if (this.transferState !== 'receiving') return; // Ignore stray chunks

    this.receivedChunks.push(data);
    this.bytesReceived += data.size;

    this.updateCounter++;
    if (this.updateCounter % 10 === 0 || this.bytesReceived >= this.totalSize) {
      if (this.totalSize > 0) {
        this.progress = Math.min(100, Math.round((this.bytesReceived / this.totalSize) * 100));
      }
    }
  }


  public sendMessage = (message: any) => {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('Cannot send message: WebSocket is not open');
    }
  }

  private HIGH_WATER_MARK = 1024 * 1024; // 1MB
  public sendBinary = (data: Blob): Promise<void> => {
    return new Promise((resolve, reject) => {
      const sendWhenReady = () => {
        if (this.ws?.readyState !== WebSocket.OPEN) {
          return reject(new Error("WebSocket closed during buffered send."));
        }
        if (this.ws.bufferedAmount < this.HIGH_WATER_MARK) {
          try {
            this.ws.send(data);
            resolve();
          } catch (error) {
            reject(error);
          }
        } else {
          setTimeout(sendWhenReady, 100);
        }
      };
      sendWhenReady();
    });
  }

  public handleDownloadFile = () => {
    if (!this.incomingFile || this.receivedChunks.length === 0) {
      console.warn('No file to download');
      return;
    }

    try {
      const fileBlob = new Blob(this.receivedChunks, { type: this.incomingFile.type });
      const url = URL.createObjectURL(fileBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = this.incomingFile.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.resetTransferState();
    } catch (error) {
      console.error('Failed to download file:', error);
      this.resetTransferState();
    }
  };

  public resetTransferState = () => {
    this.cleanupFileTransfer();
    this.transferState = 'idle';
    this.incomingFile = null;
    this.fileSender = null;
    this.progress = 0;
    this.notify();
  };

  public disconnect = () => {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.resetAllState();
    this.status = 'closed';
    this.notify();
  };
}

export const store = new WebSocketStore();

export const subscribe = store.subscribe;

export const getSnapshot = () => store['currentSnapshot'];

export const {
  connect,
  sendMessage,
  sendBinary,
  handleDownloadFile,
  resetTransferState,
  disconnect
} = store;
