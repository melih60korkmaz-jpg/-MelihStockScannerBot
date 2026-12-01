import sys, os, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w') as z:
    z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip', zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    for root, _, files in os.walk(os.path.join(src, 'OEBPS')):
        for f in sorted(files):
            full = os.path.join(root, f); arc = os.path.relpath(full, src)
            z.write(full, arc, zipfile.ZIP_STORED if f.endswith(('.jpg', '.png')) else zipfile.ZIP_DEFLATED)
