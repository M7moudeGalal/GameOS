import type React from 'react';

export interface ElectronWebviewElement extends HTMLElement {
  src: string;
  partition: string;
  useragent?: string;
  allowpopups?: boolean;
  reload: () => void;
  goBack: () => void;
  goForward: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  loadURL: (url: string) => Promise<void>;
  getTitle: () => string;
  getURL: () => string;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      webview: React.DetailedHTMLProps<
        React.HTMLAttributes<ElectronWebviewElement> & {
          src?: string;
          partition?: string;
          useragent?: string;
          allowpopups?: boolean;
        },
        ElectronWebviewElement
      >;
    }
  }
}
