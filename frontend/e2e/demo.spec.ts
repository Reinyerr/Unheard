import { expect, test, type Page } from '@playwright/test';

// Real localhost app, published research and restored FLEURS audio. Fault routes
// only abort requests; they never supply fabricated research/provider responses.
test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const host = new URL(route.request().url()).hostname;
    return ['127.0.0.1', 'localhost'].includes(host) ? route.continue() : route.abort();
  });
});

async function urdu(page: Page) {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Selected language', exact: true }).selectOption('urdu');
}

test('network-unreachable backend retains the complete saved journey without provider replay', async ({ page }) => {
  let backendPosts = 0;
  page.on('request', request => { if (request.url().includes(':8000/') && request.method() === 'POST') backendPosts++; });
  await page.route('http://127.0.0.1:8000/**', route => route.abort('connectionrefused'));
  await urdu(page);
  await page.getByRole('button', { name: 'Next: Audio samples' }).click();
  await expect(page.getByRole('region', { name: 'Without a language hint transcription' }).getByText('10.6%', { exact: true })).toBeVisible();
  const audio = page.getByLabel('FLEURS recording urdu-1533', { exact: true });
  await audio.evaluate(async (node: HTMLAudioElement) => node.play());
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentTime)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Next: Your recording' }).click();
  await expect(page.getByRole('heading', { name: 'Your recording', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start recording' })).toBeDisabled();
  await page.getByRole('button', { name: 'Return to language map' }).click();
  await expect(page.getByRole('heading', { name: 'Language coverage by ward' })).toBeVisible();
  expect(backendPosts).toBe(0);
});

test('Urdu three acts: verified coverage, map, audio, metrics, live consent', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await urdu(page);
  const discover = page.locator('#discover');
  const lab = page.locator('#investigate');
  const recovery = page.locator('#demonstrate');
  await expect(discover.getByText(/Sources and boundary limitations|Keyboard, audio and reading options/)).toHaveCount(0);
  await expect(discover.getByRole('button', { name: /^Ward 10;/ })).toBeVisible();
  await discover.getByRole('button', { name: /^Ward 10;/ }).press('Enter');
  const detail = discover.getByRole('complementary', { name: 'Selected ward demographics' });
  for (const value of ['4,520', '6.12%', '73,830']) await expect(detail.getByText(value, { exact: true })).toBeVisible();
  await discover.getByRole('button', { name: 'Share of language base', exact: true }).click();
  await expect(discover.getByRole('button', { name: 'Share of language base', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Audio samples', exact: true }).click();
  const audio = lab.getByLabel('FLEURS recording urdu-1533', { exact: true });
  await audio.evaluate(async (node: HTMLAudioElement) => { await node.play(); });
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentTime)).toBeGreaterThan(.1);
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.duration)).toBeGreaterThan(0);
  await audio.evaluate((node: HTMLAudioElement) => node.pause());
  for (const mode of ['Without a language hint transcription', 'With a language hint transcription']) {
    const panel = lab.getByRole('region', { name: mode });
    await expect(panel.getByText('10.6%', { exact: true })).toBeVisible();
    await expect(panel.getByText('WER', { exact: true })).toHaveCount(0);
    await expect(panel.locator('[dir="rtl"]').first()).toBeVisible();
  }
  await expect(lab.getByText('No change in error rate', { exact: true })).toBeVisible();
  await expect(lab.getByText('0.0 percentage points on this recording.')).toBeVisible();
  await expect(lab.getByText('Language hint: Urdu (urd).')).toBeVisible();
  await expect(lab.getByText(/Language pilot summary|Speech sources, model and metric policy/)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('language-hint-comparison.png'), fullPage: true });

  await page.getByRole('button', { name: 'Your recording', exact: true }).click();
  await expect(recovery.getByRole('button', { name: 'Start recording' })).toBeDisabled();
  await recovery.getByLabel('What did you say?').fill('User-authored reference');
  await page.screenshot({ path: info.outputPath('live-investigate.png'), fullPage: true });

  await expect(page.getByRole('navigation', { name: 'Research journey' }).getByRole('button')).toHaveCount(3);
  await page.getByRole('button', { name: 'Return to language map' }).click();
  await expect(detail.getByText('4,520', { exact: true })).toBeVisible();
  const stats = discover.getByRole('figure', { name: 'Supplied task-audio coverage gap' });
  await expect(stats.getByText('12.54%', { exact: true })).toBeVisible();
  await expect(stats.getByText(/9,260 of 73,830/)).toBeVisible();
  await discover.getByRole('button', { name: /^Ward 1;/ }).press('Enter');
  await expect(stats.getByText('1.91%', { exact: true })).toBeVisible();
  await discover.getByRole('button', { name: 'Clear ward selection' }).click();
  await expect(stats.getByText('52.1%', { exact: true })).toBeVisible();
  await expect(stats.getByText(/79,940 of 153,480 across 14 tracked/)).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({ path: info.outputPath('three-acts.png'), fullPage: true });
});

test('Investigate limits the picker to six pilot languages and shows each featured recording', async ({ page }) => {
  await urdu(page);
  await page.getByRole('button', { name: 'Audio samples', exact: true }).click();
  const lab = page.locator('#investigate');
  const picker = page.getByRole('combobox', { name: 'Selected language', exact: true });
  await expect(picker.locator('option:enabled')).toHaveCount(6);
  await expect(lab.getByRole('combobox')).toHaveCount(0);
  await expect(picker.locator('option[value="tamil"]')).toHaveCount(0);
  const oldAudio = await lab.getByLabel('FLEURS recording urdu-1533', { exact: true }).elementHandle();
  await oldAudio!.evaluate(async (node: HTMLAudioElement) => { await node.play(); });
  await page.getByRole('combobox', { name: 'Selected language', exact: true }).selectOption('arabic');
  await expect(lab.getByLabel('FLEURS recording urdu-1533', { exact: true })).toHaveCount(0);
  expect(await oldAudio!.evaluate((node: HTMLAudioElement) => node.paused)).toBe(true);
  for (const language of ['arabic', 'english', 'punjabi', 'mandarin_chinese']) {
    await picker.selectOption(language);
    await expect(lab.getByLabel(`FLEURS recording ${language}-1533`, { exact: true })).toBeAttached();
    await expect(lab.getByRole('region', { name: 'Comparison', exact: true })).toBeVisible();
  }
  await page.getByRole('combobox', { name: 'Selected language', exact: true }).selectOption('cantonese');
  await expect(lab.getByRole('region', { name: 'Without a language hint transcription' }).getByText(/excluded from comparable metrics/)).toBeVisible();
  await expect(lab.getByRole('region', { name: 'With a language hint transcription' }).getByText('10.0%', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Language map', exact: true }).click();
  await picker.selectOption('tamil');
  await page.getByRole('button', { name: 'Audio samples', exact: true }).click();
  await expect(picker).toHaveValue('');
  await expect(lab.getByText('Select a language above to hear its featured recording.')).toBeVisible();
  await page.getByRole('button', { name: 'Your recording', exact: true }).click();
  await expect(page.locator('#demonstrate').getByText('Select one of the six languages above to begin.')).toBeVisible();
});

test('missing polygons and invalid audio retain verified table and saved text', async ({ page }) => {
  await page.route('**/data/mississauga_wards.geojson', route => route.abort());
  await page.route('**/audio/**/*.flac', route => route.abort());
  await urdu(page);
  await expect(page.locator('#discover').getByText(/Verified ward table — map unavailable/)).toBeVisible();
  await page.getByRole('button', { name: 'Audio samples', exact: true }).click();
  await page.getByLabel('FLEURS recording urdu-1533', { exact: true }).evaluate((node: HTMLAudioElement) => { void node.play().catch(() => {}); });
  await expect(page.getByText(/Audio unavailable or unsupported/)).toBeVisible();
  await expect(page.locator('#investigate').getByRole('region', { name: 'Without a language hint transcription' }).getByText('10.6%', { exact: true })).toBeVisible();
});

for (const asset of ['wards', 'samples', 'experiments']) {
  test(`missing ${asset} data fails explicitly without replacing evidence`, async ({ page }) => {
    await page.route(`**/data/${asset}.v1.json`, route => route.abort());
    if (asset === 'wards') {
      await page.goto('/');
      await expect(page.locator('#discover').getByText(/No demographic values are displayed/)).toBeVisible();
      await expect(page.locator('#discover').getByRole('button', { name: 'Ward 10', exact: true })).toHaveCount(0);
      return;
    }
    await urdu(page);
    if (asset === 'samples' || asset === 'experiments') await page.getByRole('button', { name: 'Audio samples', exact: true }).click();
    if (asset === 'samples') await expect(page.locator('#investigate').getByText(/vetted sample manifest is unavailable/)).toBeVisible();
    if (asset === 'experiments') {
      await expect(page.locator('#investigate').getByText(/Saved experiment evidence is unavailable/)).toBeVisible();
      await page.getByRole('button', { name: 'Your recording', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Your recording', exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Language map', exact: true }).click();
    await expect(page.locator('#discover').getByRole('button', { name: /^Ward 10;/ })).toBeVisible();
  });
}

test('live recording permission denial is explicit and does not upload', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => { throw new Error('denied'); } });
  });
  await urdu(page);
  await page.getByRole('button', { name: 'Your recording', exact: true }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByRole('alert')).toContainText('Microphone access failed');
  await expect(page.getByRole('button', { name: 'Compare' })).toBeDisabled();
});

test('synthetic microphone fixture compares two mocked scores and clears stale results', async ({ page }) => {
  // Synthetic tone, never the user's microphone; explicitly mocked provider outcomes.
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const destination = context.createMediaStreamDestination();
      oscillator.connect(destination); oscillator.start();
      return destination.stream;
    } });
  });
  let calls = 0;
  await page.route('**/api/live/compare', async route => {
    calls++;
    const body = route.request().postDataJSON();
    expect(body.consent).toBe(true);
    expect(body.reference).toBe('abc');
    expect(body.language_id).toBe('english');
    expect(body.audio_base64.length).toBeGreaterThan(100);
    await route.fulfill({ json: {
      auto: { status: 'completed', transcript_raw: 'adc', cer: 1/3, flags: [] },
      guided: { status: 'completed', transcript_raw: 'abc', cer: 0, flags: [] },
      paired_delta_cer: 1/3, source: 'user_microphone', n_selected: 1,
      model_id: 'scribe_v2', reference: 'abc', language_id: 'english',
    } });
  });
  await page.goto('/#demonstrate');
  await page.getByLabel('Selected language').selectOption('english');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await page.getByRole('button', { name: 'Stop recording' }).waitFor();
  await page.waitForTimeout(500); // Allow MediaRecorder to emit an actual encoded chunk.
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(page.locator('audio[aria-label="Your recording"]')).toBeVisible();
  expect(calls).toBe(0);
  await page.getByLabel('What did you say?').fill('abc');
  await page.getByRole('button', { name: 'Compare' }).click();
  const results = page.getByRole('region', { name: 'Live comparison' });
  await expect(results.getByText('33.3%', { exact: true })).toBeVisible();
  await expect(results.getByText('0.0%', { exact: true })).toBeVisible();
  expect(calls).toBe(1);
  await page.getByLabel('Selected language').selectOption('urdu');
  await expect(results).toHaveCount(0);
  await expect(page.locator('audio[aria-label="Your recording"]')).toHaveCount(0);
  await expect(page.getByRole('checkbox')).not.toBeChecked();
});
