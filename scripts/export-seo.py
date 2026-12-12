import sqlite3,json,pathlib,re
p=pathlib.Path(__file__).resolve().parents[2]/'Scrapper/data/catalog.sqlite3'
rows=sqlite3.connect(f'file:{p.as_posix()}?mode=ro',uri=True).execute('SELECT id,document FROM books').fetchall()
out={}
for ident,raw in rows:
 b=json.loads(raw)
 title=b.get('title') or b.get('titulo')
 if not title:continue
 out[ident]={'title':title,'author':b.get('author') or b.get('autor') or '', 'description':re.sub('<[^>]*>',' ',b.get('description') or '')[:1600], 'imageUrl':b.get('imageUrl') or '', 'publisher':b.get('editorial') or '', 'format':b.get('format') or '', 'price':b.get('price') or 0,
   **{k:b[k] for k in ('retailRegularPrice','retailOfferPrice','retailOfferStartedAt','retailOfferExpiresAt') if k in b}}
pathlib.Path(__file__).resolve().parents[1].joinpath('seo/catalog.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('SEO snapshot:',len(out),'public book records; zero Firebase reads')
