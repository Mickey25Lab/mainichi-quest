// Each scenario runs in a fresh synthetic browser profile.
async function start(page, url) {
  await page.goto(url, {waitUntil:"domcontentloaded"});
  if (await page.locator("#profile-setup-overlay").isVisible()) {
    await page.locator("#profile-setup-name").fill("UIレビュー");
    await page.locator("#profile-setup-form button[type=submit]").click();
    await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  }
  await page.locator("#start-screen.active").waitFor();
}
module.exports = [
  {id:"collection", async run({page,url,snap}) {
    await start(page,url);
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor();
    await page.locator("#collection-exit").waitFor({state:"visible"});
    await snap("collection");
  }},
  {id:"vehicle-request", async run({page,url,snap}) {
    await start(page,url);
    await page.locator("#admin-settings-button").click();
    for(const digit of "3710") await page.locator('[data-admin-pin-digit="'+digit+'"]').click();
    await page.locator("#admin-qa-toggle").click();
    await page.locator('[data-qa-scenario="vehicle-request"]').click();
    const dialog=page.locator("#mq-vehicle-request");
    await dialog.waitFor({timeout:45000});
    await snap("initial");
    await dialog.locator("nav button").nth(7).click();
    await snap("category");
  }}
];
