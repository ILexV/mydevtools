import type { APIRoute } from 'astro';
import { strToU8, zipSync } from 'fflate';
import { LOCALE_CODES } from '@/registry/locales';
import { buildCatalog } from '@/registry/catalog';
import { localizedPath } from '@/lib/url';
import { t } from '@/i18n/messages';
import background from '../../extension/background.js?raw';

export function getStaticPaths() {
  return ['chrome', 'firefox'].map(browser => ({ params: { browser } }));
}

export const GET: APIRoute = ({ params, site }) => {
  const firefox = params.browser === 'firefox';
  const manifest = {
    manifest_version: 3,
    name: 'MyDevTools',
    version: '1.0.0',
    action: { default_title: 'MyDevTools' },
    permissions: ['contextMenus'],
    background: firefox ? { scripts: ['background.js'] } : { service_worker: 'background.js' },
    ...(firefox && { browser_specific_settings: { gecko: {
      id: 'quick-tools@mydevtools.app', data_collection_permissions: { required: ['none'] },
    } } }),
  };
  const menus = Object.fromEntries(LOCALE_CODES.map(lang => [lang, {
    base: new URL(localizedPath(lang), site).href,
    shortcuts: { desktop: t(lang, 'desktop', 'OpenDesktop'), recipes: t(lang, 'recipes', 'Nav') },
    categories: buildCatalog(lang).categories.map(({ id, label, tools }) => ({
      id: `category:${id}`, title: label,
      tools: Object.fromEntries(tools.map(tool => [tool.slug, tool.title])),
    })),
  }]));
  const archive = zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'background.js': strToU8(`const menus = ${JSON.stringify(menus)};\n${background}`),
  }, { mtime: new Date(2020, 0, 1) });
  return new Response(archive, { headers: { 'Content-Type': 'application/zip' } });
};
