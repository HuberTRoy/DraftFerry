import { sourceForPublisher } from '../../../scripts/article-source.mjs';
import { assertRichEditor, fieldValue, inCdpPage, pasteArticle, submitOnce } from '../../../scripts/cdp-publish.mjs';
import { inspectHtml } from '../../../scripts/rich-article.mjs';
import { loadLocalProfile } from '../../../scripts/local-profile.mjs';

async function verifyEditor(editor, expected) {
  await assertRichEditor(editor, { ...expected, links: [] });
  // Teletype renders spans. Its rich copy format retains the destinations.
  // Use an isolated DataTransfer so the system clipboard stays untouched.
  if (!expected.links.length && !await editor.locator('span.link').count()) return;
  await editor.focus();
  await editor.selectText();
  const links = await editor.evaluate(element => {
    const data = new DataTransfer();
    element.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
    const fragment = JSON.parse(data.getData('teletype/fragment'));
    const result = [];
    function visit(node) {
      if (node.format?.link) result.push({ href: node.format.link, label: node.text.trim() });
      if (Array.isArray(node.value)) node.value.forEach(visit);
    }
    visit(fragment);
    return result;
  });
  if (JSON.stringify(links) !== JSON.stringify(expected.links)) throw Error('Teletype draft links changed.');
}

async function verifyPublic(browser, permalink, title, expected) {
  const guest = await browser.newContext();
  try {
    const page = await guest.newPage();
    const response = await page.goto(permalink, { waitUntil: 'domcontentloaded' });
    if (!response?.ok() || page.url() !== permalink) throw Error('Public URL unavailable.');
    await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor();
    await assertRichEditor(page.locator('article.article__content'), expected);
  } finally {
    await guest.close();
  }
}

async function main() {
  const options = await sourceForPublisher({ account: { type: 'string' } });
  const { article } = options;
  if (!options.draft && !options.publish) return article;
  if (options.origin || options.dashboard || article.canonicalUrl) throw Error('Teletype does not support origin, dashboard or canonical URL overrides.');
  const profile = loadLocalProfile();
  const account = (options.account ?? profile.targets.teletype?.account ?? '').replace(/^@/, '');
  if (!/^[\w-][\w.-]*$/.test(account)) throw Error('Provide the Teletype handle with --account.');
  const blog = 'https://teletype.in/@' + account;
  const editorUrl = blog + '/editor';
  const saved = options['draft-url'];
  const isDraft = url => url.startsWith(editorUrl + '/') && /^[\w-]+$/.test(url.slice(editorUrl.length + 1));
  if (saved !== undefined && !isDraft(saved)) throw Error('Invalid draft URL for this account.');
  process.env.DRAFTFERRY_TELETYPE_CDP_URL = profile.env.DRAFTFERRY_TELETYPE_CDP_URL || profile.env.CDP_URL || '';
  return inCdpPage('teletype', async page => {
    await page.bringToFront();
    const title = page.locator('.editor.m_line[contenteditable=true]');
    const editor = page.locator('.editorPage__text[contenteditable=true]');
    const settings = page.getByRole('button', { name: 'Publish', exact: true });
    async function open(url) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.getByRole('link', { name: '@' + account, exact: true }).waitFor();
      await settings.waitFor();
      if (page.url() !== url || await page.locator('.editorPage__author_link').getAttribute('href') !== blog) {
        throw Error('Unexpected Teletype account or editor.');
      }
    }
    await open(saved || editorUrl);
    const expected = await page.evaluate(inspectHtml, article.html);
    if (!saved) {
      await pasteArticle(page, title, editor, article, verifyEditor);
      await settings.click();
      await page.waitForURL(url => isDraft(url.href), { timeout: 30000 });
      await page.getByPlaceholder('article-name').waitFor();
      await open(page.url());
    }
    const draftUrl = page.url();
    if ((await fieldValue(title)).trim() !== article.title) throw Error('Saved title differs from source.');
    await verifyEditor(editor, expected);
    if (options.draft) return { status: 'draft', draftUrl };
    await settings.click();
    const visibility = page.getByRole('radio', { name: /^Public Anyone/ });
    await visibility.waitFor();
    if (!await visibility.isChecked()) throw Error('Expected public visibility.');
    const slug = await page.getByPlaceholder('article-name').inputValue();
    if (!/^[\w-]+$/.test(slug) || page.url() !== draftUrl) throw Error('Unexpected publication path.');
    const permalink = blog + '/' + slug;
    const confirm = page.getByText('Publish Now', { exact: true });
    await confirm.waitFor();
    return submitOnce('teletype', blog, [article.title, article.html], async () => {
      await confirm.click();
      await page.waitForURL(permalink, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await verifyPublic(page.context().browser(), permalink, article.title, expected);
      return { status: 'published', draftUrl, permalink };
    });
  });
}

main().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
