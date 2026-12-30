import { io, type Socket } from 'socket.io-client';

/**
 * Connects a page to the laptop it came from. Every browser connection is made
 * here, so this is where another way of reaching the laptop would go.
 */
export const connect = <ToBrowser extends object, ToHost extends object>(): Socket<ToBrowser, ToHost> =>
  io({ transports: ['websocket'], reconnectionDelay: 400, reconnectionDelayMax: 2000 });
