/** The web server on the host's laptop that phones and the TV connect to. */
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import express from 'express';
import QRCode from 'qrcode';
import { Server, type DefaultEventsMap } from 'socket.io';
import { lanAddresses } from './addresses.ts';
import type { Credentials } from './tls.ts';

export interface HostOptions {
  publicUrl?: URL | null;
  /** Serve over HTTPS with these instead of plain HTTP. */
  tls?: Credentials | null;
  /** The largest message a browser may send. */
  maxMessageBytes?: number;
}

export function createHost<
  ToHost extends object = DefaultEventsMap, ToBrowser extends object = DefaultEventsMap,
>({ publicUrl = null, tls = null, maxMessageBytes = 256 * 1024 }: HostOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  const http = tls ? createSecureServer(tls, app) : createServer(app);
  const io = new Server<ToHost, ToBrowser>(http, {
    serveClient: false,
    // Notice phones that have wandered off within about ten seconds.
    pingInterval: 4000,
    pingTimeout: 6000,
    maxHttpBufferSize: maxMessageBytes,
  });

  /** The address to put in the QR code. Worked out on demand, as Wi-Fi can change. */
  const joinUrl = (): string => {
    if (publicUrl) return publicUrl.href.replace(/\/$/, '');
    const { port } = http.address() as AddressInfo;
    return `${tls ? 'https' : 'http'}://${lanAddresses()[0] ?? 'localhost'}:${port}`;
  };

  return {
    app,
    http,
    io,
    joinUrl,
    /** What the TV shows for people to scan. */
    async joinInfo(): Promise<{ joinUrl: string; qrSvg: string }> {
      const url = joinUrl();
      return { joinUrl: url, qrSvg: await QRCode.toString(url, { type: 'svg', margin: 2 }) };
    },
  };
}
