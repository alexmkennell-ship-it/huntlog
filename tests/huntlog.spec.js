// Regression tests for v0.9.4: full backups, all-or-nothing restore and the offline service worker.
// Run from tests/: npm install && npx playwright test
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PASS = 'correct horse battery';

// Answers native dialogs in order. Each answer is true (OK) or false (Cancel); extra dialogs are accepted.
function dialogs(page, answers = []) {
  const seen = [];
  page.on('dialog', d => {
    seen.push(d.message());
    const a = answers.length ? answers.shift() : true;
    a ? d.accept() : d.dismiss();
  });
  return seen;
}

async function open(page) {
  await page.goto('/');
  await page.waitForFunction(() => typeof go === 'function');
}

async function waitForWorker(page) {
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
}

function writeJSON(obj) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'huntlog-')), 'backup.json');
  fs.writeFileSync(file, JSON.stringify(obj));
  return file;
}

// A small real JPEG, base64, made by the browser.
async function jpeg(page) {
  return page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    c.getContext('2d').fillRect(0, 0, 8, 8);
    return c.toDataURL('image/jpeg').split(',')[1];
  });
}

async function walletEnvelope(page) {
  return page.evaluate(async pass => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return encryptWallet([], await deriveWallet(pass, salt), salt);
  }, PASS);
}

function entry(id) {
  return { species: 'Wild turkey', kind: 'Harvest', date: '2026-11-01', notes: '', location: '', quantity: 1, state: 'Illinois', id };
}

function fullBackup({ journal = [], pins = [], photos = [], wallet = null } = {}) {
  return { format: 'huntlog-full-backup', version: 1, complete: true, missing: [], data: { journal, pins, gear: [], wallet: [], boundaries: [] }, photos: { version: 1, photos }, wallet };
}

async function restore(page, file) {
  await page.evaluate(() => go('more'));
  await page.setInputFiles('#backupInput', file);
  await page.waitForFunction(() => !photoBusy);
}

const state = page => page.evaluate(async () => ({
  journal: data.journal.map(x => x.id), pins: data.pins.length,
  photos: (await photoAll()).map(p => p.entryId).sort(), wallet: !!(await vaultRead()),
}));

test.describe('full backup export', () => {
  test('wallet read failure produces a labelled partial backup and keeps the reminder', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.journal.push({ species: 'Rabbit', kind: 'Sighting', date: '2026-12-01', notes: '', location: '', id: 'a' }); save(); vaultRead = () => Promise.reject(Error('blocked')); go('home'); });
    const seen = dialogs(page, [true]);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
    expect(seen[0]).toContain('Could not read your license wallet');
    expect(download.suggestedFilename()).toMatch(/^huntlog-partial-backup-/);
    const body = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(body.complete).toBe(false);
    expect(body.missing).toEqual(['license wallet']);
    expect(await page.evaluate(() => localStorage.getItem('huntlog-last-full-backup'))).toBeNull();
    await expect(page.locator('#backupReminder #exportAll')).toBeVisible();
  });

  test('declining the partial backup downloads nothing', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.gear.push({ name: 'Knife', checked: false }); save(); vaultRead = () => Promise.reject(Error('blocked')); go('home'); });
    dialogs(page, [false]);
    let downloaded = false;
    page.on('download', () => { downloaded = true; });
    await page.click('#exportAll');
    await page.waitForTimeout(500);
    expect(downloaded).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('huntlog-last-full-backup'))).toBeNull();
  });

  test('a complete backup records the download date and hides the reminder', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.pins.push({ name: 'Stand', kind: 'Stand', lat: 40, lon: -89, accuracy: 5 }); save(); go('home'); });
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
    expect(download.suggestedFilename()).toMatch(/^huntlog-full-backup-/);
    expect(JSON.parse(fs.readFileSync(await download.path(), 'utf8')).complete).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('huntlog-last-full-backup'))).toBe(await page.evaluate(() => localDate()));
    await expect(page.locator('#backupReminder #exportAll')).toHaveCount(0);
  });

  test('reminder appears for a gear-only device', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.gear.push({ name: 'Knife', checked: false }); save(); go('home'); });
    await expect(page.locator('#backupReminder #exportAll')).toBeVisible();
  });

  test('reminder appears for a wallet-only device', async ({ page }) => {
    await open(page);
    const envelope = await walletEnvelope(page);
    await page.evaluate(e => vaultWrite(e, true), envelope);
    await page.reload();
    await expect(page.locator('#backupReminder #exportAll')).toBeVisible();
  });
});

test.describe('full backup restore', () => {
  test('photo write failure leaves existing records and wallet untouched', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.pins.push({ name: 'Old stand', kind: 'Stand', lat: 40, lon: -89, accuracy: 5 }); save(); });
    const file = writeJSON(fullBackup({ journal: [entry('new')], photos: [{ id: 'p1', entryId: 'new', created: 1, jpeg: await jpeg(page) }], wallet: await walletEnvelope(page) }));
    await page.evaluate(() => { photoWrite = () => Promise.reject(Error('QuotaExceededError')); });
    const seen = dialogs(page);
    await restore(page, file);
    expect(seen.at(-1)).toContain('Nothing on this device was changed');
    expect(await state(page)).toEqual({ journal: [], pins: 1, photos: [], wallet: false });
  });

  test('records save failure rolls back photos, removed photos and the wallet', async ({ page }) => {
    await open(page);
    const photo = await jpeg(page);
    await page.evaluate(async b64 => {
      data.journal.push({ species: 'Rabbit', kind: 'Sighting', date: '2026-12-01', notes: '', location: '', id: 'old' }); save();
      await photoWrite([{ id: 'keepme', entryId: 'old', created: 1, blob: new Blob([from64(b64)], { type: 'image/jpeg' }) }]);
    }, photo);
    const file = writeJSON(fullBackup({ journal: [entry('new')], photos: [{ id: 'p1', entryId: 'new', created: 1, jpeg: photo }], wallet: await walletEnvelope(page) }));
    await page.evaluate(() => { save = () => false; });
    const seen = dialogs(page, [true, true]); // remove unlinked photo, then confirm restore
    await restore(page, file);
    expect(seen[0]).toContain('not linked to any entry');
    expect(seen.at(-1)).toContain('safe to retry');
    expect(await state(page)).toEqual({ journal: ['old'], pins: 0, photos: ['old'], wallet: false });
  });

  test('unlinked photos are kept or removed as chosen', async ({ page }) => {
    await open(page);
    const photo = await jpeg(page);
    await page.evaluate(async b64 => {
      data.journal.push({ species: 'Rabbit', kind: 'Sighting', date: '2026-12-01', notes: '', location: '', id: 'old' }); save();
      await photoWrite([{ id: 'orphan', entryId: 'old', created: 1, blob: new Blob([from64(b64)], { type: 'image/jpeg' }) }]);
    }, photo);
    const file = writeJSON(fullBackup({ journal: [entry('new')], photos: [{ id: 'p1', entryId: 'new', created: 1, jpeg: photo }] }));
    dialogs(page, [false, true, true, true, true]); // keep, confirm, alert; then remove, confirm
    await restore(page, file);
    expect((await state(page)).photos).toEqual(['new', 'old']);
    await page.evaluate(async () => { await photoWrite([], ['p1']); });
    await page.setInputFiles('#backupInput', file);
    await page.waitForFunction(() => !photoBusy);
    expect((await state(page)).photos).toEqual(['new']);
  });

  test('full backup with wallet restores into a fresh browser and unlocks', async ({ browser }) => {
    const first = await browser.newPage();
    await open(first);
    dialogs(first);
    await first.evaluate(() => go('wallet'));
    await first.fill('#walletUnlockForm input[name=pass]', PASS);
    await first.fill('input[name=confirm]', PASS);
    await first.click('#walletUnlockForm button');
    await first.waitForFunction(() => walletKey);
    await first.fill('input[name=name]', '2026 license');
    await first.fill('input[name=starts]', '2026-12-01');
    await first.fill('input[name=expires]', '2027-01-31');
    await first.click('#privateWalletForm button[type=submit]');
    await first.waitForFunction(() => walletDocs.length === 1);
    await first.evaluate(() => { data.pins.push({ name: 'Stand', kind: 'Stand', lat: 40, lon: -89, accuracy: 5 }); save(); go('more'); });
    const [download] = await Promise.all([first.waitForEvent('download'), first.click('#exportAll')]);
    const file = await download.path();

    const second = await (await browser.newContext()).newPage();
    await open(second);
    dialogs(second);
    await restore(second, file);
    await second.evaluate(() => go('wallet'));
    await second.fill('#walletUnlockForm input[name=pass]', PASS);
    await second.click('#walletUnlockForm button');
    await second.waitForFunction(() => walletKey);
    expect(await second.evaluate(() => [walletDocs.map(d => d.name), data.pins.length])).toEqual([['2026 license'], 1]);
  });

  test('a v0.9 journal-only backup still restores', async ({ page }) => {
    await open(page);
    dialogs(page);
    const file = writeJSON({ journal: [entry('t1')], pins: [{ name: 'Stand', kind: 'Stand', lat: 40, lon: -89, accuracy: 5 }], gear: [], wallet: [], weather: null, boundaries: [] });
    await restore(page, file);
    expect(await state(page)).toEqual({ journal: ['t1'], pins: 1, photos: [], wallet: false });
  });
});

test.describe('photos and post-restore state', () => {
  test('journal photos load after reopening the app', async ({ page }) => {
    await open(page);
    const photo = await jpeg(page);
    await page.evaluate(async b64 => {
      data.journal.push({ species: 'Rabbit', kind: 'Sighting', date: '2026-12-01', notes: '', location: '', id: 'e1' }); save();
      await photoWrite([{ id: 'ph', entryId: 'e1', created: 1, blob: new Blob([from64(b64)], { type: 'image/jpeg' }) }]);
    }, photo);
    await page.reload();
    await page.evaluate(() => go('journal'));
    await expect(page.locator('#historySummary .photo-grid img')).toHaveCount(1);
    await expect(page.locator('#journalListLive .photo-count')).toHaveText('1 photo(s)');
  });

  test('a gallery refresh failure after a committed restore is reported as restored', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.pins.push({ name: 'Old', kind: 'Stand', lat: 40, lon: -89, accuracy: 5 }); save(); });
    const file = writeJSON(fullBackup({ journal: [entry('new')], photos: [{ id: 'p1', entryId: 'new', created: 1, jpeg: await jpeg(page) }] }));
    await page.evaluate(() => { const real = photoAll; let calls = 0; photoAll = () => (++calls > 1 ? Promise.reject(Error('refresh failed')) : real()); window.__realPhotoAll = real; });
    const seen = dialogs(page);
    await restore(page, file);
    expect(seen.at(-1)).toMatch(/^Backup restored\..*gallery could not refresh/);
    expect(seen.some(m => m.startsWith('Could not restore'))).toBe(false);
    expect(await page.evaluate(async () => [data.journal.map(x => x.id), data.pins.length, (await __realPhotoAll()).length, photoLoaded])).toEqual([['new'], 0, 1, false]);
  });

  test('kept unlinked photos are included in the next full backup', async ({ page }) => {
    await open(page);
    const photo = await jpeg(page);
    await page.evaluate(async b64 => {
      data.journal.push({ species: 'Rabbit', kind: 'Sighting', date: '2026-12-01', notes: '', location: '', id: 'old' }); save();
      await photoWrite([{ id: 'orphan', entryId: 'old', created: 1, blob: new Blob([from64(b64)], { type: 'image/jpeg' }) }]);
    }, photo);
    const file = writeJSON(fullBackup({ journal: [entry('new')] }));
    const seen = dialogs(page, [false, true, true]); // keep unlinked photos, confirm, alert
    await restore(page, file);
    expect(seen[0]).toContain('includes unlinked photos');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
    const body = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(body.complete).toBe(true);
    expect(body.unlinkedPhotos).toBe(1);
    expect(body.photos.photos.map(p => p.id)).toEqual(['orphan']);
  });
});

test.describe('offline service worker', () => {
  test.afterEach(async ({ request }) => {
    await request.get('/__slow?on=0');
    await request.get('/__release?v=');
  });

  test('a stalled network opens the cached app within 4 seconds', async ({ page, request }) => {
    await open(page);
    await waitForWorker(page);
    await request.get('/__slow?on=1');
    const start = Date.now();
    await page.reload();
    expect(Date.now() - start).toBeLessThan(4000);
    await expect(page.locator('#appVersion')).toHaveText('v0.9.4');
  });

  test('a newer release is not written into this worker\'s cache', async ({ page, request }) => {
    await open(page);
    await waitForWorker(page);
    await request.get('/__release?v=v9.9.9');
    await page.reload();
    await expect(page.locator('#appVersion')).toHaveText('v9.9.9');
    await page.waitForTimeout(500);
    const cached = await page.evaluate(async () => (await (await caches.open('huntlog-shell-v13')).match('./')).text());
    expect(cached).toContain('id="appVersion">v0.9.4</span>');
  });

  test('offline reload opens the cached app', async ({ page, context }) => {
    await open(page);
    await waitForWorker(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#appVersion')).toHaveText('v0.9.4');
  });
});

test.describe('wallet recovery', () => {
  const NEWPASS = 'new secure wallet passphrase';
  async function setupRecovery(page) {
    await open(page);
    const original=await walletEnvelope(page);
    const incoming=await page.evaluate(async pass=>{
      const salt=crypto.getRandomValues(new Uint8Array(16));
      return encryptWallet([{id:'license',name:'Restored license',kind:DOC_TYPES[0],state:'Illinois',issued:'2026-12-01',expires:'2027-01-31',notes:''}],await deriveWallet(pass,salt),salt);
    },NEWPASS);
    await page.evaluate(async envelope=>{await vaultWrite(envelope,true);data.journal.push({species:'Rabbit',kind:'Sighting',date:'2026-12-01',notes:'Keep me',id:'j'});save();go('wallet')},original);
    await expect(page.locator('#walletRetry')).toBeVisible();
    await page.getByText('Forgot passphrase / recover wallet',{exact:true}).click();
    await page.setInputFiles('#walletRecoverForm input[name=backup]',writeJSON(incoming));
    await page.fill('#walletRecoverForm input[name=ack]','REPLACE');
    return {original,incoming};
  }
  test('verified recovery replaces active vault but archives the original and preserves journal',async({page})=>{
    const {original,incoming}=await setupRecovery(page);dialogs(page);
    await page.fill('#walletRecoverForm input[name=pass]',NEWPASS);
    await page.click('#walletRecoverForm button');
    await expect(page.getByRole('heading',{name:'Restored license'})).toBeVisible();
    const result=await page.evaluate(async()=>({active:await vaultRead(),old:await vaultArchiveRead((await vaultArchives())[0]),journal:data.journal[0].notes}));
    expect(result).toEqual({active:incoming,old:original,journal:'Keep me'});
  });
  test('wrong backup passphrase leaves active vault and archives unchanged',async({page})=>{
    const {original}=await setupRecovery(page);
    await page.fill('#walletRecoverForm input[name=pass]','wrong passphrase');
    await page.click('#walletRecoverForm button');
    await expect(page.locator('#walletMessage')).toContainText('Incorrect passphrase');
    expect(await page.evaluate(async()=>[await vaultRead(),await vaultArchives()])).toEqual([original,[]]);
  });
  test('stale active vault cannot be replaced',async({page})=>{
    const {original,incoming}=await setupRecovery(page);
    await page.evaluate(e=>vaultWrite(e),incoming);
    const rejected=await page.evaluate(async({original,incoming})=>{try{await vaultReplace(original,incoming,true);return false}catch{return true}},{original,incoming});
    expect(rejected).toBe(true);
    expect(await page.evaluate(async()=>[await vaultRead(),await vaultArchives()])).toEqual([incoming,[]]);
  });
  test('reset keeps old ciphertext and creates a new empty encrypted vault',async({page})=>{
    const {original}=await setupRecovery(page);dialogs(page);
    await page.getByText('Start over without a backup',{exact:true}).click();
    await page.fill('#walletResetForm input[name=newPass]',NEWPASS);
    await page.fill('#walletResetForm input[name=newConfirm]',NEWPASS);
    await page.fill('#walletResetForm input[name=ack]','RESET');
    await page.click('#walletResetForm button');
    await expect(page.locator('#walletMessage')).toContainText('Wallet ready');
    expect(await page.evaluate(async pass=>({old:await vaultArchiveRead((await vaultArchives())[0]),docs:(await decryptWallet(await vaultRead(),pass)).docs}),NEWPASS)).toEqual({old:original,docs:[]});
  });
});

test.describe('gear and wishlist', () => {
  test('legacy gear stays owned and packed; adding a purchase link preserves the check',async({page})=>{
    await open(page);
    await page.evaluate(()=>{data.gear=[{name:'Boots',checked:true}];save();go('gear')});
    await expect(page.locator('[data-check="0"]')).toBeChecked();
    await page.locator('[data-gear-edit="0"]').click();
    await page.fill('#gearForm input[name=store]','Local outfitter');
    await page.fill('#gearForm input[name=url]','https://example.com/boots');
    await page.click('#gearForm button[type=submit]');
    await expect(page.locator('[data-check="0"]')).toBeChecked();
    await expect(page.getByRole('link',{name:'Open saved link'})).toHaveAttribute('href','https://example.com/boots');
    await page.reload();
    await page.evaluate(()=>go('gear'));
    await expect(page.locator('[data-check="0"]')).toBeChecked();
    await expect(page.getByText('Purchased from: Local outfitter')).toBeVisible();
  });
  test('wishlist item can be marked purchased without duplicate or lost metadata',async({page})=>{
    await open(page);await page.evaluate(()=>go('gear'));
    await page.click('#gearAddWish');
    await page.fill('#gearForm input[name=name]','Field backpack');
    await page.fill('#gearForm input[name=store]','Outdoor shop');
    await page.fill('#gearForm input[name=url]','https://example.com/pack');
    await page.fill('#gearForm textarea[name=notes]','Green');
    await page.click('#gearForm button[type=submit]');
    await expect(page.locator('[data-gear-buy="0"]')).toBeVisible();
    await expect(page.locator('[data-check="0"]')).toHaveCount(0);
    await page.click('[data-gear-buy="0"]');
    await expect(page.locator('[data-check="0"]')).not.toBeChecked();
    expect(await page.evaluate(()=>data.gear)).toEqual([{name:'Field backpack',checked:false,status:'owned',store:'Outdoor shop',url:'https://example.com/pack',notes:'Green'}]);
  });
  test('gear metadata round trips through a full backup',async({page})=>{
    await open(page);
    const items=[{name:'Boots',checked:true,status:'owned',store:'Shop',url:'https://example.com/boots',notes:'Size 12'},{name:'Pack',checked:false,status:'wishlist',store:'Shop',url:'https://example.com/pack',notes:'Green'}];
    await page.evaluate(items=>{data.gear=items;save();go('more')},items);
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#exportAll')]);
    const file=await download.path();
    await page.evaluate(()=>{data.gear=[];save()});
    dialogs(page);
    await restore(page,file);
    expect(await page.evaluate(()=>data.gear)).toEqual(items);
  });
  test('unsafe link schemes and credentials are rejected and escaped output is safe',async({page})=>{
    await open(page);
    expect(await page.evaluate(()=>['javascript:alert(1)','data:text/html,hi','https://user:pass@example.com','//example.com'].every(url=>{try{safeGearUrl(url);return false}catch{return true}}))).toBe(true);
    const html=await page.evaluate(()=>{data.gear=[{name:'<img src=x onerror=alert(1)>',checked:false,status:'owned',url:'https://example.com/?a=1&b=2',store:'<test>'}];return gearCards('owned')});
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&amp;b=2');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

test.describe('gear backups stay restorable', () => {
  test('legacy blank-named gear and an odd stored link survive a full backup round trip', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.gear = [{ name: '  ', checked: true }, { name: 'Boots', checked: false, url: 'not a url' }]; save(); go('more'); });
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
    expect(download.suggestedFilename()).toMatch(/^huntlog-full-backup-/);
    const file = await download.path();
    await page.evaluate(() => { data.gear = []; save(); });
    const seen = dialogs(page);
    await restore(page, file);
    expect(seen.some(m => m.startsWith('Could not restore'))).toBe(false);
    expect(await page.evaluate(() => data.gear)).toEqual([
      { name: 'Unnamed item', checked: true, status: 'owned', store: '', url: '', notes: '' },
      { name: 'Boots', checked: false, status: 'owned', store: '', url: '', notes: 'Saved link: not a url' },
    ]);
  });

  test('export asks before writing a file this version cannot restore', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { data.gear = [{ name: 'Knife', checked: false }]; data.journal = [{ species: 'Unknown beast', kind: 'Sighting', date: '2026-12-01', notes: '' }]; save(); go('more'); });
    const seen = dialogs(page, [false, true, true]); // decline, then accept and dismiss the notice
    let downloaded = false;
    page.on('download', () => { downloaded = true; });
    await page.click('#exportAll');
    await page.waitForTimeout(500);
    expect(seen[0]).toContain('would not restore');
    expect(downloaded).toBe(false);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
    expect(download.suggestedFilename()).toMatch(/^huntlog-unverified-backup-/);
    expect(JSON.parse(fs.readFileSync(await download.path(), 'utf8')).complete).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('huntlog-last-full-backup'))).toBeNull();
  });

  test('the gear form still rejects unsafe links', async ({ page }) => {
    await open(page);
    await page.evaluate(() => go('gear'));
    const seen = dialogs(page);
    await page.fill('#gearForm input[name=name]', 'Pack');
    await page.fill('#gearForm input[name=url]', 'javascript:alert(1)');
    await page.click('#gearForm button[type=submit]');
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0]).toContain('normal website link');
    expect(await page.evaluate(() => data.gear.length)).toBe(0);
  });
});

test('journal search and type filter preserve drafts and original edit indices', async ({page})=>{
  await open(page);
  await page.evaluate(()=>{
    data.journal=['South','North'].map((location,i)=>({
      id:'check'+i,location,kind:i?'Harvest':'Sighting',species:species[0],
      notes:'Oak ridge',date:'2026-11-10',state:'Illinois'
    }));
    go('journal');
  });
  const draft=page.locator('#journalForm textarea');
  await draft.fill('Work in progress');
  await page.fill('#journalSearch','north OAK');
  await expect(page.locator('#journalListLive [data-edit]')).toHaveAttribute('data-edit','1');
  await page.selectOption('#journalFilter','Sighting');
  await expect(page.locator('#journalListLive [data-edit]')).toHaveCount(0);
  await page.fill('#journalSearch','');
  await expect(page.locator('#journalListLive [data-edit]')).toHaveAttribute('data-edit','0');
  await expect(draft).toHaveValue('Work in progress');
});
