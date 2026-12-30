import type { Socket } from 'socket.io-client';
import { connect as connectToLaptop } from '@codemixer/networking/client/connection';
import { reportTrouble as report } from '@codemixer/networking/client/trouble';
import type { ClientToServer, ServerToClient } from '../../../shared/protocol.ts';

export type Connection = Socket<ServerToClient, ClientToServer>;

export const connect = (): Connection => connectToLaptop<ServerToClient, ClientToServer>();

/** Says which part of the page someone was on when something went wrong. */
export const reportTrouble = (socket: Connection): void => report(
  (what) => socket.emit('trouble', what),
  () => document.querySelector('#step-look:not([hidden]), #step-photos:not([hidden]), #join:not([hidden]) > :not([hidden]), #game:not([hidden])')?.id ?? '?',
);
