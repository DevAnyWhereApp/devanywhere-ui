// Never exits on its own and ignores all input; the fork provider's command
// timeout kills it. Used to exercise the real spawn path's wedge guard.
setTimeout(() => process.exit(0), 10_000);
