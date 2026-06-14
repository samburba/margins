import { test, expect } from '@playwright/test';

// These cover the things jsdom can't prove: real layout, connector geometry that
// tracks independent panel scrolling, hover/focus spotlighting, theming, and the
// live select-to-annotate flow.

test.describe('view mode (published.html)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/demo/published.html');
    await page.waitForSelector('mark[data-ann]');
  });

  test('renders one mark + one note + one connector per annotation', async ({ page }) => {
    const marks = await page.locator('mark[data-ann]').count();
    const notes = await page.locator('.cr-note').count();
    expect(marks).toBeGreaterThan(0);
    expect(notes).toEqual(marks);
    // At least some connectors are drawn (those whose endpoints are in view).
    await expect(page.locator('svg.cr-connectors path.cr-line').first()).toBeVisible();
  });

  test('connectors recompute when layout changes', async ({ page }) => {
    // Stay above the 720px stacking breakpoint so the two-panel view + lines persist.
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.waitForTimeout(150);
    const line = page.locator('svg.cr-connectors path.cr-line').first();
    const before = await line.getAttribute('d');
    await page.setViewportSize({ width: 860, height: 800 });
    await page.waitForTimeout(200); // allow the ResizeObserver -> rAF redraw
    const after = await line.getAttribute('d');
    expect(after).not.toEqual(before);
  });

  test('hovering a note spotlights the pair', async ({ page }) => {
    await page.locator('.cr-note').first().hover();
    await expect(page.locator('[data-margins]')).toHaveClass(/cr-has-focus/);
  });

  test('dark theme changes the surface colour', async ({ page }) => {
    const bg = () =>
      page.locator('.cr-text').evaluate((el) => getComputedStyle(el).backgroundColor);
    const light = await bg();
    await page.locator('[data-margins]').evaluate((el) => el.classList.add('cr-theme-dark'));
    expect(await bg()).not.toEqual(light);
  });
});

test('edit mode: selecting text creates an annotation + connector', async ({ page }) => {
  await page.goto('/demo/index.html');
  // The editor demo mounts blank with the poem loaded; wait for the source to appear.
  await page.waitForFunction(() => {
    const b = document.querySelector('.cr-text-body');
    return !!b && (b.textContent?.length ?? 0) > 20;
  });

  // Programmatically select the first 18 characters and fire the mouseup the
  // selection handler listens for.
  await page.evaluate(() => {
    const body = document.querySelector('.cr-text-body') as HTMLElement;
    const textNode = body.firstChild as Text;
    const range = document.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, 18);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });

  await expect(page.locator('mark[data-ann]')).toHaveCount(1);
  await expect(page.locator('.cr-note')).toHaveCount(1);
  await expect(page.locator('svg.cr-connectors path.cr-line')).toHaveCount(1);
});
