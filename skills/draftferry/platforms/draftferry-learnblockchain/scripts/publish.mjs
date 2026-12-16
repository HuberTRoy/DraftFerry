import { sourceForPublisher } from '../../../scripts/article-source.mjs';
import { assertRichEditor, inCdpPage, submitOnce } from '../../../scripts/cdp-publish.mjs';
import { inspectHtml } from '../../../scripts/rich-article.mjs';
import { loadLocalProfile } from '../../../scripts/local-profile.mjs';

const origin = 'https://learnblockchain.cn';
const create = origin + '/article/create';
const isArticle = url => url.origin === origin && /^\/article\/\d+\/?$/.test(url.pathname);

async function verifyPublic(browser, permalink, title, expected) {
  const guest = await browser.newContext();
  try {
    const page = await guest.newPage();
    const response = await page.goto(permalink, { waitUntil: 'domcontentloaded' });
    if (!response?.ok() || page.url() !== permalink) throw Error('无法匿名访问文章，请检查审核状态。');
    await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor({ timeout: 8000 });
    await assertRichEditor(page.locator('article .markdown-body'), expected);
  } finally {
    await guest.close();
  }
}

async function main() {
  const options = await sourceForPublisher({
    account: { type: 'string' }, category: { type: 'string' },
    tag: { type: 'string', multiple: true }, type: { type: 'string', default: 'AI创作' },
  });
  const { article, category, tag: tags = [], type } = options;
  if (options.draft || options['draft-url'] || options.origin || options.dashboard || article.canonicalUrl) {
    throw Error('登链社区仅支持本地准备或直接发布，不支持远程草稿、指定站点或规范链接。');
  }
  if (![article.title, article.markdown].every(value => /\p{Script=Han}/u.test(value))) {
    throw Error('请为登链社区准备中文标题和中文正文。');
  }
  if (!options.publish) return article;
  const profile = loadLocalProfile();
  const account = options.account || profile.targets.learnblockchain?.account;
  if (!account || !category || !tags.length || !['AI创作', '原创'].includes(type)) {
    throw Error('请指定账号、分类、至少一个已有标签，文章类型限 AI创作 或 原创。');
  }
  process.env.DRAFTFERRY_LEARNBLOCKCHAIN_CDP_URL = profile.env.DRAFTFERRY_LEARNBLOCKCHAIN_CDP_URL || profile.env.CDP_URL || '';
  return inCdpPage('learnblockchain', async page => {
    await page.bringToFront();
    await page.goto(create, { waitUntil: 'domcontentloaded' });
    const user = page.locator('nav [data-site-nav-user-menu-trigger]');
    const title = page.locator('#title');
    const editor = page.locator('.bytemd-editor .CodeMirror');
    await editor.waitFor();
    if (page.url() !== create || (await user.innerText()).trim() !== account) throw Error('登链社区账号不匹配。');
    const expected = await page.evaluate(inspectHtml, article.html);
    const body = () => editor.evaluate(el => el.CodeMirror.getValue());
    // ByteMD can restore the exact local body without restoring the title.
    const previous = await body();
    if (!await title.inputValue() && (!previous || previous === article.markdown)) {
      await title.fill(article.title);
      if (!previous) await editor.evaluate((el, value) => el.CodeMirror.setValue(value), article.markdown);
    }
    if (await title.inputValue() !== article.title || await body() !== article.markdown) throw Error('编辑器中已有其他内容。');
    await assertRichEditor(page.locator('.bytemd-preview .markdown-body'), expected);
    await page.locator('#show_detail').click();
    const categories = page.locator('#category_id');
    const value = await categories.locator('option').evaluateAll((items, name) =>
      items.find(item => item.textContent.replace(/^\s*(?:\|--)?\s*/, '').trim() === name)?.value, category);
    if (!value || value === '0') throw Error('找不到指定分类。');
    await categories.selectOption(value);
    for (const tag of tags) {
      await page.locator('#select_tags-ts-control').fill(tag);
      await page.locator('.ts-dropdown').getByRole('option', { name: tag, exact: true }).click();
    }
    const selected = await page.locator('#select_tags').evaluate(el => Array.from(el.selectedOptions, o => o.text.trim()));
    if (JSON.stringify(selected.sort()) !== JSON.stringify([...tags].sort())) throw Error('标签不匹配。');
    const radio = name => page.getByRole('radio', { name, exact: true });
    await radio(type).check();
    if (!await radio('公开').isChecked() || !await radio(type).isChecked() || await categories.inputValue() !== value ||
        page.url() !== create || (await user.innerText()).trim() !== account ||
        await title.inputValue() !== article.title || await body() !== article.markdown) throw Error('发布前核对未通过。');
    return submitOnce('learnblockchain', account, [article.title, article.markdown], async () => {
      await page.locator('#submit_article').click();
      await page.waitForURL(isArticle, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(async () => {
        const message = await page.locator('[role=alert], .toast, .swal2-popup').first().innerText({ timeout: 1000 }).catch(() => '');
        throw Error('已尝试提交，请检查个人文章列表及审核状态，勿重复发布。' + message.slice(0, 180));
      });
      const permalink = origin + new URL(page.url()).pathname;
      try {
        await verifyPublic(page.context().browser(), permalink, article.title, expected);
      } catch {
        await page.getByRole('heading', { level: 1, name: article.title, exact: true }).waitFor();
        await assertRichEditor(page.locator('article .markdown-body'), expected);
        const profileUrl = await page.locator('article').getByRole('link', { name: account, exact: true })
          .first().getAttribute('href', { timeout: 2500 }).catch(() => null);
        if (profileUrl?.startsWith(origin + '/')) {
          await page.goto(profileUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
          const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
          if (text.includes(article.title + ' 审核中')) return { status: 'pending_review', permalink };
        }
        return { status: 'public_unverified', permalink };
      }
      return { status: 'published', permalink };
    });
  });
}

main().then(result => {
  console.log(JSON.stringify(result, null, 2));
  if (result.status && result.status !== 'published') process.exitCode = 1;
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
