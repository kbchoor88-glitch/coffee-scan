import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read()
head = '''<meta name="theme-color" content="#151110">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="حبتين بن">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<link rel="manifest" href="manifest.webmanifest">
<style>
  .top { padding-top: max(10px, env(safe-area-inset-top)); }
  main { padding-bottom: max(40px, env(safe-area-inset-bottom)); }
  #installTip { background:#241c10; border:1px solid #4a3818; color:#e3b877; border-radius:14px; padding:10px 12px; margin-bottom:12px; font-size:13.5px; line-height:1.8; }
</style>
'''
s = s.replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n' + head, 1)
s = s.replace('<script src="engine.js"></script>', '<script src="web-bridge.js"></script>\n<script src="engine.js"></script>', 1)
tip = '''  <div id="installTip" hidden>📲 عشان يصير تطبيق على شاشتك: اضغط زر المشاركة <b>⬆︎</b> تحت في Safari، وبعدين <b>إضافة إلى الشاشة الرئيسية</b>.</div>
'''
s = s.replace('  <section id="home" class="view active">\n', '  <section id="home" class="view active">\n' + tip, 1)
s = s.replace('</body>', '''<script>
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) document.getElementById('installTip').hidden = false;
</script>
</body>''', 1)
open(p, 'w', encoding='utf-8').write(s)
