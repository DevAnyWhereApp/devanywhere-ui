/** Used by the standalone-shell module and the terminal module: renders a full-page terminal. */
export { default as Shell } from '@/modules/shell/Shell';
/** Used by the terminal module to drive its own xterm surface through the shared shell websocket engine. */
export { useShellRuntime } from '@/modules/shell/hooks/useShellRuntime';
/** Used by the terminal module to send engine frames on its own tab sockets (e.g. the undo-close expiry `close`). */
export { sendSocketMessage } from '@/modules/shell/utils/socket';
