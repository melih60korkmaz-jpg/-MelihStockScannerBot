import json, glob, re, sys
bad=0
for lang in ['de','en']:
    ids=set(); words=0; lessons=0; dials=0; sents=0
    for f in sorted(glob.glob(f'src/data/{lang}/lessons-*.json')):
        for l in json.load(open(f)):
            lessons+=1; dials+=1
            if len(l['words'])<10 or len(l['words'])>15: print('word count',lang,l['id'],len(l['words'])); bad+=1
            for w in l['words']:
                words+=1; sents+=1
                if len(w) not in (10,11): print('len',lang,l['id'],w[1],len(w)); bad+=1
                if not w[6] or not w[7]: print('no ex',w[1]); bad+=1
            for f_ in l['fills']:
                if f_[1] not in f_[2].split('|'): print('fill ans not in opts',lang,l['id'],f_); bad+=1
                if len(set(f_[2].split('|')))!=len(f_[2].split('|')): print('dup opts',f_); bad+=1
            if sum(1 for x in l['dialogue']['lines'] if x[0]=='B')<1: print('no B',l['id']); bad+=1
            for x in l['dialogue']['lines']:
                if x[0]=='B' and len(x)>3:
                    if x[1] in x[3].split('|'): print('wrong==right',x); bad+=1
            if l['grammar'] not in [g['id'] for g in json.load(open(f'src/data/{lang}/grammar.json'))]: print('bad grammar id',lang,l['id'],l['grammar']); bad+=1
            ids.add(l['id'])
    g=json.load(open(f'src/data/{lang}/grammar.json'))
    for t in g:
        for e in t['exercises']:
            if e[1] not in e[2].split('|'): print('gram ans not in opts',lang,t['id'],e); bad+=1
        for m in t['mistakes']:
            if len(m)!=3: print('mistake len',t['id'],m); bad+=1
    print(lang,'lessons',lessons,'words',words,'dialogues',dials,'sentences',sents,'grammar',len(g),'ids',sorted(ids)==list(range(1,21)))
sys.exit(1 if bad else 0)
