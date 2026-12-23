// Web běží jako obyčejné soubory a žádný server nemá. Quasar tenhle soubor jen vyžaduje,
// aby uměl stránky předem vykreslit. Vykreslení spouští prerender.mjs.
export const create = () => {}
export const listen = () => {}
export const close = () => {}
export const serveStaticContent = () => () => {}
export const renderPreloadTag = () => ''
