declare module "*.html?raw" { const s: string; export default s }
declare module "*.js?raw" { const s: string; export default s }
declare module "*.webmanifest?raw" { const s: string; export default s }
declare module 'virtual:seed' { const seed: () => string; export default seed }
