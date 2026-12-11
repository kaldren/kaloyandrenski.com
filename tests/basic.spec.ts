import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';

// ?nointro skips the homepage intro video so it doesn't cover the links under test.
const homePageUrl = `${pathToFileURL(
  path.resolve(__dirname, '../src/index.html'),
).toString()}?nointro`;

const certifications = [
  'Microsoft Frontier Transformation Engineer',
  'Microsoft Certified: Agentic AI Business Solutions Architect',
  'Microsoft Certified: Azure Solutions Architect Expert',
  'Microsoft Certified: DevOps Engineer Expert',
  'Microsoft Certified: Azure AI Apps and Agents Developer Associate',
  'Microsoft Certified: Azure Developer Associate',
  'Microsoft Certified: Azure Administrator Associate',
  'Microsoft Certified: Azure AI Fundamentals',
  'Microsoft Certified: Azure Fundamentals',
  'GitHub Copilot',
];

// External links open in a new tab. The test only checks that each one opens the
// right address, so those tabs get an empty stand-in page instead of loading the
// real site. That keeps the test fast and independent of LinkedIn and Microsoft
// Learn being up, which made it time out in CI. The homepage itself is a file://
// URL, so every http(s) page load here is one of those tabs; fonts and other
// subresources still load normally.
test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\//, (route) =>
    route.request().isNavigationRequest()
      ? route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' })
      : route.continue(),
  );
});

async function expectNewTab(page: Page, link: Locator) {
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^https:\/\//);
  const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await popup.waitForLoadState('domcontentloaded');
  expect(popup.url()).toBe(new URL(href!).toString());
  await popup.close();
}

test('homepage links work', async ({ page }) => {
  await page.goto(homePageUrl);

  await page.getByRole('link', { name: 'Get in touch' }).click();
  await expect(page).toHaveURL(/#contact$/);

  await expectNewTab(page, page.getByRole('link', { name: 'View the source' }));
  await expectNewTab(page, page.getByRole('link', { name: 'LinkedIn' }));
  await expectNewTab(page, page.getByRole('link', { name: 'System Shogun' }));

  await page.getByRole('link', { name: 'About' }).click();
  await page.getByRole('link', { name: 'Certifications' }).click();
  for (const certification of certifications) {
    await expectNewTab(
      page,
      page.getByRole('link', { name: 'View certification details', description: certification }),
    );
  }
});
