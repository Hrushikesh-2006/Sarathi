"""Optional real Chromium smoke test. All entities and credentials are isolated test fixtures."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ['TEST_BASE_URL']
pw=os.environ['TEST_OPERATOR_PASSWORD']
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
    for role,name,heading,alert in [('hospital','TEST ONLY Receiving 0','Hospital Emergency Desk','Acknowledge case'),('police','TEST ONLY Traffic 0','Police Traffic coordination desk','Acknowledge request')]:
        context=browser.new_context(viewport={'width':390,'height':844})
        page=context.new_page()
        page.goto(f'{base}/{role}-login',wait_until='domcontentloaded',timeout=60000)
        page.get_by_text(name,exact=True).first.click(timeout=60000)
        page.get_by_placeholder('Institution password').fill(pw)
        page.locator('button[type=submit]').click()
        expect(page.get_by_role('heading',name=heading)).to_be_visible(timeout=60000)
        expect(page.locator('p:visible').filter(has_text='TS00ZZ0001').first).to_be_visible(timeout=60000)
        expect(page.locator('p:visible, span:visible').filter(has_text='critical').first).to_be_visible(timeout=60000)
        expect(page.locator('p:visible').filter(has_text='ETA: Unknown').first).to_be_visible(timeout=60000)
        expect(page.get_by_role('button',name=alert).first).to_be_visible(timeout=60000)
        if role=='hospital':
            expect(page.get_by_label('Available beds')).to_have_value('12')
            expect(page.get_by_role('button',name='Mark Team Ready')).to_be_disabled()
            # Reload without cached local storage: authenticated HTTP-only session remains authoritative.
            page.evaluate("localStorage.removeItem('currentHospital')")
            page.reload(wait_until='domcontentloaded')
            expect(page.get_by_role('heading',name=heading)).to_be_visible(timeout=60000)
            expect(page.get_by_label('Available beds')).to_have_value('12',timeout=60000)
            expect(page.get_by_role('button',name=alert)).to_be_visible(timeout=60000)
            page.get_by_label('Available beds').fill('41')
            expect(page.get_by_role('button',name='Save capacity')).to_be_disabled()
            page.get_by_label('Available beds').fill('12')
            page.get_by_role('button',name='Save capacity').click()
            expect(page.get_by_text('Hospital-reported capacity saved.')).to_be_visible(timeout=60000)
        overflow = page.evaluate("""() => {
            if (document.documentElement.scrollWidth <= window.innerWidth + 2) return null;
            return { viewport: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
              elements: Array.from(document.querySelectorAll('body *')).map(el => ({tag: el.tagName,
                cls: String(el.className), right: Math.round(el.getBoundingClientRect().right)}))
                .filter(el => el.right > window.innerWidth + 2).slice(0, 15) };
        }""")
        assert overflow is None, f'{role} mobile overflow: {overflow}' 
        context.close()
    browser.close()
print('PASS Chromium mobile: actual institution login pages, matching alert vehicle, critical priority, unknown ETA, acknowledgement and bed management.')
