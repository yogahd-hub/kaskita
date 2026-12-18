# Screenshot tampilan HP. Server lokal harus jalan dengan database kosong.
import sys
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8788'
OUT = 'tests/screenshots/'
def pin(page, digits):
    for d in digits:
        page.get_by_role('button', name=d, exact=True).click()
    page.wait_for_timeout(500)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 360, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.goto(BASE); page.wait_for_selector('text=Buat PIN Suami')
    page.screenshot(path=OUT+'01-setup.png')
    pin(page,'1234'); pin(page,'1234'); pin(page,'5678'); pin(page,'5678')
    page.wait_for_selector('text=Suami'); page.wait_for_timeout(300)
    page.screenshot(path=OUT+'02-pilih.png')
    page.get_by_role('button', name='Suami').click()
    pin(page,'9999'); page.wait_for_selector('text=PIN salah'); page.wait_for_timeout(200)
    page.screenshot(path=OUT+'03-pin-salah.png')
    pin(page,'1234'); page.wait_for_selector('text=Halo,'); page.wait_for_timeout(400)
    page.screenshot(path=OUT+'04-beranda-kosong.png')
    # Tambah dompet lewat tampilan
    page.goto(BASE+'/#/dompet'); page.get_by_role('button', name='+ Dompet').click()
    page.get_by_placeholder('mis. BCA').fill('BCA Bersama')
    page.get_by_role('radio', name='🏦 Rekening bank').click()
    page.get_by_role('radio', name='Bersama').click()
    page.locator('.sheet .money input').fill('5000000')
    page.screenshot(path=OUT+'05-tambah-dompet.png')
    page.get_by_role('button', name='Simpan').click(); page.wait_for_selector('text=Dompet ditambahkan')
    r = page.request
    r.post(BASE+'/api/wallets', data={'name':'Cash Suami','type':'tunai','owner':'suami','opening_balance':350000})
    r.post(BASE+'/api/wallets', data={'name':'GoPay Istri','type':'ewallet','owner':'istri','opening_balance':120000})
    # Catat lewat tampilan
    page.locator('.fab').click()
    page.locator('.sheet .money input').fill('25000')
    page.get_by_role('button', name='Makan').click()
    page.get_by_placeholder('mis. bakso').fill('Bakso depan gang')
    page.screenshot(path=OUT+'06-catat.png')
    page.get_by_role('button', name='Simpan').click(); page.wait_for_selector('text=Tercatat')
    cats = r.get(BASE+'/api/categories').json()['categories']
    cid = {c['system_key']: c['id'] for c in cats if c['system_key']}
    ws = {w['name']: w['id'] for w in r.get(BASE+'/api/wallets').json()['wallets']}
    st = r.get(BASE+'/api/status').json(); today = st['today']
    for body in [
        {'kind':'masuk','amount':8000000,'category_id':cid['gaji'],'wallet_id':ws['BCA Bersama'],'owner':'bersama','date':today[:8]+'01','note':''},
        {'kind':'keluar','amount':420000,'category_id':cid['dapur'],'wallet_id':ws['BCA Bersama'],'owner':'bersama','date':today,'note':'Superindo'},
        {'kind':'keluar','amount':150000,'category_id':cid['transport'],'wallet_id':ws['Cash Suami'],'owner':'suami','date':today,'note':''},
        {'kind':'transfer','amount':1000000,'category_id':cid['nafkah'],'wallet_id':ws['BCA Bersama'],'to_wallet_id':ws['GoPay Istri'],'date':today,'note':''},
        {'kind':'keluar','amount':350000,'category_id':cid['listrik'],'wallet_id':ws['BCA Bersama'],'owner':'bersama','date':today[:8]+'05','note':'Token PLN'},
    ]:
        assert r.post(BASE+'/api/transactions', data=body).ok, body
    page.goto(BASE+'/#/beranda'); page.reload(); page.wait_for_selector('text=Pengeluaran terbesar'); page.wait_for_timeout(300)
    page.screenshot(path=OUT+'07-beranda.png', full_page=True)
    page.goto(BASE+'/#/transaksi'); page.wait_for_selector('.day'); page.wait_for_timeout(300)
    page.screenshot(path=OUT+'08-transaksi.png', full_page=True)
    page.goto(BASE+'/#/dompet'); page.wait_for_selector('text=Pribadi Istri'); page.wait_for_timeout(200)
    page.screenshot(path=OUT+'09-dompet.png', full_page=True)
    page.get_by_text('Cash Suami').click(); page.get_by_role('button', name='⚖️ Sesuaikan saldo').click()
    page.locator('.sheet .money input').fill('180000'); page.wait_for_timeout(200)
    page.screenshot(path=OUT+'10-sesuaikan.png')
    page.get_by_role('button', name='Sesuaikan', exact=True).click(); page.wait_for_selector('text=Saldo disesuaikan')
    page.locator('.fab').click(); page.get_by_role('radio', name='Transfer').click(); page.wait_for_timeout(200)
    page.screenshot(path=OUT+'11-transfer.png')
    page.keyboard.press('Escape')
    page.goto(BASE+'/#/lainnya'); page.wait_for_timeout(300)
    page.screenshot(path=OUT+'12-lainnya.png')
    page.goto(BASE+'/#/lainnya/riwayat'); page.wait_for_selector('.audit li'); page.wait_for_timeout(200)
    page.screenshot(path=OUT+'13-riwayat.png', full_page=True)
    # Desktop
    page.set_viewport_size({'width': 1280, 'height': 800}); page.goto(BASE+'/#/beranda'); page.wait_for_selector('.hero'); page.wait_for_timeout(300)
    page.screenshot(path=OUT+'14-desktop.png')
    print('errors:', errors)
    b.close()
