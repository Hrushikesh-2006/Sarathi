"""Optional real Chromium smoke test. All entities and credentials are isolated test fixtures."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ['TEST_BASE_URL']
pw=os.environ['TEST_OPERATOR_PASSWORD']
def assert_layout(page,label):
    # Let media queries and fonts settle before measuring the full document.
    page.evaluate("document.fonts.ready")
    overflow = page.evaluate("""() => {
        if(document.documentElement.scrollWidth<=innerWidth+2)return null;
        return {viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,
            elements:Array.from(document.querySelectorAll('body *')).map(el=>({tag:el.tagName,
              cls:String(el.className),right:Math.round(el.getBoundingClientRect().right)}))
              .filter(e=>e.right>innerWidth+2).slice(0,15)};
    }""")
    assert overflow is None,f'{label}: horizontal overflow {overflow}'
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
        for width in (320,390,768,1024,1440,1536):
            page.set_viewport_size({'width':width,'height':900})
            assert_layout(page,f'{role} dashboard @ {width}px')
        context.close()
    # Public pages and login screens must fit at phone, tablet and desktop widths.
    context=browser.new_context()
    page=context.new_page()
    for route in ('/','/public-sos','/directory','/driver-login','/driver-register','/hospital-login','/police-login','/public-login','/public-register'):
        page.goto(base+route,wait_until='domcontentloaded',timeout=60000)
        for width in (320,390,768,1024,1440,1536):
            page.set_viewport_size({'width':width,'height':900})
            assert_layout(page,f'{route} @ {width}px')
        if route=='/':
            page.set_viewport_size({'width':320,'height':568})
            page.get_by_role('button',name='Toggle menu').click()
            expect(page.locator('#mobile-nav')).to_be_visible()
            assert_layout(page,'open mobile menu @ 320px')
            page.get_by_role('button',name='Toggle menu').click()
    context.close()
    # An actual driver login and active trip screens, not dummy dashboard markup.
    context=browser.new_context(viewport={'width':390,'height':844})
    page=context.new_page()
    page.goto(base+'/driver-login',wait_until='domcontentloaded',timeout=60000)
    page.get_by_placeholder('driver@example.com').fill('test-crew@example.invalid')
    page.locator('input[type=password]').fill(pw)
    page.locator('button[type=submit]').click()
    expect(page.get_by_role('heading',name='Driver dashboard')).to_be_visible(timeout=60000)
    for route in ('/driver/dashboard','/driver/active-route','/driver/history'):
        page.goto(base+route,wait_until='domcontentloaded',timeout=60000)
        if route=='/driver/active-route':
            expect(page.get_by_role('heading',name='Emergency Route Active')).to_be_visible(timeout=60000)
        for width in (320,390,768,1024,1440,1536):
            page.set_viewport_size({'width':width,'height':900})
            assert_layout(page,f'{route} @ {width}px')
    context.close()
    # Public login and browser-origin SOS with mocked GPS, not real emergency delivery.
    context=browser.new_context(viewport={'width':390,'height':844},geolocation={'latitude':17.399,'longitude':78.4},permissions=['geolocation'])
    page=context.new_page()
    page.goto(base+'/public-login',wait_until='domcontentloaded')
    page.locator('input[type=email]').fill('patient-fixture@example.invalid')
    page.locator('input[type=password]').fill(pw)
    page.locator('button[type=submit]').click()
    expect(page.get_by_role('heading',name='Emergency SOS')).to_be_visible(timeout=60000)
    page.locator('input[type=tel]').fill('+91 0000000010')
    page.locator('select').last.select_option('maternity')
    expect(page.locator('form button[type=submit]').first).to_be_enabled(timeout=60000)
    with page.expect_response(lambda r:'/api/emergency/sos' in r.url and r.request.method=='POST',timeout=60000) as response:
        page.locator('form button[type=submit]').first.click()
    assert response.value.status==201, 'Browser SOS failed: '+str(response.value.status)
    assert response.value.json()['dispatchConfirmed'] is False
    context.close()
    browser.close()
print('PASS Chromium responsive: 14 public/institution/driver screens at six viewport sizes, real login, capacity save and operational alerts.')
