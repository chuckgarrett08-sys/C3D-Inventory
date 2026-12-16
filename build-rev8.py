from pathlib import Path
p=Path(__file__).parent
html=(p/'index.html').read_text()
start='<!-- REV8 START -->'
end='<!-- REV8 END -->'
addon=start+'<script>\n'+(p/'rev8.js').read_text()+'\n</script>'+end
if start in html:
 a=html.index(start);b=html.index(end,a)+len(end);html=html[:a]+addon+html[b:]
else:
 html=html.replace('<script src="rev8.js"></script>',addon)
website_start='<!-- WEBSITE PUBLISH START -->'
website_end='<!-- WEBSITE PUBLISH END -->'
website_addon=website_start+'<script>\n'+(p/'website-publish.js').read_text()+'\n</script>'+website_end
if website_start in html:
 a=html.index(website_start);b=html.index(website_end,a)+len(website_end);html=html[:a]+website_addon+html[b:]
else:
 a=html.rfind('</body>');html=html[:a]+website_addon+html[a:]
(p/'index.html').write_text(html)
isolated=html.replace("const DB='C3DInventoryRev7IsolatedTest20261125'", "const DB='C3DInventoryRev8IsolatedTest20261201'")
isolated=isolated.replace('REVISION 8 V01 — COMMAND CENTER','REVISION 8 V01 — ISOLATED TEST · SEPARATE TEST DATABASE')
isolated=isolated.replace('<div id="capture">','<section class="status warn"><b>REV8 ISOLATED TEST</b><p>This page uses a separate test database. Import a COPY of your full backup with photos. Changes here do not update your live Command Center. Return to your usual home-screen shortcut for live inventory.</p></section><div id="capture">',1)
(p/'C3D_Rev8_Isolated_TEST.html').write_text(isolated)
