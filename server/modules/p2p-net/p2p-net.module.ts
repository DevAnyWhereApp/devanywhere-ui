import { createP2pNetRouter } from './p2p-net.routes.js';
import { createP2pNetService } from './p2p-net.service.js';

const p2pNetService = createP2pNetService();

/** p2p-net proxy router assembled for the authenticated server mount. */
export const p2pNetRoutes = createP2pNetRouter(p2pNetService);
