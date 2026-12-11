/** Static export: the web app is local-first and talks to the API only for sync and AI.
 *  POOSHA_RELATIVE=1 emits relative asset URLs so the export can be hosted under any path. */
const rel = process.env.POOSHA_RELATIVE === '1';
export default { output: 'export', transpilePackages: ['@poosha/core', '@poosha/api-client', '@poosha/ui'], images: { unoptimized: true }, ...(rel ? { assetPrefix: '.' } : {}) };
