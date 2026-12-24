import re,json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; src=open(R+'../../src/scene/Catalogue.tsx').read(); O={}
def f(k):
    for d in('pipe/plain/','own/glb/'):
        if os.path.exists(R+d+k+'.glb'): return R+d+k+'.glb'
    raise SystemExit('missing '+k)
FIX={'tableLamp_0':'#a2978c','tableLamp_1':'#b8a791','floorLamp_0':'#ddd5c4'}; cat={}
for m in re.finditer(r"^  (\w+): \{ name: '([^']+)'.*?category: '(\w+)', mount: '(\w+)'.*?variants: \[([^\]]*)\](.*)$",src,re.M):
    k,_,c,mount,vs,rest=m.groups(); t=re.search(r"tint: '(#\w+)'",rest); n=len(vs.split(','))
    for v in range(n):
        key=f'{k}_{v}'; e={'mount':mount,'tint':t and t.group(1)}; files=[(key,0)]
        if k=='cornerSofa': files=[('cornerSofa_0',0)]; e['flip']=v==1
        elif k=='bookcase': files=[('bookcase_0',0),('bookfill_0',0)]; e['painted']=v==1
        elif k=='dressingTable': files=[('dressingTable_0',0),('dressMirror_0',.76)]
        elif k=='bed' and v: files=[(key,0),(f'bedding_{v}',0)]
        elif k=='fridge': files=[('fridge_0',0)]; e['body']=[('#c3c7ca',.32,1),('#f1f1ee',.26,0),('#232426',.34,0)][v]
        elif k=='artwork': files=[('artFrame_1' if v%3==2 else 'artFrame_0',0)]; e['extra']='print'
        elif k=='plant': files=[('planterB' if v else 'planterA',0),(f'plant_{v}',0)]
        elif k=='rug': files=[]; e['extra']='rug'
        elif k=='mirror': e['extra']=f'glass{v}'
        elif k=='clock': e['extra']='hands'
        if key in FIX: e['fixed']=FIX[key]
        if k in('tableLamp','floorLamp') or key=='pendant_1': e['glow']=True
        e['files']=[[f(x),z] for x,z in files]; e['cat']=c; O[key]=e
json.dump(O,open(R+'pipe/spec.json','w')); print(len(O),'styles'); open(R+'pipe/keys.txt','w').write('\n'.join(O))
